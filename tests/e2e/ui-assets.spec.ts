import { expect, test, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { ASSET_MANIFEST } from '../../src/assets/manifest';
import { createInitialState } from '../../src/game/initialState';
import { gameReducer } from '../../src/game/reducer';
import type { GameState } from '../../src/game/types';

const evidence = 'D:/FX/work/ui-assets-evidence';
const errors = new WeakMap<Page, string[]>();
const saved = (page: Page): Promise<GameState> => page.evaluate(() => JSON.parse(localStorage.getItem('fx-last-trade.save')!).state);
test.beforeEach(({ page }) => {
  const entries: string[] = []; errors.set(page, entries);
  page.on('pageerror', error => entries.push(error.message));
  page.on('console', message => { if (message.type() === 'error') entries.push(message.text()); });
});
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]));
async function open(page: Page, state?: GameState, reducedMotion = false) {
  await page.clock.install();
  if (state) await page.addInitScript(raw => localStorage.setItem('fx-last-trade.save', raw), JSON.stringify({ version: 1, savedAt: Date.now(), state, preferences: { reducedMotion, chartInterval: '1m' } }));
  await page.goto('/');
  await page.clock.pauseAt(new Date(Date.now() + 500));
  if (state) await page.getByRole('button', { name: '继续游戏', exact: true }).click();
}

test('all twenty-four supplied UI and market/settlement resources decode at their real sheet dimensions', async ({ page }) => {
  await open(page);
  const assets = Object.entries(ASSET_MANIFEST).filter(([key]) => /^(ui\.|market\.|settlement\.)/.test(key));
  expect(assets).toHaveLength(24);
  const actual = await page.evaluate(async paths => Promise.all(paths.map(path => new Promise<number[]>((resolve, reject) => {
    const image = new Image(); image.onload = () => resolve([image.naturalWidth, image.naturalHeight]); image.onerror = () => reject(new Error(path)); image.src = path;
  }))), assets.map(([,asset]) => asset.path));
  expect(actual).toEqual(assets.map(([,asset]) => [asset.size![0] * asset.frames, asset.size![1]]));
  await expect(page.locator('.game-brand__mark img')).toHaveAttribute('src', '/assets/ui/logo-mark.svg');
  await expect(page.locator('[data-ui-icon="play"]')).toBeVisible();
  expect(await page.locator('.game-card').first().evaluate(element => getComputedStyle(element).backgroundImage)).toContain('pink-paper-tile.png');
});

test('price and event sheets crop to their containers and stop advancing while settings are open', async ({ page }) => {
  await open(page);
  const effect = page.locator('.chart-price-pulse .frame-animation');
  const before = await effect.getAttribute('data-frame-index');
  await page.clock.runFor(100);
  expect(await effect.getAttribute('data-frame-index')).not.toBe(before);
  await expect(page.locator('.chart-event-burst')).toBeVisible();
  expect(await page.locator('.chart-price-pulse').evaluate(element => {
    const frame = element.querySelector('.frame-animation__sprite')!;
    return [element.getBoundingClientRect().width, frame.getBoundingClientRect().width, getComputedStyle(frame).backgroundSize];
  })).toEqual([32, 32, '800% 100%']);
  await page.getByRole('button', { name: '游戏设置', exact: true }).click();
  const frozen = await effect.getAttribute('data-frame-index');
  await page.clock.runFor(1000);
  await expect(effect).toHaveAttribute('data-frame-index', frozen!);
  await page.getByRole('button', { name: '关闭并继续', exact: true }).click();
  await page.clock.runFor(100);
  expect(await effect.getAttribute('data-frame-index')).not.toBe(frozen);
});

test('a missed goal plays failure art and shows the debt notice while repayment remains operable', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: '结束今天', exact: true }).click();
  const modal = page.getByRole('dialog', { name: '每日结算', exact: true });
  const failure = modal.locator('[data-asset-effect="settlement.effect.failure"] .frame-animation');
  await expect(failure).toBeVisible();
  await expect(modal.locator('[data-borrowed="true"]')).toContainText('新增借款已记入债务账');
  await page.clock.runFor(200);
  expect(Number(await failure.getAttribute('data-frame-index'))).toBeGreaterThan(0);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const frozen = await failure.getAttribute('data-frame-index');
  await page.clock.runFor(1000);
  await expect(failure).toHaveAttribute('data-frame-index', frozen!);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.runFor(100);
  expect(await failure.getAttribute('data-frame-index')).not.toBe(frozen);
  await expect(modal).toContainText('目标未达成');
  expect((await saved(page)).cashCents).toBe(1000000);
  expect((await saved(page)).debt.principalCents).toBe(60000);
  await mkdir(evidence, { recursive: true });
  for (const width of [1366, 390]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await modal.getByLabel('主动还款', { exact: true }).fill('0');
    await modal.getByRole('button', { name: '确认并进入下一天' }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${evidence}/settlement-debt-${width}.png`, animations: 'disabled' });
  }
  await modal.getByRole('button', { name: '确认并进入下一天' }).click();
  await expect(page.getByTestId('day-label')).toHaveText('DAY 02');
});

test('real profitable trading selects success art and static representative frames under reduced motion', async ({ page }) => {
  let state = gameReducer(createInitialState('art-success'), { type: 'OPEN_POSITION', side: 'long', marginCents: 100000, leverage: 10 });
  state = { ...state, market: { ...state.market, prices: { ...state.market.prices, BTC: state.position!.entryPrice * 1.08 } } };
  state = gameReducer(state, { type: 'SYNC_POSITION' });
  await open(page, state, true);
  await page.getByRole('button', { name: '平仓', exact: true }).click();
  const receipt = page.getByTestId('trade-feedback');
  await expect(receipt.locator('[data-asset-effect="settlement.effect.success"]')).toBeVisible();
  const record = (await saved(page)).tradeLog!.at(-1)!;
  await expect(receipt.getByTestId('feedback-amount')).toContainText((record.dailyNetDeltaCents / 100).toFixed(2));
  await page.clock.runFor(2500);
  await page.getByRole('button', { name: '结束今天', exact: true }).click();
  const modal = page.getByRole('dialog', { name: '每日结算', exact: true });
  await expect(modal).toContainText('目标达成');
  const frames = modal.locator('[data-asset-effect="settlement.effect.success"] .frame-animation');
  await expect(frames).toHaveAttribute('data-frame-index', '5');
  await page.clock.runFor(1000);
  await expect(frames).toHaveAttribute('data-frame-index', '5');
  await expect(modal.locator('[data-asset-effect="settlement.effect.debtWarning"]')).toHaveCount(0);
  await page.screenshot({ path: `${evidence}/settlement-success.png`, animations: 'disabled' });
});

test('pixel art stays within desktop and narrow layouts', async ({ page }) => {
  await open(page);
  await page.clock.runFor(3000);
  await mkdir(evidence, { recursive: true });
  for (const width of [1366, 1024, 390]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `${evidence}/pixel-ui-${width}.png`, animations: 'disabled' });
  }
});

test('a fresh seeded liquidation shows its supplied flash behind the exact receipt', async ({ page }) => {
  const state = gameReducer(createInitialState(), { type: 'OPEN_POSITION', side: 'long', marginCents: 100000, leverage: 500 });
  await open(page, state);
  await page.clock.runFor(250);
  const receipt = page.getByTestId('trade-feedback');
  await expect(receipt).toHaveAttribute('data-kind', 'liquidation');
  await expect(receipt.locator('[data-asset-effect="market.effect.liquidationFlash"]')).toBeVisible();
  expect(await receipt.evaluate(element => getComputedStyle(element).pointerEvents)).toBe('none');
  await page.screenshot({ path: `${evidence}/liquidation-art.png`, animations: 'disabled' });
});
