import { defineConfig } from '@playwright/test';
import base from './playwright.overview.config';
export default defineConfig({
  ...base,
  globalTeardown: './scripts/assessment-browser-teardown.ts',
  webServer: {
    ...base.webServer,
    command: 'node --import tsx scripts/overview-browser-start.ts',
    env: { TRACKER_QA_ORDERLY_STOP: '1' },
  },
  testDir: 'tests/assessment-directory-ui-browser',
});
