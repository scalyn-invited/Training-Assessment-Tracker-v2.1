import { test, expect } from '@playwright/test';
import { Database } from '../../packages/database/src/database.js';
import AxeBuilder from '@axe-core/playwright';
test('client administration dashboard is scoped, responsive and recoverable', async ({ page }) => {
  test.setTimeout(180000);
  const origin = 'http://127.0.0.1:3110',
    password = 'Local workspace test password';
  const post = async (path: string, data: Record<string, unknown>) => {
    const context = await (await page.request.get('/api/auth/context')).json();
    const response = await page.request.post('/api' + path, {
      headers: { Origin: origin },
      data: { ...data, csrf: context.csrf },
    });
    expect(response.ok(), await response.text()).toBe(true);
  };
  await post('/auth/setup', {
    name: 'Workspace owner',
    email: 'owner@example.invalid',
    password: 'Workspace owner test password',
    demoPassword: password,
  });
  // Give both test users their equivalent seeded membership in the second client.
  const db = new Database('postgresql://postgres:postgres@127.0.0.1:55432/postgres');
  try {
    for (const roleIndex of [0, 1]) {
      const updated = await db.pool.query(
        `WITH membership AS (
           INSERT INTO client_memberships(id, organisation_id, environment, user_id)
           SELECT gen_random_uuid(), o.id, 'test', u.id FROM organisations o, users u
           WHERE o.name = 'Demo Client 2' AND u.email = $1 AND u.environment = 'test'
           RETURNING *
         )
         INSERT INTO role_assignments(id, user_id, role, organisation_id, environment,
           client_membership_id, scope_type, scope_key, granted_by, reason)
         SELECT gen_random_uuid(), m.user_id, $2, m.organisation_id, 'test', m.id, 'client',
           'client:' || m.organisation_id, u.id, 'Isolated multi-client browser fixture'
         FROM membership m, users u WHERE u.email = 'owner@example.invalid' AND u.environment = 'test'`,
        [`demo.1.${roleIndex}@example.invalid`, roleIndex === 0 ? 'admin' : 'coordinator'],
      );
      expect(updated.rowCount).toBe(1);
    }
  } finally {
    await db.close();
  }
  await post('/auth/login', { email: 'demo.1.0@example.invalid', password });
  const [client, secondClient] = await (await page.request.get('/api/clients')).json();
  await post('/clients/select', { clientId: client.id });
  const summary = '/api/clients/workspace-summary?clientId=' + client.id;
  expect(await (await page.request.get(summary)).json()).toMatchObject({
    members: 10,
    admins: 1,
    invitations: 0,
    coordinators: 2,
    plans: 0,
    reviews: 0,
    appeals: 0,
  });
  expect(
    (
      await page.request.get(
        '/api/clients/workspace-summary?clientId=00000000-0000-4000-8000-000000000000',
      )
    ).status(),
  ).toBe(403);
  await page.goto('/dashboard');
  const workspace = page.getByRole('region', { name: 'Client Admin workspace' });
  await expect(workspace.getByText('Only one Client Admin')).toBeVisible();
  await expect(workspace.locator('dt')).toHaveCount(6);
  await expect(workspace.locator('dd')).toHaveText(['10', '2', '0', '0', '0', '0']);
  const quick = workspace.getByRole('navigation', { name: 'Quick links' });
  await expect(quick.getByRole('link', { name: /^Assessment appeals/ })).toHaveAttribute('href', '/assessments#appeal-routing');
  await expect(quick.getByRole('link', { name: /^Learning appeals/ })).toHaveAttribute('href', '/learning-reviews#learning-appeal-routing');
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
      .violations,
  ).toEqual([]);
  await page
    .getByRole('button', { name: /^Theme(?: |$)/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(workspace.getByText('Only one Client Admin')).toBeVisible();
  await quick.getByRole('link').first().focus();
  await page.keyboard.press('Tab');
  await expect(quick.getByRole('link').nth(1)).toBeFocused();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByRole('form', { name: 'Active client' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Client ' + client.name, exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(
      await workspace
        .locator('img:visible')
        .evaluateAll((images) => images.every((el) => (el as HTMLImageElement).naturalWidth > 0)),
    ).toBe(true);
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations,
    ).toEqual([]);
    await page.evaluate(() => {
      (document.activeElement as HTMLElement)?.blur();
      window.scrollTo(0, 0);
    });
    await page.screenshot({
      path: 'output/playwright/client-admin-workspace/' + width + '.png',
      fullPage: true,
    });
  }
  await quick.getByRole('link', { name: /^Learning appeals/ }).click();
  await expect(page.getByRole('heading', { name: 'Assign learning appeal reviewers' })).toBeInViewport();
  await page.goto('/dashboard');
  await quick.getByRole('link', { name: /Learning plans/ }).click();
  await expect(page.getByRole('heading', { name: 'Training plans in your scope' })).toBeVisible();
  await page.route('**/api/clients/workspace-summary?*', (route) =>
    route.fulfill({ status: 503, json: { message: 'Temporary overview outage' } }),
  );
  await page.goto('/dashboard');
  await expect(workspace.getByRole('alert')).toBeVisible();
  await expect(quick.getByRole('link', { name: /Account access/ })).toBeVisible();
  await expect(workspace.locator('dd [aria-label="Unavailable"]')).toHaveCount(6);
  await page.unroute('**/api/clients/workspace-summary?*');
  await workspace.getByRole('button', { name: 'Try again' }).click();
  await expect(workspace.getByText('Only one Client Admin')).toBeVisible();
  async function checkClientSwitching(roleMarker: ReturnType<typeof page.getByRole>) {
    let current = client;
    for (const [width, target] of [[1440, secondClient], [390, client]] as const) {
      await page.setViewportSize({ width, height: 900 });
      await page.getByRole('button', { name: 'Client ' + current.name, exact: true }).click();
      await page.getByRole('link', { name: 'Choose your client' }).click();
      await page.getByRole('button', { name: target.name, exact: true }).click();
      await expect(page).toHaveURL(/\/dashboard$/);
      await expect(page.getByRole('button', { name: 'Client ' + target.name, exact: true })).toBeVisible();
      await expect(roleMarker).toBeVisible();
      expect((await (await page.request.get('/api/auth/context')).json()).client.id).toBe(target.id);
      current = target;
    }
  }
  await checkClientSwitching(workspace);
  await post('/auth/logout', {});
  await post('/auth/login', { email: 'demo.1.1@example.invalid', password });
  await post('/clients/select', { clientId: client.id });
  expect((await page.request.get(summary)).status()).toBe(403);
  await page.goto('/dashboard');
  await checkClientSwitching(page.getByRole('heading', { name: 'Recent activity' }));
  await expect(workspace).toHaveCount(0);
});
