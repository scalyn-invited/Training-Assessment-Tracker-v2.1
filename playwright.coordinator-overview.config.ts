import { defineConfig } from '@playwright/test';
import base from './playwright.overview.config';
const origin = 'http://127.0.0.1:3298';
export default defineConfig({
  ...base,
  testDir: 'tests/coordinator-overview-browser',
  use: { ...base.use, baseURL: origin },
  webServer: {
    ...base.webServer,
    command: 'tsx scripts/overview-browser-start.ts',
    url: origin + '/api/health/ready',
    env: {
      OVERVIEW_QA_WEB_PORT: '3298',
      OVERVIEW_QA_API_PORT: '3299',
      OVERVIEW_QA_DB_PORT: '55488',
    },
  },
});
