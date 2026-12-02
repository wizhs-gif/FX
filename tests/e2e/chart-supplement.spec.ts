import { expect, test, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const evidence = join(tmpdir(), 'fx-chart-supplement-20261126');
const pageErrors = new WeakMap<Page, string[]>();
async function open(page: Page) {
  await page.clock.install();
  await page.goto('/');
  await page.clock.pauseAt(new Date(Date.now() + 500));
  await expect(page.locator('.chart-card canvas')).toHaveAttribute('data-skin', 'pixel');
}
test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  pageErrors.set(page, errors);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.addInitScript(() => { (window as unknown as { chartImageDraws: string[] }).chartImageDraws = [];
    const original = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (...args: Parameters<CanvasRenderingContext2D['drawImage']>) {
      const source = args[0];
      if (source instanceof HTMLImageElement && source.src.includes('/market/chart/')) (window as unknown as { chartImageDraws: string[] }).chartImageDraws.push(source.src.split('/').at(-1)!);
      Reflect.apply(original, this, args);
    };
  });
  await mkdir(evidence, { recursive: true });
});
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]));

test('all 88 supplied files decode and real frames replace placeholders without restoring the rejected chart texture or divider', async ({ page }) => {
  await open(page);
  const decoded = await page.evaluate(async () => {
    const manifest = await (await fetch('/assets/ui/chart-supplement.json')).json();
    return Promise.all(manifest.files.map(async (file: { path: string; size: number[] }) => {
      const image = new Image(); image.src = `/assets/${file.path}`; await image.decode();
      return [file.path, image.naturalWidth === file.size[0] && image.naturalHeight === file.size[1]];
    }));
  });
  expect(decoded).toHaveLength(88);
  expect(decoded.every(([, valid]) => valid)).toBe(true);
  expect(await page.locator('.game-shell').evaluate(element => getComputedStyle(element).backgroundImage)).toContain('trading-room.webp');
  expect(await page.locator('.account-card').evaluate(element => getComputedStyle(element).borderImageSource)).toContain('card-paper-9slice.png');
  expect(await page.locator('.chart-surface').evaluate(element => getComputedStyle(element).backgroundImage)).toBe('none');
  expect(await page.locator('.chart-wrap').evaluate(element => getComputedStyle(element).backgroundImage)).toBe('none');
  expect(await page.locator('.chart-card .card-heading').evaluate(element => getComputedStyle(element).borderBottomWidth)).toBe('0px');
});

test('direction buttons show disabled, idle, hover and pressed skins and still place an actual order', async ({ page }) => {
  await open(page);
  const button = page.getByRole('button', { name: '开仓 · 做多', exact: true });
  const skin = () => button.evaluate(element => getComputedStyle(element).borderImageSource);
  expect(await skin()).toContain('button-long-disabled.png');
  await page.locator('.trading-card').screenshot({ path: join(evidence, 'direction-button-disabled-clean.png') });
  await page.getByLabel('保证金', { exact: true }).fill('1000');
  expect(await skin()).toContain('button-long-idle.png');
  await button.hover(); expect(await skin()).toContain('button-long-hover.png');
  await page.locator('.trading-card').screenshot({ path: join(evidence, 'direction-button-hover-clean.png') });
  await page.mouse.down(); expect(await skin()).toContain('button-long-pressed.png');
  await page.mouse.up();
  await expect(page.locator('.position-strip')).toContainText('BTC');
  expect(await page.locator('.position-strip').evaluate(element => getComputedStyle(element).borderImageSource)).toContain('position-long-9slice.png');
  await page.getByRole('button', { name: '平仓', exact: true }).click();
  await expect(page.getByTestId('trade-feedback')).toHaveAttribute('data-accounting', 'realized');
});

test('normal and expanded charts draw supplied candle pieces and dynamic labels from recorded prices', async ({ page }) => {
  await open(page);
  await page.clock.runFor(30000);
  expect(Number(await page.locator('.chart-card canvas').getAttribute('data-candle-count'))).toBeGreaterThan(10);
  const draws = await page.evaluate(() => [...new Set((window as unknown as { chartImageDraws: string[] }).chartImageDraws)]);
  expect(draws).toContain('candle-up-middle.png'); expect(draws).toContain('candle-down-middle.png');
  expect(draws).toContain('wick-up.png'); expect(draws).toContain('wick-down.png');
  expect(draws.some(file => file.startsWith('price-label-'))).toBe(true);
  await page.locator('.chart-card').screenshot({ path: join(evidence, 'chart-clean.png') });
  await page.getByRole('button', { name: '全屏图表', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'BTC 全屏图表', exact: true });
  await expect(dialog.locator('canvas')).toHaveAttribute('data-skin', 'pixel');
  expect(await dialog.locator('.chart-surface').evaluate(element => getComputedStyle(element).backgroundImage)).toBe('none');
  await dialog.screenshot({ path: join(evidence, 'chart-expanded.png') });
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('supplied frames remain usable on desktop and narrow screens and during settlement', async ({ page }) => {
  await open(page);
  await page.clock.runFor(8500);
  for (const width of [1366, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => window.scrollTo(0, 0));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: join(evidence, `screen-${width}.png`), animations: 'disabled' });
    await page.getByLabel('保证金', { exact: true }).fill('100');
  }
  await page.getByRole('button', { name: '结束今天', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '每日结算', exact: true });
  await expect(dialog.getByAltText('有些紧张的久留美')).toBeVisible();
  expect(await dialog.locator('.settlement-card').evaluate(element => getComputedStyle(element).borderImageSource)).toBe('none');
  expect(await dialog.evaluate(element => getComputedStyle(element).backgroundImage)).not.toContain('settlement-desk.webp');
  await dialog.getByLabel('主动还款', { exact: true }).fill('0');
  await page.screenshot({ path: join(evidence, 'settlement-390.png'), animations: 'disabled' });
  await dialog.getByRole('button', { name: '确认并进入下一天' }).click();
  await expect(page.getByTestId('day-label')).toHaveText('DAY 02');
});
