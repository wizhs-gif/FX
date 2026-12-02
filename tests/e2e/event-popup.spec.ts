import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { createInitialState } from '../../src/game/initialState';
import { gameReducer } from '../../src/game/reducer';
import { targetForDay } from '../../src/game/config';
import type { GameState } from '../../src/game/types';

const evidenceDir = 'D:/FX/work/event-popup-evidence';
const popup = (page: Page) => page.getByTestId('market-event-popup');
const saved = (page: Page): Promise<GameState> => page.evaluate(() => JSON.parse(localStorage.getItem('fx-last-trade.save')!).state);
const errors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const entries: string[] = []; errors.set(page, entries);
  page.on('pageerror', error => entries.push(error.message));
  page.on('console', message => { if (message.type() === 'error') entries.push(message.text()); });
});
test.afterEach(({ page }) => { expect(errors.get(page)).toEqual([]); });
async function open(page: Page, state?: GameState) {
  await page.clock.install();
  if (state) await page.addInitScript(raw => localStorage.setItem('fx-last-trade.save', raw), JSON.stringify({ version: 1, savedAt: Date.now(), state, preferences: { reducedMotion: true, chartInterval: '1m' } }));
  await page.goto('/');
  await page.clock.pauseAt(new Date(Date.now() + 500));
  if (state) await page.getByRole('button', { name: '继续游戏', exact: true }).click();
}

test('a genuine event shows decoded art while the market and trade controls remain live', async ({ page }) => {
  await open(page);
  await expect(popup(page)).toBeVisible();
  await expect(popup(page)).toContainText('行情继续运行');
  await expect(popup(page).locator('h2')).not.toBeEmpty();
  await expect.poll(() => popup(page).locator('.market-event-popup__art img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1024);
  const before = await saved(page);
  await page.getByLabel('保证金', { exact: true }).fill('100');
  await page.getByRole('button', { name: '开仓 · 做多', exact: true }).click();
  await page.clock.runFor(1000);
  await expect(popup(page)).toBeVisible();
  const after = await saved(page);
  expect(after.simulationTimeMs).toBeGreaterThan(before.simulationTimeMs!);
  expect(after.market.prices.BTC).not.toBe(before.market.prices.BTC);
  await page.getByRole('button', { name: '平仓', exact: true }).click();
  await expect(page.locator('.ledger-table tbody tr')).toHaveCount(2);
  await page.clock.runFor(8000);
  await expect(popup(page)).toHaveCount(0);
});

test('historical review stays open, does not alter finances or replay after restore', async ({ page }) => {
  await open(page);
  await popup(page).getByRole('button', { name: '关闭市场事件弹窗' }).click();
  await page.clock.runFor(8000);
  const before = await saved(page);
  await page.locator('.event-feed button.event-row').first().click();
  await expect(popup(page)).toHaveAttribute('data-mode', 'history');
  await expect(popup(page)).toContainText('仅回看，不重复生效');
  await page.clock.runFor(18000);
  await expect(popup(page)).toHaveAttribute('data-mode', 'history');
  const after = await saved(page);
  expect(after.cashCents).toBe(before.cashCents);
  expect(after.debt).toEqual(before.debt);
  expect(after.tradeLog).toEqual(before.tradeLog);
  await popup(page).getByRole('button', { name: '关闭市场事件弹窗' }).focus();
  await page.keyboard.press('Escape');
  await expect(popup(page)).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: '继续游戏', exact: true }).click();
  await expect(popup(page)).toHaveCount(0);
});

test('settings and fullscreen hide the popup and freeze only its display lifetime as appropriate', async ({ page }) => {
  await open(page);
  await page.clock.runFor(1000);
  await page.getByRole('button', { name: '游戏设置', exact: true }).click();
  await page.getByRole('button', { name: '立即保存', exact: true }).click();
  const before = await saved(page);
  await expect(popup(page)).toHaveCount(0);
  await page.clock.runFor(12000);
  expect((await saved(page)).simulationTimeMs).toBe(before.simulationTimeMs);
  await page.getByRole('button', { name: '关闭并继续', exact: true }).click();
  await expect(popup(page)).toBeVisible();
  await page.getByRole('button', { name: '全屏图表', exact: true }).click();
  await expect(popup(page)).toHaveCount(0);
  await page.clock.runFor(3000);
  expect((await saved(page)).simulationTimeMs).toBeGreaterThan(before.simulationTimeMs!);
  await page.keyboard.press('Escape');
  await expect(popup(page)).toBeVisible();
  await page.clock.runFor(5000);
  await expect(popup(page)).toBeVisible();
  await page.clock.runFor(3000);
  await expect(popup(page)).toHaveCount(0);
});

test('an actual extreme warning upgrades to the event using the same illustration', async ({ page }) => {
  let chosen: GameState | undefined;
  for (let index = 0; index < 1000; index++) {
    const state = { ...createInitialState(`popup-extreme-${index}`), day: 4, dailyTargetCents: targetForDay(4) };
    if (gameReducer(state, { type: 'TICK', dtMs: 250 }).world?.pending) { chosen = state; break; }
  }
  expect(chosen).toBeDefined();
  await open(page, chosen);
  await page.clock.runFor(250);
  await expect(popup(page)).toHaveAttribute('data-kind', 'warning');
  const src = await popup(page).locator('.market-event-popup__art img').getAttribute('src');
  const id = await popup(page).getAttribute('data-event-id');
  await page.clock.runFor(1750);
  await expect(popup(page)).toHaveAttribute('data-kind', 'warning');
  await mkdir(evidenceDir, { recursive: true });
  await popup(page).screenshot({ path: `${evidenceDir}/extreme-warning.png` });
  await page.clock.runFor(250);
  await expect(popup(page)).toHaveAttribute('data-kind', 'start');
  await expect(popup(page)).toHaveAttribute('data-event-id', id!);
  await expect(popup(page).locator('.market-event-popup__art img')).toHaveAttribute('src', src!);
  await expect(popup(page)).not.toContainText('待看');
  await page.getByRole('button', { name: '结束今天', exact: true }).click();
  await expect(popup(page)).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: '每日结算', exact: true })).toBeVisible();
});

test('all eighteen illustrations load and popup fits desktop, tablet and narrow screens', async ({ page }) => {
  await open(page);
  const sizes = await page.evaluate(async () => Promise.all(Array.from({ length: 18 }, (_, index) => new Promise<number>((resolve, reject) => {
    const img = new Image(); img.onload = () => resolve(img.naturalWidth); img.onerror = () => reject(new Error(`missing image ${index+1}`)); img.src = `/assets/events/e${String(index+1).padStart(2,'0')}.svg`;
  }))));
  expect(sizes).toEqual(Array(18).fill(1024));
  await mkdir(evidenceDir, { recursive: true });
  for (const width of [1366, 1024, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const box = await popup(page).boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    expect(box!.y + box!.height).toBeLessThan(844);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const trade = await page.getByRole('button', { name: '开仓 · 做多', exact: true }).boundingBox();
    expect(box!.x + box!.width <= trade!.x || box!.x >= trade!.x + trade!.width || box!.y + box!.height <= trade!.y || box!.y >= trade!.y + trade!.height).toBe(true);
    await page.screenshot({ path: `${evidenceDir}/popup-${width}.png`, fullPage: false, animations: 'disabled' });
  }
});

test('scrolling trade buttons under a popup keeps their pointer targets accessible', async ({ page }) => {
  await open(page);
  await page.getByLabel('保证金', { exact: true }).fill('100');
  await page.getByRole('button', { name: '开仓 · 做多', exact: true }).click();
  for (const width of [1024, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const name of ['加仓 · 做多', '平仓']) {
      const button = page.getByRole('button', { name, exact: true });
      await button.evaluate(element => window.scrollTo(0, window.scrollY + element.getBoundingClientRect().top - 180));
      await expect.poll(() => button.evaluate(element => {
        const box = element.getBoundingClientRect();
        const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return hit === element || !!hit && element.contains(hit);
      })).toBe(true);
    }
    await page.screenshot({ path: `${evidenceDir}/scrolled-${width}.png`, animations: 'disabled' });
  }
});

test('a long fullscreen session drops stale alerts and returns to a fresh event', async ({ page }) => {
  await open(page);
  const oldId = await popup(page).getAttribute('data-event-id');
  const oldTitle = await popup(page).locator('h2').textContent();
  await page.getByRole('button', { name: '全屏图表', exact: true }).click();
  await page.clock.runFor(31000);
  await page.keyboard.press('Escape');
  await expect(popup(page)).toBeVisible();
  await expect(popup(page)).not.toHaveAttribute('data-event-id', oldId!);
  await popup(page).getByRole('button', { name: '关闭市场事件弹窗' }).click();
  await expect(popup(page)).toHaveCount(0);
  await page.locator('.event-feed button.event-row').filter({ hasText: oldTitle! }).last().click();
  await expect(popup(page)).toHaveAttribute('data-mode', 'history');
  await expect(popup(page)).toHaveAttribute('data-event-id', oldId!);
});
