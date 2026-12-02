import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInitialState } from '../../src/game/initialState';

const evidence = join(tmpdir(), 'fx-kurumi-art-20261126');

test('supplied portraits load for every character state with crisp, complete canvases', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.clock.install();
  await page.goto('/');
  await mkdir(evidence, { recursive: true });
  for (const emotion of ['calm', 'focused', 'excited', 'worried', 'desperate', 'relieved'] as const) {
    const state = createInitialState('character-art');
    state.world!.character.emotion = emotion;
    await page.evaluate(state => localStorage.setItem('fx-last-trade.save', JSON.stringify({
      version: 1, savedAt: Date.now(), state, preferences: { reducedMotion: true, chartInterval: '1m' },
    })), state);
    await page.reload();
    const portrait = page.locator('.kurumi-portrait');
    await expect(portrait).toBeVisible();
    await expect.poll(() => portrait.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBe(512);
    expect(await portrait.evaluate(image => (image as HTMLImageElement).naturalHeight)).toBe(448);
    expect(await portrait.evaluate(image => getComputedStyle(image).imageRendering)).toBe('pixelated');
    await page.getByRole('button', { name: '继续游戏', exact: true }).click();
    const artBox = await portrait.boundingBox();
    const panelBox = await page.locator('.character-portrait').boundingBox();
    expect(artBox!.height).toBeLessThanOrEqual(panelBox!.height);
    await page.locator('.character-card').screenshot({ path: join(evidence, `${emotion}.png`) });
  }
  expect(errors).toEqual([]);
});

test('all supplied portraits ship locally and the character panel fits a narrow screen', async ({ page, request }) => {
  for (const name of ['base', 'calm', 'determined', 'exhausted', 'nervous', 'panic', 'profit']) {
    const response = await request.get(`/assets/characters/jiurumi/kurumi-${name}.png`);
    expect(response.ok()).toBe(true);
    expect(response.headers()['content-type']).toContain('image/png');
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect.poll(() => page.locator('.kurumi-portrait').evaluate(image => (image as HTMLImageElement).naturalWidth)).toBe(512);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await mkdir(evidence, { recursive: true });
  await page.screenshot({ path: join(evidence, 'mobile.png'), fullPage: true });
});
