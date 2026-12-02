import { expect, test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createInitialState } from '../../src/game/initialState';
import { gameReducer } from '../../src/game/reducer';
import { formatYuan } from '../../src/game/format';
import { selectNetWorth, selectTotalDebt } from '../../src/game/selectors';
import { targetForDay } from '../../src/game/config';

const evidence = join(tmpdir(), 'fx-end-scene-20261126');
const cases = [
  { reason: 'credit-default', text: '累计信用额度不足', cashCents: 50886, day: 6, principalCents: 75000, lifetimeBorrowedCents: 1200000 },
  { reason: 'insolvent', text: '未偿债务已超过账户权益', cashCents: 50000, day: 1, principalCents: 0, lifetimeBorrowedCents: 0 },
  { reason: 'trading-funds-exhausted', text: '交易资金已耗尽', cashCents: 0, day: 1, principalCents: 0, lifetimeBorrowedCents: 0 },
] as const;

for (const scenario of cases) test(`ending for ${scenario.reason} shows exact final accounts and restarts the same market`, async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const initial = createInitialState('久留美-终局复盘');
  const state = gameReducer({ ...initial, day: scenario.day, dailyTargetCents: targetForDay(scenario.day), cashCents: scenario.cashCents, debt: { principalCents: scenario.principalCents, unpaidInterestCents: 0 }, lifetimeBorrowedCents: scenario.lifetimeBorrowedCents }, { type: 'SETTLE_DAY' });
  expect(state.phase).toBe('failed');
  expect(state.settlementSnapshot?.failureReason).toBe(scenario.reason);
  await page.clock.install();
  await page.addInitScript(raw => localStorage.setItem('fx-last-trade.save', raw), JSON.stringify({ version: 1, savedAt: Date.now(), state, preferences: { reducedMotion: true, chartInterval: '1m' } }));
  await page.goto('/');
  await page.clock.pauseAt(new Date(Date.now() + 500));
  await page.getByRole('button', { name: '继续游戏', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '本局结束', exact: true });
  await expect(dialog.getByRole('heading', { name: /这一笔，\s*先到这里。/ })).toBeVisible();
  await expect(dialog.getByAltText('疲惫的久留美')).toBeVisible();
  await expect(dialog.getByRole('region', { name: '结束原因' })).toContainText(scenario.text);
  for (const [label, amount] of [['可用资金', state.cashCents], ['总债务', selectTotalDebt(state)], ['净身家', selectNetWorth(state)]] as const) {
    await expect(dialog.locator('.end-accounts > div').filter({ hasText: label }).locator('dd')).toHaveText(formatYuan(amount));
  }
  await mkdir(evidence, { recursive: true });
  for (const width of scenario.reason === 'credit-default' ? [2219, 1366, 390, 320] : [1366]) {
    await page.setViewportSize({ width, height: width === 2219 ? 1035 : width > 640 ? 768 : 844 });
    await dialog.evaluate(element => element.scrollTop = 0);
    expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await expect(dialog.getByRole('heading', { name: '本局回顾', exact: true })).toBeVisible();
    await page.screenshot({ path: join(evidence, `${scenario.reason}-${width}.png`), animations: 'disabled' });
    await dialog.getByText('查看本局行情种子', { exact: true }).click();
    await expect(dialog.locator('details p')).toHaveText(state.seed as string);
    await dialog.getByText('查看本局行情种子', { exact: true }).click();
  }
  await dialog.getByRole('button', { name: '重新开始', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('day-label')).toHaveText('DAY 01');
  const restarted = await page.evaluate(() => JSON.parse(localStorage.getItem('fx-last-trade.save')!).state);
  expect(restarted.seed).toBe(state.seed);
  expect(restarted.cashCents).toBe(1000000);
  expect(restarted.debt).toEqual({ principalCents: 0, unpaidInterestCents: 0 });
  expect(errors).toEqual([]);
});
