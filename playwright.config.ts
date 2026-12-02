import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
import { defineConfig } from '@playwright/test';
// Windows Playwright teardown can terminate the server before its signal handler runs.
// Workers inherit the identifier; only the runner that created it owns this exit hook.
if (!process.env.TRACKER_QA_SNAPSHOT_ID) {
  const id = randomUUID();
  process.env.TRACKER_QA_SNAPSHOT_ID = id;
  const snapshot = path.resolve('apps', '.qa-web-' + id);
  process.once('exit', () => {
    rmSync(snapshot, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });
}
process.env.PLAYWRIGHT_BROWSERS_PATH = path.resolve('.runtime/browsers');
export default defineConfig({
  expect: { timeout: 15000 },
  testDir: 'tests/browser',
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:3110',
    headless: true,
    actionTimeout: 15000,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  reporter: [['list'], ['html', { open: 'never' }]],
  webServer: {
    command: 'tsx scripts/browser-start.ts',
    url: 'http://127.0.0.1:3110/api/health/ready',
    reuseExistingServer: process.env.TRACKER_REUSE_TEST_SERVER === '1',
    timeout: 180000,
  },
});
