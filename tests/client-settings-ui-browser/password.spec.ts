import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('Settings password retains validation, recovery, navigation and session revocation', async ({
  page,
  browser,
}) => {
  test.setTimeout(180000);
  const origin = 'http://127.0.0.1:3110';
  const email = 'password-ui@example.invalid',
    password = 'Isolated password settings passphrase',
    next = 'Updated isolated settings passphrase';
  async function post(path: string, data: Record<string, unknown>) {
    const context = await (await page.request.get('/api/auth/context')).json();
    const response = await page.request.post('/api' + path, {
      headers: { Origin: origin },
      data: { ...data, csrf: context.csrf },
    });
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  }
  await post('/auth/setup', {
    name: 'Password reviewer',
    email,
    password,
    demoPassword: 'Separate fictional settings passphrase',
  });
  await page.goto('/settings/password');
  await expect(page).toHaveURL(/\/login$/);
  await post('/auth/login', { email, password });
  const clients = await (await page.request.get('/api/clients')).json();
  await post('/clients/select', { clientId: clients[0].id });
  await page.goto('/settings/appearance');
  await page
    .getByRole('navigation', { name: 'Client settings' })
    .getByRole('link', { name: 'Password', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'Change password', exact: true })).toBeVisible();
  await expect(
    page
      .getByRole('navigation', { name: 'Client settings' })
      .getByRole('link', { name: 'Password', exact: true }),
  ).toHaveAttribute('aria-current', 'page');
  for (const width of [1440, 800, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations,
    ).toEqual([]);
    if (width === 1440 || width === 390)
      await page.screenshot({
        path: `output/playwright/client-settings/password-${width}.png`,
        fullPage: true,
      });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page
    .getByRole('button', { name: /^Theme(?: |$)/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.screenshot({
    path: 'output/playwright/client-settings/password-dark.png',
    fullPage: true,
  });
  expect(
    await page
      .locator('img[src="/images/client-settings/info.svg"]')
      .evaluate((el: HTMLImageElement) => ({
        loaded: el.complete && el.naturalWidth > 0,
        width: el.getBoundingClientRect().width,
        height: el.getBoundingClientRect().height,
      })),
  ).toEqual({ loaded: true, width: 18, height: 18 });
  const current = page.locator('input[name="current"]'),
    fresh = page.locator('input[name="next"]'),
    confirmation = page.locator('input[name="confirmation"]');
  const save = page.getByRole('button', { name: 'Save password', exact: true });
  await current.fill(password);
  await fresh.fill('short');
  await confirmation.fill('short');
  await save.click();
  expect(await fresh.evaluate((el: HTMLInputElement) => el.validity.tooShort)).toBe(true);
  await fresh.fill(next);
  await confirmation.fill('Different isolated settings passphrase');
  await save.click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('The passwords must match.');
  await confirmation.fill(next);
  await page.getByRole('button', { name: 'Show new password', exact: true }).click();
  await expect(fresh).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Hide new password', exact: true }).click();
  await expect(fresh).toHaveAttribute('type', 'password');
  page.once('dialog', (d) => d.dismiss());
  await page
    .getByRole('navigation', { name: 'Client settings' })
    .getByRole('link', { name: 'Appearance', exact: true })
    .click();
  await expect(page).toHaveURL(/\/settings\/password$/);
  await current.fill('Incorrect current password value');
  await save.click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText(
    'Your current password could not be confirmed.',
  );
  await current.fill(password);
  await page.route('**/api/auth/password', (route) =>
    route.fulfill({
      status: 503,
      json: { message: 'Synthetic password service outage. Try saving again.' },
    }),
  );
  await save.click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'Synthetic password service outage.',
  );
  await expect(fresh).toHaveValue(next);
  await page.unroute('**/api/auth/password');
  const second = await browser.newContext({ baseURL: origin });
  try {
    const guest = await (await second.request.get('/api/auth/context')).json();
    expect(
      (
        await second.request.post('/api/auth/login', {
          headers: { Origin: origin },
          data: { csrf: guest.csrf, email, password },
        })
      ).ok(),
    ).toBe(true);
    let release!: () => void;
    const hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    let calls = 0;
    await page.route('**/api/auth/password', async (route) => {
      calls++;
      await hold;
      await route.continue();
    });
    await save.click();
    await expect(page.getByRole('button', { name: 'Saving password...' })).toBeDisabled();
    expect(calls).toBe(1);
    release();
    await expect(page).toHaveURL(/\/login\?passwordChanged=1$/);
    expect((await (await second.request.get('/api/auth/context')).json()).user).toBeNull();
    await post('/auth/login', { email, password: next });
    await post('/clients/select', { clientId: clients[0].id });
    await page.goto('/settings/password');
    await expect(current).toHaveValue('');
  } finally {
    await second.close();
  }
});
