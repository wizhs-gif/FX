import { defineConfig } from '@playwright/test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 30_000,
  outputDir: join(tmpdir(), 'fx-playtest-results'),
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:5180',
    channel: 'chrome',
    headless: true,
    viewport: { width: 1366, height: 768 },
  },
  webServer: {
    command: `"${process.execPath}" node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5180 --strictPort`,
    url: 'http://127.0.0.1:5180',
    reuseExistingServer: !process.env.CI,
  },
});
