import { defineConfig } from '@playwright/test';
import base from './playwright.overview.config';
const origin = 'http://127.0.0.1:' + (process.env.OVERVIEW_QA_WEB_PORT ?? '3110');
export default defineConfig({
  ...base,
  testDir: 'tests/assessment-preview-browser',
  use: { ...base.use, baseURL: origin },
  globalTeardown: './scripts/assessment-browser-teardown.ts',
  webServer: {
    ...base.webServer,
    command: 'node --import tsx scripts/overview-browser-start.ts',
    env: { TRACKER_QA_ORDERLY_STOP: '1' },
    url: origin + '/api/health/ready',
  },
});
