import { defineConfig } from '@playwright/test';
import base from './playwright.assessment-preview.config';
export default defineConfig({ ...base, testDir: 'tests/assessment-builder-ui-browser' });
