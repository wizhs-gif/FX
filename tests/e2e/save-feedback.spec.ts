import { test, expect, type Page } from '@playwright/test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { createInitialState } from '../../src/game/initialState';
import { gameReducer } from '../../src/game/reducer';
import type { GameState } from '../../src/game/types';

const SAVE_KEY = 'fx-last-trade.save';
const evidenceDir = join(tmpdir(), 'fx-save-feedback-20261126');
const browserErrors = new WeakMap<Page, string[]>();
const available = (page: Page) => page.locator('.account-rows > div').filter({ hasText: '可用资金' }).locator('b');
test.beforeEach(({ page }) => {
  const errors: string[] = [];
  browserErrors.set(page, errors);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
});
test.afterEach(({ page }) => { expect(browserErrors.get(page)).toEqual([]); });

async function openGame(page: Page, rawSave?: string) {
  await page.clock.install();
  if (rawSave !== undefined) {
    await page.addInitScript(({ key, raw }) => {
      if (!sessionStorage.getItem('fx-test-seeded')) {
        localStorage.setItem(key, raw);
        sessionStorage.setItem('fx-test-seeded', 'true');
      }
    }, { key: SAVE_KEY, raw: rawSave });
  }
  await page.goto('/');
  await page.clock.pauseAt(new Date(Date.now() + 500));
}

function envelope(state: GameState, reducedMotion = false): string {
  return JSON.stringify({ version: 1, savedAt: Date.now(), state, preferences: { reducedMotion, chartInterval: '1m' } });
}

async function savedState(page: Page): Promise<GameState> {
  return page.evaluate(key => JSON.parse(localStorage.getItem(key)!).state, SAVE_KEY);
}

test('refresh restores an ordinary position only after continuing, without offline catch-up', async ({ page }) => {
  await openGame(page);
  await page.getByLabel('保证金', { exact: true }).fill('1000');
  await page.getByRole('button', { name: '开仓 · 做多', exact: true }).click();
  const saved = await savedState(page);
  await page.reload();
  const menu = page.getByRole('dialog', { name: '继续上次交易', exact: true });
  await expect(menu).toBeVisible();
  await mkdir(evidenceDir, { recursive: true });
  await page.screenshot({ path: join(evidenceDir, 'continue.png'), fullPage: false });
  await expect(page.locator('.position-strip')).toContainText('BTC · 做多');
  await page.clock.runFor(60_000);
  await expect(page.getByRole('button', { name: '平仓', exact: true, includeHidden: true })).toBeDisabled();
  await expect(available(page)).toHaveText('¥ 8,999.00');
  await menu.getByRole('button', { name: '继续游戏', exact: true }).click();
  await expect(menu).toHaveCount(0);
  expect((await savedState(page)).simulationTimeMs).toBe(saved.simulationTimeMs);
  await page.clock.runFor(250);
  await page.getByRole('button', { name: '平仓', exact: true }).click();
  await expect(page.locator('.position-strip')).toHaveCount(0);
  await expect(page.locator('.ledger-table tbody tr')).toHaveCount(2);
});

test('active challenge restores remaining time, and completed attempt stays used after reload', async ({ page }) => {
  await openGame(page);
  await page.getByRole('button', { name: '1000× 做多', exact: true }).click();
  await page.clock.runFor(3000);
  await page.getByRole('button', { name: '游戏设置', exact: true }).click();
  await page.getByRole('button', { name: '立即保存', exact: true }).click();
  const saved = await savedState(page);
  await page.reload();
  await page.clock.runFor(60_000);
  await page.getByRole('button', { name: '继续游戏', exact: true }).click();
  expect((await savedState(page)).challenge?.elapsedMs).toBe(saved.challenge?.elapsedMs);
  await expect(page.getByRole('button', { name: '提前平仓', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '提前平仓', exact: true }).click();
  await page.reload();
  await page.getByRole('button', { name: '继续游戏', exact: true }).click();
  await expect(page.getByRole('button', { name: '1000× 做多', exact: true })).toBeDisabled();
  await expect(page.locator('[data-testid="trade-feedback"]')).toHaveCount(0);
});

test('settlement resumes with original debt and advances exactly once', async ({ page }) => {
  await openGame(page);
  await page.getByRole('button', { name: '结束今天', exact: true }).click();
  await page.reload();
  await page.getByRole('button', { name: '继续游戏', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '每日结算', exact: true });
  await expect(dialog).toContainText('第 1 天结算');
  for (let index = 0; index < 6; index++) {
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
  }
  await expect(available(page)).toHaveText('¥ 10,000.00');
  expect((await savedState(page)).debt.principalCents).toBe(60_000);
  await dialog.getByRole('button', { name: '确认并进入下一天' }).click();
  await expect(page.getByTestId('day-label')).toHaveText('DAY 02');
  expect((await savedState(page)).debt.principalCents).toBe(60_000);
});

test('new game requires explicit confirmation and cancellation preserves the current round', async ({ page }) => {
  await openGame(page);
  await page.getByLabel('保证金', { exact: true }).fill('1000');
  await page.getByRole('button', { name: '开仓 · 做多', exact: true }).click();
  await page.getByRole('button', { name: '游戏设置', exact: true }).click();
  await page.getByRole('button', { name: '开始新局', exact: true }).click();
  const confirm = page.getByRole('dialog', { name: '确认开始新局', exact: true });
  await confirm.getByRole('button', { name: '保留当前进度', exact: true }).click();
  await expect(page.locator('.position-strip')).toContainText('BTC · 做多');
  await page.getByRole('button', { name: '开始新局', exact: true }).click();
  await confirm.getByRole('button', { name: '确认开始新局', exact: true }).click();
  await expect(page.locator('.position-strip')).toHaveCount(0);
  await expect(available(page)).toHaveText('¥ 10,000.00');
  expect((await savedState(page)).position).toBeNull();
});

test('save settings trap keyboard focus and cannot activate background chart controls', async ({ page }) => {
  await openGame(page);
  await page.getByRole('button', { name: '游戏设置', exact: true }).click();
  const settings = page.getByRole('dialog', { name: '游戏设置', exact: true });
  expect(await settings.evaluate(element => element.contains(document.activeElement))).toBe(true);
  for (let index = 0; index < 12; index++) {
    await page.keyboard.press(index % 3 === 0 ? 'Shift+Tab' : 'Tab');
    expect(await settings.evaluate(element => element.contains(document.activeElement))).toBe(true);
  }
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(settings).toHaveCount(0);
  await expect(page.getByRole('button', { name: '游戏设置', exact: true })).toBeFocused();
});

test('a new round without transactions replaces the old market snapshot immediately', async ({ page }) => {
  await openGame(page);
  await page.clock.runFor(2250);
  await page.getByRole('button', { name: '游戏设置', exact: true }).click();
  await page.getByRole('button', { name: '立即保存', exact: true }).click();
  expect((await savedState(page)).simulationTimeMs).toBeGreaterThan(0);
  await page.getByRole('button', { name: '开始新局', exact: true }).click();
  await page.getByRole('button', { name: '确认开始新局', exact: true }).click();
  expect((await savedState(page)).simulationTimeMs).toBe(0);
  expect((await savedState(page)).market.prices.BTC).toBe(95_000);
});

test('damaged save remains untouched until player chooses recovery', async ({ page }) => {
  const raw = '{broken save';
  await openGame(page, raw);
  await expect(page.getByRole('dialog', { name: '存档暂时无法读取', exact: true })).toBeVisible();
  await page.clock.runFor(5000);
  expect(await page.evaluate(key => localStorage.getItem(key), SAVE_KEY)).toBe(raw);
  await page.getByRole('button', { name: '临时试玩', exact: true }).click();
  await page.clock.runFor(2000);
  expect(await page.evaluate(key => localStorage.getItem(key), SAVE_KEY)).toBe(raw);
  await expect(page.getByRole('heading', { name: '交易台', exact: true })).toBeVisible();
});

test('unsupported save can be replaced by an explicit new round', async ({ page }) => {
  await openGame(page, JSON.stringify({ version: 999, state: createInitialState() }));
  await expect(page.getByRole('dialog', { name: '存档暂时无法读取', exact: true })).toContainText('版本');
  await page.getByRole('button', { name: '开始新局并替换存档', exact: true }).click();
  expect((await savedState(page)).day).toBe(1);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('unavailable storage keeps the game playable and reports save failure', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException('quota', 'QuotaExceededError'); };
  });
  await openGame(page);
  await page.getByRole('button', { name: '游戏设置', exact: true }).click();
  await expect(page.getByTestId('save-status')).toContainText('保存失败');
  await page.getByRole('button', { name: '关闭并继续', exact: true }).click();
  await page.getByLabel('保证金', { exact: true }).fill('1000');
  await page.getByRole('button', { name: '开仓 · 做多', exact: true }).click();
  await expect(page.locator('.position-strip')).toContainText('BTC · 做多');
});

test('a read failure cannot overwrite an unreadable existing save during temporary play', async ({ page }) => {
  const original = envelope(createInitialState('preserve-read-failure'));
  await page.addInitScript(({ key, raw }) => {
    localStorage.setItem(key, raw);
    const read = Storage.prototype.getItem;
    Storage.prototype.getItem = function (requested) {
      if (requested === key) throw new DOMException('read blocked', 'SecurityError');
      return read.call(this, requested);
    };
  }, { key: SAVE_KEY, raw: original });
  await openGame(page);
  await page.clock.runFor(2000);
  expect(await page.evaluate(key => localStorage[key], SAVE_KEY)).toBe(original);
  await page.getByRole('button', { name: '游戏设置', exact: true }).click();
  await expect(page.getByRole('dialog', { name: '游戏设置', exact: true })).toContainText('读取');
});

for (const direction of ['profit', 'loss'] as const) {
  test(`real ${direction} close displays a large exact result without counting returned margin`, async ({ page }) => {
    let state = gameReducer(createInitialState(`feedback-${direction}`), { type: 'OPEN_POSITION', side: 'long', marginCents: 100_000, leverage: 10 });
    state = { ...state, market: { ...state.market, prices: { ...state.market.prices, BTC: state.position!.entryPrice * (direction === 'profit' ? 1.02 : 0.98) } } };
    state = gameReducer(state, { type: 'SYNC_POSITION' });
    await openGame(page, envelope(state));
    await page.getByRole('button', { name: '继续游戏', exact: true }).click();
    await expect(page.getByTestId('trade-feedback')).toHaveCount(0);
    await page.getByRole('button', { name: '平仓', exact: true }).click();
    const effect = page.getByTestId('trade-feedback');
    await expect(effect).toBeVisible();
    await expect(effect).toHaveAttribute('data-kind', `close-${direction}`);
    await expect.poll(() => effect.locator('.trade-feedback__portrait').evaluate(image => (image as HTMLImageElement).naturalWidth)).toBe(512);
    await expect(effect).toContainText('平仓');
    const record = (await savedState(page)).tradeLog!.at(-1)!;
    const amount = effect.locator('[data-testid="feedback-amount"]');
    await expect(amount).toContainText((Math.abs(record.dailyNetDeltaCents) / 100).toFixed(2));
    expect(Math.abs(record.dailyNetDeltaCents)).toBeLessThan(100_000);
    const box = await amount.boundingBox();
    expect(box?.height).toBeGreaterThan(55);
    expect(await effect.evaluate(element => getComputedStyle(element).pointerEvents)).toBe('none');
    await mkdir(evidenceDir, { recursive: true });
    await expect.poll(async () => effect.locator('.trade-feedback__card').evaluate(element => Number(getComputedStyle(element).opacity))).toBe(1);
    await expect.poll(async () => effect.locator('.trade-feedback__stage').evaluate(element => Number(getComputedStyle(element).opacity))).toBe(1);
    await page.screenshot({ path: join(evidenceDir, `${direction}.png`), fullPage: false });
    await page.clock.runFor(3000);
    await expect(effect).toHaveCount(0);
  });
}

test('reduced motion preference survives refresh and retains clear static close feedback', async ({ page }) => {
  const state = gameReducer(createInitialState(), { type: 'OPEN_POSITION', side: 'long', marginCents: 100_000, leverage: 10 });
  await openGame(page, envelope(state, true));
  await page.getByRole('button', { name: '继续游戏', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', 'true');
  await page.getByRole('button', { name: '平仓', exact: true }).click();
  await expect(page.getByTestId('trade-feedback')).toBeVisible();
  await expect(page.getByTestId('feedback-amount')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: '继续游戏', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', 'true');
  await expect(page.getByTestId('trade-feedback')).toHaveCount(0);
});

test('floating losses trigger distinct feedback without being recorded as a closed trade', async ({ page }) => {
  const state = gameReducer(createInitialState(), { type: 'OPEN_POSITION', side: 'long', marginCents: 100_000, leverage: 100 });
  await openGame(page, envelope(state));
  await page.getByRole('button', { name: '继续游戏', exact: true }).click();
  await page.clock.runFor(250);
  const effect = page.getByTestId('trade-feedback');
  await expect(effect).toHaveAttribute('data-accounting', 'unrealized');
  await expect(effect).toContainText('尚未平仓');
  await expect(page.locator('.position-strip')).toHaveCount(1);
  await expect(available(page)).toHaveText('¥ 8,990.00');
  await expect(page.locator('.ledger-table tbody tr')).toHaveCount(1);
});

test('a real liquidation produces a strong exact close receipt', async ({ page }) => {
  const state = gameReducer(createInitialState(), { type: 'OPEN_POSITION', side: 'long', marginCents: 100_000, leverage: 500 });
  await openGame(page, envelope(state));
  await page.getByRole('button', { name: '继续游戏', exact: true }).click();
  await page.clock.runFor(250);
  const effect = page.getByTestId('trade-feedback');
  await expect(effect).toHaveAttribute('data-kind', 'liquidation');
  await expect.poll(() => effect.locator('.trade-feedback__portrait').evaluate(image => (image as HTMLImageElement).naturalWidth)).toBe(512);
  await expect(page.locator('.position-strip')).toHaveCount(0);
  await expect.poll(() => effect.locator('.trade-feedback__card').evaluate(element => Number(getComputedStyle(element).opacity))).toBe(1);
  await expect.poll(() => effect.locator('.trade-feedback__stage').evaluate(element => Number(getComputedStyle(element).opacity))).toBe(1);
  await mkdir(evidenceDir, { recursive: true });
  await page.screenshot({ path: join(evidenceDir, 'liquidation.png'), fullPage: false });
  expect((await savedState(page)).tradeLog?.at(-1)?.action).toBe('liquidation');
});

test('close feedback at day end leaves settlement text clear and expires without market ticks', async ({ page }) => {
  const state = gameReducer(createInitialState(), { type: 'OPEN_POSITION', side: 'long', marginCents: 100_000, leverage: 10 });
  await openGame(page, envelope(state));
  await page.getByRole('button', { name: '继续游戏', exact: true }).click();
  await page.getByRole('button', { name: '结束今天', exact: true }).click();
  const effect = page.getByTestId('trade-feedback');
  await expect(effect).toHaveAttribute('data-placement', 'settlement');
  await expect.poll(() => effect.locator('.trade-feedback__card').evaluate(element => Number(getComputedStyle(element).opacity))).toBe(1);
  const receipt = await effect.locator('.trade-feedback__card').boundingBox();
  const heading = await page.getByRole('heading', { name: '第 1 天结算', exact: true }).boundingBox();
  expect(receipt!.y).toBeGreaterThanOrEqual(0);
  expect(receipt!.x).toBeGreaterThanOrEqual(0);
  expect(receipt!.x + receipt!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(receipt!.y + receipt!.height).toBeLessThanOrEqual(heading!.y);
  await mkdir(evidenceDir, { recursive: true });
  await page.screenshot({ path: join(evidenceDir, 'settlement-receipt.png'), fullPage: false });
  await page.clock.runFor(3000);
  await expect(effect).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: '每日结算', exact: true })).toBeVisible();
});

test('dramatic close feedback freezes while settings pause the game', async ({ page }) => {
  const state = gameReducer(createInitialState(), { type: 'OPEN_POSITION', side: 'long', marginCents: 100_000, leverage: 10 });
  await openGame(page, envelope(state));
  await page.getByRole('button', { name: '继续游戏', exact: true }).click();
  await page.getByRole('button', { name: '平仓', exact: true }).click();
  const effect = page.getByTestId('trade-feedback');
  const eventId = await effect.getAttribute('data-event-id');
  await page.getByRole('button', { name: '游戏设置', exact: true }).click();
  await expect(effect).toHaveAttribute('data-motion', 'paused');
  await page.clock.runFor(10_000);
  await expect(effect).toHaveAttribute('data-event-id', eventId!);
  await page.getByRole('button', { name: '关闭并继续', exact: true }).click();
  await expect(effect).toHaveAttribute('data-motion', 'running');
  await page.clock.runFor(3000);
  await expect(effect).toHaveCount(0);
});
