import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('switch between roles without passwords; responsive picker, recovery and cross-tab protection', async ({
  page,
  request,
  context,
}) => {
  test.setTimeout(180000);
  const origin = 'http://127.0.0.1:3110';
  async function post(route: string, data: Record<string, unknown>) {
    const auth = await (await request.get('/api/auth/context')).json();
    const response = await request.post('/api/auth/' + route, {
      headers: { Origin: origin },
      data: { ...data, csrf: auth.csrf },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    return response.json();
  }
  await post('setup', {
    name: 'Switcher administrator',
    email: 'switcher@example.invalid',
    password: 'Private switch browser passphrase',
    demoPassword: 'Separate synthetic browser passphrase',
  });
  await post('login', {
    email: 'switcher@example.invalid',
    password: 'Private switch browser passphrase',
  });
  await context.addCookies((await request.storageState()).cookies);
  expect((await context.request.get('/api/auth/dev-users?role=invalid')).status()).toBe(422);
  expect((await context.request.get('/api/auth/dev-users?clientId=invalid')).status()).toBe(422);
  await page.goto('/platform');
  await expect(
    page.getByText('Development user switching enabled', { exact: false }),
  ).toBeVisible();
  const other = await context.newPage();
  await other.goto('/platform');
  await expect(other.getByRole('button', { name: 'Switch user', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Personal settings', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Personal settings' })
    .getByRole('button', { name: 'Switch user', exact: true })
    .click();
  const picker = page.getByRole('dialog', { name: 'Switch user', exact: true });
  await expect(picker).toBeVisible();
  await expect(picker.getByLabel('Search name or email')).toBeFocused();
  await expect(picker.getByText('31 available test accounts')).toBeVisible();
  await picker.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(picker.getByText('Page 2 of 2')).toBeVisible();
  await picker.getByLabel('Client', { exact: true }).selectOption({ label: 'Demo Client 1' });
  await expect(picker.getByText('10 available test accounts')).toBeVisible();
  await expect(picker.getByText('Page 2 of 2')).not.toBeVisible();
  await picker.getByLabel('Role', { exact: true }).selectOption('member');
  await expect(picker.getByText('7 available test accounts')).toBeVisible();
  await picker.getByLabel('Search name or email').fill('demo.2.3@');
  await expect(picker.getByText('No test accounts match your filters.')).toBeVisible();
  await picker.getByLabel('Client', { exact: true }).selectOption({ label: 'Demo Client 2' });
  await expect(picker.getByText('1 available test account', { exact: true })).toBeVisible();
  await picker.getByLabel('Client', { exact: true }).selectOption({ label: 'Demo Client 1' });
  await expect(picker.getByText('No test accounts match your filters.')).toBeVisible();
  await picker.getByRole('button', { name: 'Reset filters' }).click();
  await expect(picker.getByLabel('Client', { exact: true })).toHaveValue('');
  await expect(picker.getByLabel('Role', { exact: true })).toHaveValue('all');
  await expect(picker.getByText('31 available test accounts')).toBeVisible();
  await picker.getByLabel('Role', { exact: true }).selectOption('global_admin');
  await expect(picker.getByText('1 available test account', { exact: true })).toBeVisible();
  await expect(picker.getByRole('table', { name: 'Available test accounts' })).toBeVisible();
  await expect(picker.getByRole('cell', { name: 'Global Admin', exact: true })).toHaveCount(1);
  await expect(picker.getByText('Page 2 of 2')).not.toBeVisible();
  await picker.getByLabel('Role', { exact: true }).selectOption('client_admin');
  await expect(picker.getByText('3 available test accounts')).toBeVisible();
  await picker.getByLabel('Role', { exact: true }).selectOption('coordinator');
  await expect(picker.getByText('6 available test accounts')).toBeVisible();
  await picker.getByLabel('Search name or email').fill('demo.1.3@');
  await expect(picker.getByText('No test accounts match your filters.')).toBeVisible();
  await picker.getByLabel('Role', { exact: true }).selectOption('member');
  await expect(picker.getByText('1 available test account', { exact: true })).toBeVisible();
  await picker.getByLabel('Role', { exact: true }).selectOption('all');
  await picker.getByLabel('Search name or email').fill('no-match');
  await expect(picker.getByText('No test accounts match your search.')).toBeVisible();
  await picker.getByRole('button', { name: 'Reset filters' }).click();
  await expect(picker.getByText('31 available test accounts')).toBeVisible();
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect((await new AxeBuilder({ page }).include('dialog[open]').analyze()).violations).toEqual(
      [],
    );
    expect(
      await picker
        .locator('button')
        .evaluateAll((buttons) =>
          buttons.every((button) => button.getBoundingClientRect().height >= 44),
        ),
    ).toBe(true);
  }
  await page.screenshot({ path: 'test-results/dev-switch-mobile.png', fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await picker.getByLabel('Search name or email').fill('demo.1.3@');
  await expect(picker.getByText('1 available test account', { exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/dev-switch-desktop.png', fullPage: true });
  await picker.getByRole('button', { name: /Switch to .*demo.1.3/ }).click();
  await expect(page).toHaveURL(/\/(clients|dashboard)/);
  await expect(page.getByText(/Development user switching enabled.*demo.1.3/)).toBeVisible();
  await expect(other.getByRole('dialog', { name: 'User changed in another tab' })).toBeVisible();
  await other.getByRole('button', { name: 'Reload current session' }).click();
  await expect(
    other.getByRole('dialog', { name: 'User changed in another tab' }),
  ).not.toBeVisible();
  await other.close();
  for (const email of ['demo.1.2@', 'switcher@example.invalid']) {
    await page.getByRole('button', { name: 'Switch user', exact: true }).click();
    await picker.getByLabel('Search name or email').fill(email);
    await expect(picker.getByText('1 available test account', { exact: true })).toBeVisible();
    await picker.getByRole('button', { name: /^Switch to / }).click();
    await expect(
      page.getByText('Development user switching enabled', { exact: false }),
    ).toBeVisible();
  }
  await expect(page).toHaveURL(/\/platform$/);
  await page.getByRole('button', { name: 'Switch user', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(picker).not.toBeVisible();
  await expect(page.getByRole('button', { name: 'Switch user', exact: true })).toBeFocused();
  // Directory failures offer a bounded retry without changing identity.
  await page.route('**/api/auth/dev-users?**', (route) =>
    route.fulfill({ status: 503, json: { message: 'Test directory temporarily unavailable.' } }),
  );
  await page.getByRole('button', { name: 'Switch user', exact: true }).click();
  await expect(picker.getByRole('alert')).toHaveText('Test directory temporarily unavailable.');
  await page.unroute('**/api/auth/dev-users?**');
  await picker.getByRole('button', { name: 'Try loading again' }).click();
  await expect(picker.getByText('31 available test accounts')).toBeVisible();
  await picker.getByRole('button', { name: 'Close', exact: true }).click();
  // Real form guards must run before an identity change.
  await page.goto('/platform/appearance');
  await page
    .getByRole('textbox', { name: 'Application name', exact: true })
    .fill('Unsaved switch draft');
  await page.getByRole('button', { name: 'Switch user', exact: true }).click();
  await picker.getByLabel('Search name or email').fill('demo.1.3@');
  await expect(picker.getByText('1 available test account', { exact: true })).toBeVisible();
  await picker.getByRole('button', { name: /^Switch to / }).click();
  await page.getByRole('button', { name: 'Keep editing', exact: true }).click();
  expect(await page.locator('input[name="appName"]').inputValue()).toBe('Unsaved switch draft');
  // A failed switch requires reconciliation, never an automatic retry.
  let switches = 0;
  await page.route('**/api/auth/dev-switch-user', async (route) => {
    switches++;
    await route.fulfill({
      status: 503,
      json: { message: 'Switch outcome could not be confirmed.' },
    });
  });
  await picker.getByRole('button', { name: /^Switch to / }).click();
  await page
    .getByRole('dialog', { name: 'Discard unsaved changes?' })
    .getByRole('button', { name: 'Discard changes', exact: true })
    .click();
  await expect(
    page.getByText('The workspace change could not be confirmed.', { exact: false }),
  ).toBeVisible();
  expect(switches).toBe(1);
  await page.unroute('**/api/auth/dev-switch-user');
  await page.getByRole('button', { name: 'Try loading again', exact: true }).click();
  await expect(page.getByText(/Current user: Switcher administrator/)).toBeVisible();
});
