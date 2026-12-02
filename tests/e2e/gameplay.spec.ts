import { expect, test, type Page } from '@playwright/test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdir } from 'node:fs/promises';

const evidenceDir = join(tmpdir(), 'fx-playtest-20261126');
const browserErrors = new WeakMap<Page, string[]>();
const available = (page: Page) => page.locator('.account-rows > div').filter({ hasText: '可用资金' }).locator('b');
const debt = (page: Page) => page.locator('.account-rows > div').filter({ hasText: '未偿债务' }).locator('b');
const price = (page: Page) => page.locator('.ticker-card').first().locator('.ticker-card__bottom strong');

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  browserErrors.set(page, errors);
  await mkdir(evidenceDir, { recursive: true });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.clock.install();
  await page.goto('/');
  await page.clock.pauseAt(new Date(Date.now() + 500));
  await expect(page.getByRole('heading', { name: '交易台', exact: true })).toBeVisible();
  await expect(page.locator('vite-error-overlay')).toHaveCount(0);
  await expect(page).toHaveTitle('FX战士久留美：最后一笔');
});

test.afterEach(async ({ page }) => {
  expect(browserErrors.get(page), 'browser console and uncaught errors').toEqual([]);
});

test('open, add, observe another asset and close with actual transaction rows', async ({ page }) => {
  await page.getByLabel('保证金', { exact: true }).fill('1000');
  await page.getByRole('button', { name: '开仓 · 做多', exact: true }).click();
  await expect(page.locator('.position-strip')).toContainText('BTC · 做多');
  await expect(available(page)).toHaveText('¥ 8,999.00');
  await page.locator('.ticker-card').filter({ hasText: 'Pepe' }).click();
  await expect(page.locator('.position-notice')).toContainText('当前持仓为 BTC');
  await page.getByLabel('保证金', { exact: true }).fill('100');
  await page.getByRole('button', { name: '加仓 · 做多', exact: true }).click();
  await expect(page.locator('.ledger-table tbody tr')).toHaveCount(2);
  await page.clock.runFor(250);
  await page.getByRole('button', { name: '平仓', exact: true }).click();
  await expect(page.locator('.position-strip')).toHaveCount(0);
  await expect(page.locator('.ledger-table tbody tr')).toHaveCount(3);
  await expect(page.locator('.ledger-table')).toContainText('平仓 BTC 多');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('settlement freezes prices and advances to day three without adding loan cash', async ({ page }) => {
  await page.getByRole('button', { name: '结束今天', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '每日结算', exact: true });
  await expect(dialog.getByRole('heading', { name: '第 1 天结算', exact: true })).toBeVisible();
  await expect(available(page)).toHaveText('¥ 10,000.00');
  await expect(debt(page)).toHaveText('¥ 600.00');
  await page.screenshot({ path: join(evidenceDir, 'settlement.png'), fullPage: false });
  const frozenPrice = await price(page).textContent();
  await page.clock.runFor(5000);
  await expect(price(page)).toHaveText(frozenPrice!);
  await dialog.getByRole('button', { name: '确认并进入下一天' }).click();
  await expect(page.getByTestId('day-label')).toHaveText('DAY 02');
  await page.getByRole('button', { name: '结束今天', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: '第 2 天结算', exact: true })).toBeVisible();
  await expect(dialog).toContainText('¥ 30.00');
  await dialog.getByLabel('主动还款', { exact: true }).fill('100');
  await dialog.getByRole('button', { name: '确认并进入下一天' }).click();
  await expect(page.getByTestId('day-label')).toHaveText('DAY 03');
  await expect(available(page)).toHaveText('¥ 9,900.00');
  await expect(debt(page)).toHaveText('¥ 1,330.00');
});

test('invalid repayment remains on settlement with useful feedback', async ({ page }) => {
  await page.getByRole('button', { name: '结束今天', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '每日结算' });
  await dialog.getByLabel('主动还款', { exact: true }).fill('99999');
  await dialog.getByRole('button', { name: '确认并进入下一天' }).click();
  await expect(dialog.getByRole('alert')).toContainText('还款金额不能超过可用资金');
  await expect(page.getByTestId('day-label')).toHaveText('DAY 01');
  await expect(debt(page)).toHaveText('¥ 600.00');
});

test('settings pauses simulation and restores one fresh step on resume', async ({ page }) => {
  await page.getByRole('button', { name: '游戏设置', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '游戏设置', exact: true });
  const before = await price(page).textContent();
  await dialog.getByLabel('减少动画与屏幕闪动').check();
  await page.clock.runFor(6000);
  await expect(price(page)).toHaveText(before!);
  await expect(page.getByRole('button', { name: '结束今天', exact: true, includeHidden: true })).toBeDisabled();
  await dialog.getByRole('button', { name: '关闭并继续' }).click();
  await page.clock.runFor(250);
  await expect(price(page)).not.toHaveText(before!);
  await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', 'true');
});

test('visibility events freeze the clock and discard elapsed background time', async ({ page }) => {
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const before = await price(page).textContent();
  await page.clock.runFor(60000);
  await expect(price(page)).toHaveText(before!);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.runFor(250);
  await expect(price(page)).not.toHaveText(before!);
  await expect(page.locator('.game-status')).not.toContainText('01:00');
});

test('invalid margin is disabled and pausing a challenge preserves its remaining time', async ({ page }) => {
  await page.getByLabel('保证金', { exact: true }).fill('10000');
  await expect(page.getByRole('button', { name: '开仓 · 做多', exact: true })).toBeDisabled();
  await expect(page.locator('.order-validation')).toContainText('资金不足');
  await page.getByRole('button', { name: '1000× 做多', exact: true }).click();
  await page.clock.runFor(1000);
  const remaining = page.locator('.challenge-metrics > div').filter({ hasText: '挑战剩余' }).locator('dd');
  const before = await remaining.textContent();
  await page.getByRole('button', { name: '游戏设置', exact: true }).click();
  await page.clock.runFor(20000);
  await expect(remaining).toHaveText(before!);
  await page.getByRole('button', { name: '关闭并继续', exact: true }).click();
  await page.clock.runFor(500);
  await expect(remaining).not.toHaveText(before!);
});

test('events change the feed and accepting a recommendation never places an order', async ({ page }) => {
  await page.clock.runFor(16500);
  await expect(page.locator('.event-feed .event-row')).not.toHaveCount(0);
  await page.getByRole('button', { name: '一起观察', exact: true }).click();
  await expect(page.locator('.recommendation-response')).toContainText('已采纳');
  await expect(page.locator('.position-strip')).toHaveCount(0);
  await expect(available(page)).toHaveText('¥ 10,000.00');
  await page.clock.runFor(8000);
  await expect(page.locator('.recommendation-outcome')).toContainText('价格变化');
});

test('challenge warns about shock, supports early close and enforces one attempt per day', async ({ page }) => {
  await page.getByRole('button', { name: '1000× 做多', exact: true }).click();
  await expect(available(page)).toHaveText('¥ 9,900.00');
  await page.clock.runFor(4000);
  await expect(page.locator('.challenge-warning')).toContainText('冲击预警');
  await page.screenshot({ path: join(evidenceDir, 'challenge-warning.png'), fullPage: true });
  await page.getByRole('button', { name: '提前平仓', exact: true }).click();
  await expect(page.locator('.challenge-result')).toContainText('已提前平仓');
  await expect(page.getByRole('button', { name: '1000× 做多', exact: true })).toBeDisabled();
  await expect(page.locator('.ledger-table tbody tr')).toHaveCount(2);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('challenge automatically exits and cannot leak an active position', async ({ page }) => {
  await page.getByRole('button', { name: '1000× 做空', exact: true }).click();
  await page.clock.runFor(12000);
  await expect(page.locator('.challenge-result')).toContainText(/12 秒到期平仓|已触发强平/);
  await expect(page.getByRole('button', { name: '提前平仓', exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '交易台', exact: true })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('insolvency ends the round and restart resets day and balances', async ({ page }) => {
  for (let day = 1; day <= 6; day++) {
    await page.getByRole('button', { name: '结束今天', exact: true }).click();
    if (await page.getByRole('dialog', { name: '本局结束', exact: true }).isVisible()) break;
    await page.getByRole('button', { name: '确认并进入下一天' }).click();
  }
  const failed = page.getByRole('dialog', { name: '本局结束', exact: true });
  await expect(failed).toContainText('未偿债务已超过账户权益');
  await failed.getByRole('button', { name: '重新开始', exact: true }).click();
  await expect(page.getByTestId('day-label')).toHaveText('DAY 01');
  await expect(available(page)).toHaveText('¥ 10,000.00');
  await expect(debt(page)).toHaveText('¥ 0.00');
});

for (const width of [1024, 1366, 1920]) {
  test(`layout and live chart evidence at ${width}px`, async ({ page }) => {
    await mkdir(evidenceDir, { recursive: true });
    await page.setViewportSize({ width, height: width === 1920 ? 1080 : 768 });
    await page.clock.runFor(4500);
    const count = Number(await page.locator('canvas').getAttribute('data-candle-count'));
    expect(count).toBeGreaterThanOrEqual(2);
    const chartBottom = await page.locator('.chart-wrap').evaluate((element) => element.getBoundingClientRect().bottom);
    const legendTop = await page.locator('.chart-legend').evaluate((element) => element.getBoundingClientRect().top);
    expect(legendTop).toBeGreaterThanOrEqual(chartBottom);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: join(evidenceDir, `desktop-${width}.png`), fullPage: true });
    await page.getByRole('button', { name: '全屏图表', exact: true }).click();
    await expect(page.getByRole('dialog', { name: /全屏|图表/ })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
}
