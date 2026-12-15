import { readFile } from 'node:fs/promises';
import type { Route } from '@playwright/test';

// Keep this synthetic transport closed to network traffic. The shared shell's
// decorative icons are served from the checked-in assets, not a live server.
const icons = new Set([
  ...['clients', 'workspace', 'switch', 'logout', 'moon', 'dot'].map(
    (name) => `/images/overview/${name}.svg`,
  ),
  ...['Home', 'MenuBook', 'Checklist', 'Notifications', 'Group', 'Settings'].map(
    (name) => `/client-workspace/Nav${name}.svg`,
  ),
]);
export async function serveShellAsset(route: Route, origin: string): Promise<boolean> {
  const url = new URL(route.request().url());
  if (url.origin !== origin || route.request().method() !== 'GET' || !icons.has(url.pathname))
    return false;
  await route.fulfill({
    contentType: 'image/svg+xml',
    body: await readFile(`apps/web/public${url.pathname}`),
  });
  return true;
}
