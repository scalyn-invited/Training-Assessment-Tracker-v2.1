// Dedicated disposable QA only: overview-browser-start.ts on ports 3124/3125/55444.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import AxeBuilder from '@axe-core/playwright';
import { mkdir } from 'node:fs/promises';
const origin = 'http://127.0.0.1:3124';
const canonical = '/platform/people?view=admins';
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
  const main = page.getByRole('main');
  const tabs = page.getByRole('navigation', { name: 'Account directories' });
  const admins = tabs.getByRole('button', { name: 'Global admins' });
  const all = tabs.getByRole('button', { name: 'All accounts' });
  const search = page.getByRole('searchbox', { name: 'Search name or email' });
  const dialog = page.getByRole('dialog', { name: 'Manage access', exact: true });
  async function selected(view) {
    await page.waitForFunction(
      (view) =>
        document
          .querySelector('nav[aria-label="Account directories"] button[aria-current=page]')
          ?.textContent?.startsWith(view === 'admins' ? 'Global admins' : 'All accounts'),
      view,
    );
    const params = new URL(page.url()).searchParams;
    assert.equal(params.get('view') ?? 'all', view);
  }
  async function find(value) {
    await search.fill(value);
    await page.getByRole('button', { name: 'Search', exact: true }).click();
  }
  assert.equal(
    await main
      .getByRole('link', { name: 'Review Global Admin access', exact: true })
      .getAttribute('href'),
    canonical,
  );
  assert.equal(
    await main.getByRole('link', { name: 'Review access', exact: true }).getAttribute('href'),
    canonical,
  );
  await main.getByRole('link', { name: 'Review access', exact: true }).click();
  await selected('admins');
  await page.goto(origin + '/platform/admins');
  await page.waitForURL('**/platform/people?view=admins');
  await selected('admins');
  await page.reload();
  await selected('admins');
  for (const [view, tab] of [
    ['all', all],
    ['admins', admins],
  ]) {
    await tab.click();
    await selected(view);
    const unchangedUrl = page.url();
    // Typing applies after the debounce; tab navigation retains the applied query.
    await search.fill('Directory QA');
    await page.waitForURL((url) => url.searchParams.get('search') === 'Directory QA');
    await tab.click();
    await selected(view);
    assert.equal(await search.inputValue(), 'Directory QA');
    assert.equal(new URL(page.url()).searchParams.get('search'), 'Directory QA');
    await (view === 'all' ? admins : all).click();
    await selected(view === 'all' ? 'admins' : 'all');
    assert.equal(await search.inputValue(), 'Directory QA');
    assert.equal(new URL(page.url()).searchParams.get('search'), 'Directory QA');
    await tab.click();
    await selected(view);
    const clear = page.getByRole('button', { name: 'Clear search', exact: true });
    await clear.click();
    await page.waitForURL(unchangedUrl);
    assert.equal(await search.inputValue(), '', `${view}: Clear search resets the applied query`);
    // Clear also cancels any pending debounce rather than restoring the draft later.
    await search.fill('Pending search draft');
    await clear.click();
    await page.waitForTimeout(400);
    assert.equal(await search.inputValue(), '', `${view}: Clear search cancels the draft`);
    assert.equal(await search.evaluate((el) => el === document.activeElement), true);
    assert.equal(page.url(), unchangedUrl);
  }
  assert.equal(
    await page
      .getByRole('navigation', { name: 'Main navigation' })
      .getByRole('link', { name: 'People & access' })
      .getAttribute('aria-current'),
    'page',
  );
  await page.getByRole('button', { name: 'Manage access for Directory QA', exact: true }).click();
  await dialog.getByText('Protected: the last active Global Admin cannot be removed.').waitFor();
  assert.equal(await dialog.getByRole('button', { name: 'Confirm revocation' }).count(), 0);
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  const directory = await (
    await api.get(origin + '/api/platform/client-accounts?view=admins')
  ).json();
  const last = await api.post(origin + '/api/platform/admins/revoke', {
    headers: { Origin: origin },
    data: {
      csrf: auth.csrf,
      id: directory.accounts[0].global_admin_id,
      reason: 'Verify isolated last-admin protection',
    },
  });
  assert.equal(last.status(), 409);
  assert.equal((await last.json()).code, 'last_administrator');
  await all.click();
  await selected('all');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.waitForURL('**/platform/people?page=2');
  await page.reload();
  await selected('all');
  assert.equal(new URL(page.url()).searchParams.get('page'), '2');
  await admins.click();
  await selected('admins');
  await page.goBack();
  await selected('all');
  assert.equal(new URL(page.url()).searchParams.get('page'), '2');
  await page.goForward();
  await selected('admins');
  await all.click();
  await selected('all');
  await page.getByRole('button', { name: 'Personal settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Personal settings', exact: true });
  assert.equal(
    await settings.getByRole('link', { name: 'Global admins', exact: true }).getAttribute('href'),
    canonical,
  );
  await settings.getByRole('link', { name: 'Global admins', exact: true }).click();
  await settings.waitFor({ state: 'hidden' });
  await selected('admins');
  await mkdir('output/playwright/global-admin-directory', { recursive: true });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );
    assert.deepEqual(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations,
      [],
    );
    await page.screenshot({
      path: `output/playwright/global-admin-directory/admins-${width}.png`,
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole('button', { name: 'Appoint Global Admin', exact: true }).click();
  await selected('all');
  assert.equal(await search.evaluate((el) => el === document.activeElement), true);
  await find('demo.1.3@example.invalid');
  const manage = page.getByRole('button', {
    name: 'Manage access for Demo Member 1.3',
    exact: true,
  });
  await manage.click();
  const global = dialog.getByRole('form', {
    name: 'Manage Global Admin access for demo.1.3@example.invalid',
  });
  await global.waitFor();
  const reason = global.getByLabel('Reason', { exact: true });
  const confirm = global.getByRole('button', { name: 'Confirm appointment', exact: true });
  let attempts = 0,
    release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/api/platform/admins/appoint', async (route) => {
    attempts++;
    const body = route.request().postDataJSON();
    assert.ok(body.expectedVersion > 0);
    assert.ok(body.csrf);
    await gate;
    await route.fulfill({
      status: 409,
      json: { message: 'Synthetic stale account', code: 'account_version_conflict' },
    });
  });
  await reason.fill('short');
  await global.getByRole('checkbox').check();
  await confirm.click();
  assert.equal(attempts, 0);
  await reason.fill('Isolated appointment review');
  await global.getByRole('checkbox').uncheck();
  await confirm.click();
  assert.equal(attempts, 0);
  await global.getByRole('checkbox').check();
  await confirm.click();
  await page.waitForFunction(
    () =>
      document
        .querySelector('form[aria-label^="Manage Global Admin"]')
        ?.getAttribute('aria-busy') === 'true',
  );
  assert.equal(await dialog.getByRole('button', { name: 'Close', exact: true }).isDisabled(), true);
  await page.keyboard.press('Escape');
  assert.equal(await dialog.isVisible(), true);
  release();
  await global.getByText('Synthetic stale account').waitFor();
  assert.equal(await confirm.isDisabled(), true);
  assert.equal(await reason.inputValue(), 'Isolated appointment review');
  await page.unroute('**/api/platform/admins/appoint');
  await global.getByRole('button', { name: 'Reload accounts' }).click();
  await manage.click();
  assert.equal(await global.getByRole('checkbox').isChecked(), false);
  const targetContext = await browser.newContext();
  async function targetLogin() {
    const guest = await (await targetContext.request.get(origin + '/api/auth/context')).json();
    const response = await targetContext.request.post(origin + '/api/auth/login', {
      headers: { Origin: origin },
      data: {
        csrf: guest.csrf,
        email: 'demo.1.3@example.invalid',
        password: 'Isolated directory member password',
      },
    });
    assert.equal(response.ok(), true, await response.text());
  }
  await targetLogin();
  await reason.fill('Isolated canonical directory appointment');
  await global.getByRole('checkbox').check();
  await confirm.click();
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(
    (await (await targetContext.request.get(origin + '/api/auth/context')).json()).user,
    null,
  );
  await admins.click();
  await selected('admins');
  await find('demo.1.3@example.invalid');
  await manage.click();
  await targetLogin();
  await reason.fill('Isolated canonical directory revocation');
  await global.getByRole('checkbox').check();
  await global.getByRole('button', { name: 'Confirm revocation', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(
    (await (await targetContext.request.get(origin + '/api/auth/context')).json()).user,
    null,
  );
  const appointed = await (
    await api.get(origin + '/api/platform/audit?action=platform.admin.appointed')
  ).json();
  const revoked = await (
    await api.get(origin + '/api/platform/audit?action=platform.admin.revoked')
  ).json();
  assert.ok(
    appointed.events.some((event) => event.reason === 'Isolated canonical directory appointment'),
  );
  assert.ok(
    revoked.events.some((event) => event.reason === 'Isolated canonical directory revocation'),
  );
  assert.equal(
    (await (await api.get(origin + '/api/platform/client-accounts?view=admins')).json())
      .activeAdmins,
    1,
  );
  await targetLogin();
  const member = await targetContext.newPage();
  await member.goto(origin + '/platform/admins');
  await member.getByRole('heading', { name: 'Global Admin access required' }).waitFor();
  assert.equal(
    (
      await targetContext.request.get(origin + '/api/platform/client-accounts?view=admins')
    ).status(),
    403,
  );
  await targetContext.close();
  assert.deepEqual(errors, []);
  console.log(
    'PASS: legacy redirect, overview/settings links, live search, query-preserving tab selection, applied/draft clearing, refresh/history/pagination, active sidebar, appointment discovery, desktop/mobile axe; reason/confirmation/version checks, pending-close protection, last-admin denial, synthetic appointment/revocation, session invalidation, audit and non-admin denial. No real permissions changed.',
  );
  await context.close();
} finally {
  await browser.close();
}
