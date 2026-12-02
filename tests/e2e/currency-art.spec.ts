import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const pairs = ['BTC', 'ETH', 'SOL', 'DOGE', 'SHIB', 'PEPE'];
const evidenceDir = join(tmpdir(), 'fx-currency-art-20261126');

test('all six supplied icons load and follow the observed market through fullscreen', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.clock.install();
  await page.goto('/');
  await page.clock.pauseAt(new Date(Date.now() + 500));
  await expect(page.locator('.ticker-card .currency-icon')).toHaveCount(6);
  for (const pair of pairs) {
    const card = page.locator('.ticker-card').filter({ has: page.locator('b', { hasText: new RegExp(`^${pair}$`) }) });
    const icon = card.locator('.currency-icon');
    await expect.poll(() => icon.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBe(96);
    await expect(icon).toHaveAttribute('src', `/assets/currency/${pair.toLowerCase()}.svg`);
    await card.click();
    await expect(card).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.chart-card h2 .currency-icon')).toHaveAttribute('data-currency', pair);
    await expect(page.locator('.trading-card h2 .currency-icon')).toHaveAttribute('data-currency', pair);
  }
  await mkdir(evidenceDir, { recursive: true });
  await page.locator('.market-ticker').screenshot({ path: join(evidenceDir, 'six-coins.png') });
  await page.getByRole('button', { name: '全屏图表', exact: true }).click();
  const fullscreen = page.getByRole('dialog', { name: 'PEPE 全屏图表', exact: true });
  await expect(fullscreen.locator('h2 .currency-icon')).toHaveAttribute('data-currency', 'PEPE');
  await page.keyboard.press('Escape');
  expect(errors).toEqual([]);
});

test('observing another coin preserves position and ledger icons, including narrow layout', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await page.clock.pauseAt(new Date(Date.now() + 500));
  await page.getByLabel('保证金', { exact: true }).fill('1000');
  await page.getByRole('button', { name: '开仓 · 做多', exact: true }).click();
  await page.locator('.ticker-card').filter({ hasText: 'Pepe' }).click();
  await expect(page.locator('.position-strip .currency-icon')).toHaveAttribute('data-currency', 'BTC');
  await expect(page.locator('.ledger-table tbody .currency-icon')).toHaveAttribute('data-currency', 'BTC');
  await page.getByRole('button', { name: '平仓', exact: true }).click();
  await expect(page.locator('.trade-feedback__receipt .currency-icon')).toHaveAttribute('data-currency', 'BTC');
  await page.clock.runFor(3000);
  await page.getByRole('button', { name: '1000× 做多', exact: true }).click();
  await expect(page.locator('.challenge-badge .currency-icon')).toHaveAttribute('data-currency', 'PEPE');
  await page.getByRole('button', { name: '提前平仓', exact: true }).click();
  await page.clock.runFor(3000);
  await mkdir(evidenceDir, { recursive: true });
  for (const width of [390, 1024, 1366]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    for (const card of await page.locator('.ticker-card').all()) {
      const image = await card.locator('.currency-icon').boundingBox();
      const bounds = await card.boundingBox();
      expect(image!.x).toBeGreaterThanOrEqual(bounds!.x);
      expect(image!.x + image!.width).toBeLessThanOrEqual(bounds!.x + bounds!.width);
    }
    await page.screenshot({ path: join(evidenceDir, `layout-${width}.png`), fullPage: true });
  }
});
