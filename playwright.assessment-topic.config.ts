import { defineConfig } from '@playwright/test';
import base from './playwright.assessment-preview.config';
export default defineConfig({
  ...base,
  testDir: 'tests/assessment-topic-browser',
  webServer: {
    ...base.webServer,
    env: {
      TRACKER_QA_ORDERLY_STOP: '1',
      AI_AUTHORING_LIMIT_MICRO_USD: '1000000',
      AI_AUTHORING_CALL_LIMIT: '20',
    },
  },
});
