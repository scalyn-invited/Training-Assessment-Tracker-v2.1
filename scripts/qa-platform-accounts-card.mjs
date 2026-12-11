// Dedicated disposable QA only: overview-browser-start.ts on ports 3124/3125/55444.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { expect as baseExpect } from '@playwright/test';
const expect = baseExpect.configure({ timeout: 20000 });

const origin = 'http://127.0.0.1:3124';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.setDefaultNavigationTimeout(60000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const api = context.request;
  const initial = await (await api.get(origin + '/api/auth/context')).json();
  if (!initial.installed) {
    const setup = await api.post(origin + '/api/auth/setup', {
      headers: { Origin: origin },
      data: {
        csrf: initial.csrf,
        name: 'Directory QA',
        email: 'directory@example.invalid',
        password: 'Isolated directory administrator password',
        demoPassword: 'Isolated directory member password',
      },
    });
    assert.equal(setup.ok(), true, await setup.text());
  }
  await page.goto(origin + '/login');
  await page.getByLabel('Email', { exact: true }).fill('directory@example.invalid');
  await page
    .getByLabel('Password', { exact: true })
    .fill('Isolated directory administrator password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL('**/platform');
  const auth = await (await api.get(origin + '/api/auth/context')).json();
  assert.equal(
    auth.user.environment,
    'test',
    'Never mutate permissions outside isolated test fixtures',
  );
  const card = page.getByRole('link', {
    name: 'Accounts — active accounts with active sign-in identities',
    exact: true,
  });
  const overviewAccounts = await (await api.get(origin + '/api/platform/client-accounts')).json();
  const allAccounts = await (
    await api.get(origin + '/api/platform/client-accounts?view=all')
  ).json();
  assert.equal(overviewAccounts.total, allAccounts.total);
  assert.equal(overviewAccounts.total, allAccounts.accountTotal);
  await expect(card.locator('strong')).toHaveText(String(allAccounts.total));
  console.log('Observed Accounts destination:', await card.getAttribute('href'));
  await expect(card).toHaveAttribute('href', '/platform/people?view=all');
  const tabs = page.getByRole('navigation', { name: 'Account directories' });
  const all = tabs.getByRole('button', { name: 'All accounts' });
  const admins = tabs.getByRole('button', { name: 'Global admins' });
  await page.goto(origin + '/platform/people?view=admins');
  await expect(admins).toHaveAttribute('aria-current', 'page');
  await page
    .getByRole('navigation', { name: 'Main navigation', exact: true })
    .getByRole('link', { name: 'Overview', exact: true })
    .click();
  await expect(card).toBeVisible();
  await card.focus();
  await expect(card).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(origin + '/platform/people?view=all');
  await expect(all).toHaveAttribute('aria-current', 'page');
  await expect(all).toContainText(String(allAccounts.accountTotal));
  await expect(admins).not.toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('searchbox', { name: 'Search name or email' })).toHaveValue('');
  await page.reload();
  await expect(all).toHaveAttribute('aria-current', 'page');
  await page.goto(origin + '/platform/clients#client-account-access');
  await expect(
    page.getByRole('heading', { name: 'Client account access', exact: true }),
  ).toBeVisible();
  assert.deepEqual(errors, []);
  console.log(
    'PASS: Accounts count equals unfiltered All accounts total; accessible name preserved; Enter activation selects All accounts after Global admins; refresh preserves selection; client-specific access remains available. No permission mutations.',
  );
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
