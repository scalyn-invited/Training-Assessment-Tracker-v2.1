import { defineConfig } from '@playwright/test';
import base from './playwright.overview.config';
const origin = 'http://127.0.0.1:' + (process.env.OVERVIEW_QA_WEB_PORT ?? '3110');
export default defineConfig({
  ...base,
  testDir: 'tests/assessment-builder-ui-browser',
  use: { ...base.use, baseURL: origin },
  webServer: { ...base.webServer, url: origin + '/api/health/ready' },
});
