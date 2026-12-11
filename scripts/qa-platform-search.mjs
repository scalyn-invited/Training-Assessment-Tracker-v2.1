// Dedicated disposable QA only: overview-browser-start.ts on ports 3124/3125/55444.
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { expect as baseExpect } from '@playwright/test';
const expect = baseExpect.configure({ timeout: 60000 });

const origin = 'http://127.0.0.1:3124';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  page.setDefaultNavigationTimeout(60000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const api = context.request;
  await expect
    .poll(async () => (await api.get(origin + '/api/health/ready')).ok(), { timeout: 120000 })
    .toBe(true);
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

  const requests = [];
  let delayedDone = false;
  await page.route('**/api/platform/client-accounts?*', async (route) => {
    const url = new URL(route.request().url());
    const search = url.searchParams.get('search') || '';
    const pageNo = Number(url.searchParams.get('page') || 1);
    requests.push({ kind: 'accounts', search, page: pageNo });
    if (search === 'slow') await new Promise((resolve) => setTimeout(resolve, 1400));
    await route.fulfill({
      json: {
        accounts:
          search === 'none'
            ? []
            : [
                {
                  id: 'qa-account',
                  name: search || 'Example account',
                  email: 'example@example.invalid',
                  permission_version: 1,
                  memberships: [],
                  roles: [],
                  defaultClientId: '',
                  global_admin_id: null,
                  account_active: true,
                },
              ],
        clients: [],
        total: search === 'none' ? 0 : 45,
        page: pageNo,
        accountTotal: 45,
        adminTotal: 25,
        activeAdmins: 2,
        allowJoin: true,
      },
    });
    if (search === 'slow') delayedDone = true;
  });
  await page.route('**/api/platform/clients?*', async (route) => {
    const url = new URL(route.request().url());
    const search = url.searchParams.get('search') || '';
    const pageNo = Number(url.searchParams.get('page') || 1);
    requests.push({ kind: 'clients', search, page: pageNo });
    if (search === 'slow') await new Promise((resolve) => setTimeout(resolve, 1400));
    await route.fulfill({
      json: {
        clients:
          search === 'none'
            ? []
            : [
                {
                  id: 'qa-client',
                  name: search || 'Example client',
                  active: true,
                  suspended: false,
                  version: 1,
                  members: 1,
                  admins: 1,
                },
              ],
        total: search === 'none' ? 0 : 45,
        all: 45,
        page: pageNo,
      },
    });
    if (search === 'slow') delayedDone = true;
  });
  let mutations = 0;
  await page.route('**/api/**', async (route) => {
    if (route.request().method() !== 'GET') {
      mutations++;
      await route.abort();
    } else await route.fallback();
  });
  for (const spec of [
    {
      path: '/platform/people?view=admins&page=2',
      form: 'Find people',
      input: 'Search name or email',
      key: 'search',
      pageKey: 'page',
      kind: 'accounts',
    },
    {
      path: '/platform/clients?status=active&page=2',
      form: 'Find clients',
      input: 'Search clients',
      key: 'client_search',
      pageKey: 'page',
      kind: 'clients',
    },
    {
      path: '/platform/clients?status=active&client_search=kept&account_page=2#client-account-access',
      form: 'Find client accounts',
      input: 'Search accounts',
      key: 'account_search',
      pageKey: 'account_page',
      kind: 'accounts',
    },
  ]) {
    await page.goto(origin + spec.path);
    const form = page.getByRole('search', { name: spec.form, exact: true });
    const input = form.getByRole('searchbox', { name: spec.input, exact: true });
    await expect(input).toBeVisible();
    await expect.poll(() => requests.some((r) => r.kind === spec.kind && r.page === 2)).toBe(true);
    const start = requests.length;
    // Dispatch within one browser task so runner/CPU latency cannot exceed the debounce.
    await input.evaluate((element) => {
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      for (const value of ['a', 'al', 'alpha']) {
        setValue.call(element, value);
        element.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    await expect.poll(() => new URL(page.url()).searchParams.get(spec.key)).toBe('alpha');
    await expect
      .poll(
        () =>
          requests
            .slice(start)
            .filter((r) => r.kind === spec.kind)
            .at(-1)?.search,
      )
      .toBe('alpha');
    assert(!requests.slice(start).some((r) => r.search === 'a' || r.search === 'al'));
    assert.equal(new URL(page.url()).searchParams.get(spec.pageKey), null);
    if (spec.form === 'Find people')
      assert.equal(new URL(page.url()).searchParams.get('view'), 'admins');
    else assert.equal(new URL(page.url()).searchParams.get('status'), 'active');
    if (spec.key === 'account_search')
      assert.equal(new URL(page.url()).searchParams.get('client_search'), 'kept');
    await input.fill('enter');
    await input.press('Enter');
    await expect.poll(() => new URL(page.url()).searchParams.get(spec.key)).toBe('enter');
    await page.goBack();
    await expect(input).toHaveValue('alpha');
    await page.goForward();
    await expect(input).toHaveValue('enter');
    await input.fill('pending');
    await page.goBack();
    await expect(input).toHaveValue('alpha');
    await page.waitForTimeout(450);
    assert.equal(new URL(page.url()).searchParams.get(spec.key), 'alpha');
    await input.fill('slow');
    delayedDone = false;
    await expect.poll(() => requests.at(-1)?.search).toBe('slow');
    await input.fill('none');
    await expect.poll(() => new URL(page.url()).searchParams.get(spec.key)).toBe('none');
    await expect.poll(() => delayedDone).toBe(true);
    const region =
      spec.form === 'Find people'
        ? page.getByRole('region', { name: 'Global admins directory' })
        : spec.form === 'Find clients'
          ? page.getByRole('region', { name: 'Clients', exact: true })
          : page.getByRole('region', { name: 'Client account access' });
    await expect(region.getByRole('status')).toContainText(
      spec.kind === 'clients'
        ? '0 matching clients'
        : spec.form === 'Find people'
          ? 'of 0'
          : '0 matching accounts',
    );
    const clear = form.getByRole('button', { name: 'Clear search', exact: true });
    await clear.focus();
    await page.keyboard.press('Enter');
    await expect(input).toHaveValue('');
    await expect(input).toBeFocused();
    assert.equal(new URL(page.url()).searchParams.get(spec.key), null);
    await input.fill('refresh');
    await expect.poll(() => new URL(page.url()).searchParams.get(spec.key)).toBe('refresh');
    await page.reload();
    await expect(input).toHaveValue('refresh');
    const next =
      spec.form === 'Find client accounts'
        ? region.getByRole('button', { name: 'Next accounts', exact: true })
        : region.getByRole('button', { name: 'Next', exact: true });
    await next.click();
    await expect.poll(() => new URL(page.url()).searchParams.get(spec.pageKey)).toBe('2');
    await input.fill('reset');
    await expect.poll(() => new URL(page.url()).searchParams.get(spec.key)).toBe('reset');
    assert.equal(new URL(page.url()).searchParams.get(spec.pageKey), null);
    if (spec.form === 'Find people') {
      await page.getByRole('button', { name: 'All accounts', exact: false }).click();
      await expect(input).toHaveValue('reset');
      assert.notEqual(new URL(page.url()).searchParams.get('view'), 'admins');
      await page.goBack();
      await expect(
        page.getByRole('button', { name: 'Global admins', exact: false }),
      ).toHaveAttribute('aria-current', 'page');
    }
    const violations = (
      await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
    ).violations;
    assert.deepEqual(violations, [], spec.form + ' accessibility');
    for (const width of [320, 390, 768]) {
      await page.setViewportSize({ width, height: 900 });
      if (width === 390)
        await page.screenshot({ path: '.runtime/search-' + spec.key + '-390.png', fullPage: true });
      assert(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        spec.form + ' overflow at ' + width,
      );
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    console.log(
      'PASS',
      spec.form,
      'typing, coalescing, Enter, page reset, filters, history, pending navigation, stale responses, keyboard clear, reload and responsive layout',
    );
  }
  assert.equal(mutations, 0);
  assert.deepEqual(errors, []);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
