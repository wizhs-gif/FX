import { expect, test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const evidence = join(tmpdir(), 'fx-settlement-redesign-20261126');

test('day-end scene scales to a large screen and keeps the ledger and repayment usable on mobile', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.clock.install();
  await page.goto('/');
  await page.clock.pauseAt(new Date(Date.now() + 500));
  await page.getByRole('button', { name: '结束今天', exact: true }).click();
  const modal = page.getByRole('dialog', { name: '每日结算', exact: true });
  await mkdir(evidence, { recursive: true });
  for (const width of [2219, 1366, 390]) {
    await page.setViewportSize({ width, height: width === 2219 ? 1035 : 844 });
    await modal.evaluate(element => element.scrollTop = 0);
    await expect(modal.getByAltText('有些紧张的久留美')).toBeVisible();
    const card = await modal.locator('.settlement-card').boundingBox();
    expect(card!.width).toBeLessThanOrEqual(width);
    if (width > 1300) expect(card!.width).toBeGreaterThan(1000);
    expect(await modal.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await expect(modal.getByRole('heading', { name: '债务账目 独立记账' })).toBeVisible();
    await expect(modal.locator('.settlement-accounts')).toContainText('新增借款');
    await expect(modal.locator('.settlement-accounts')).toContainText('当前总债务');
    await page.screenshot({ path: join(evidence, `settlement-${width}.png`), animations: 'disabled' });
    await modal.getByLabel('主动还款', { exact: true }).fill('100');
    await modal.getByRole('button', { name: '确认并进入下一天', exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(evidence, `repayment-${width}.png`), animations: 'disabled' });
  }
  await modal.getByRole('button', { name: '确认并进入下一天', exact: true }).click();
  await expect(page.getByTestId('day-label')).toHaveText('DAY 02');
  const state = await page.evaluate(() => JSON.parse(localStorage.getItem('fx-last-trade.save')!).state);
  expect(state.cashCents).toBe(990000);
  expect(state.debt.principalCents).toBe(50000);
  expect(errors).toEqual([]);
});
