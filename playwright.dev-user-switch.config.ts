import { defineConfig } from '@playwright/test';
import base from './playwright.config';
process.env.NODE_ENV = 'development';
process.env.TRAINING_DEV_USER_SWITCH_ENABLED = 'true';
process.env.TRAINING_AUTH_MODE = 'local_password';
process.env.TRAINING_LOCAL_PRODUCTION = 'false';
process.env.TRAINING_ENVIRONMENT = 'test';
process.env.TRACKER_QA_WEB_SNAPSHOT = '1';
export default defineConfig({ ...base, testDir: 'tests/dev-user-switch-browser' });
