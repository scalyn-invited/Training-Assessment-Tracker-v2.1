// Dedicated disposable QA only: overview-browser-start.ts on ports 3124/3125/55444.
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
  const event = {
    id: 'fixture-event',
    action: 'platform.client.updated',
    target_id: 'fixture-client',
    reason: 'Reviewed client update',
    changes: { name: { before: 'Old name', after: 'New name' } },
    created_at: '2026-12-10T08:00:00.000Z',
    actor_name: 'Fixture administrator',
    operator_reference: null,
  };
  let mode = 'empty',
    release,
    gate,
    mutations = 0;
  const requests = [];
  await page.route('**/api/**', async (route) => {
    if (route.request().method() === 'POST') {
      mutations++;
      return route.abort();
    }
    return route.continue();
  });
  await page.route('**/api/platform/audit*', async (route) => {
    const params = new URL(route.request().url()).searchParams;
    requests.push(params.toString());
    if (mode === 'loading') await gate;
    if (mode === 'error')
      return route.fulfill({
        status: 503,
        json: { message: 'Audit temporarily unavailable. Try again.' },
      });
    const pageNumber = Number(params.get('page') || 1);
    const populated = mode === 'populated' || (mode === 'paged' && pageNumber === 1);
    await route.fulfill({
      json: {
        events: populated ? [event] : [],
        total: mode === 'empty' ? 0 : 1,
        actions: ['platform.client.updated'],
        page: pageNumber,
      },
    });
  });
  const region = page.getByRole('region', { name: 'Administrative audit', exact: true });
  const form = page.getByRole('form', { name: 'Filter audit events' });
  const search = page.getByRole('searchbox', { name: 'Search reason or target' });
  const apply = page.getByRole('button', { name: 'Apply filters', exact: true });
  const fresh = region.getByText('No administrative activity recorded yet', { exact: true });
  const filtered = region.getByText('No events match your filters', { exact: true });
  await page.goto(origin + '/platform/audit?keep=retained#events');
  await expect(fresh).toBeVisible();
  await expect(region.getByRole('status')).toHaveText('0 administrative events');
  await expect(region).toContainText('Client updates and Global Admin access changes appear here');
  await expect(region.getByRole('button', { name: 'Clear filters', exact: true })).toHaveCount(0);
  await search.fill('Unapplied draft');
  await expect(fresh).toBeVisible();
  await expect(filtered).toHaveCount(0);
  await apply.click();
  await expect(filtered).toBeVisible();
  await expect(region.getByRole('status')).toHaveText('0 matching events');
  const clear = region.getByRole('button', { name: 'Clear filters', exact: true });
  await clear.focus();
  await page.keyboard.press('Enter');
  await expect(fresh).toBeVisible();
  await expect(search).toBeFocused();
  await expect(search).toHaveValue('');
  assert.equal(new URL(page.url()).searchParams.get('keep'), 'retained');
  assert.equal(new URL(page.url()).hash, '#events');
  for (const [key, value] of [
    ['query', 'absent'],
    ['action', 'platform.client.updated'],
    ['actor', 'Nobody'],
    ['target', 'missing'],
    ['from', '2026-12-01'],
    ['to', '2026-12-10'],
  ]) {
    await page.goto(origin + '/platform/audit?' + new URLSearchParams({ [key]: value }));
    await expect(filtered).toBeVisible();
    await expect(fresh).toHaveCount(0);
    await expect(region.getByRole('status')).toHaveText('0 matching events');
  }
  const filters = {
    action: 'platform.client.updated',
    query: 'Reviewed',
    actor: 'Fixture administrator',
    target: 'fixture-client',
    from: '2026-12-01',
    to: '2026-12-10',
  };
  mode = 'error';
  await page.goto(origin + '/platform/audit?' + new URLSearchParams(filters));
  await expect(region.getByRole('alert')).toContainText('Audit temporarily unavailable');
  await expect(fresh).toHaveCount(0);
  await expect(filtered).toHaveCount(0);
  await expect(region.getByRole('status')).toHaveCount(0);
  await expect(region.getByRole('table')).toHaveCount(0);
  await expect(search).toHaveValue(filters.query);
  await expect(page.getByLabel('Actor name', { exact: true })).toHaveValue(filters.actor);
  await expect(page.getByLabel('Exact target ID', { exact: true })).toHaveValue(filters.target);
  await expect(page.getByLabel('From (UTC)', { exact: true })).toHaveValue(filters.from);
  await expect(page.getByLabel('To (UTC)', { exact: true })).toHaveValue(filters.to);
  await expect(page.getByRole('combobox', { name: 'Action', exact: true })).toHaveValue(
    filters.action,
  );
  const failedRequest = requests.at(-1),
    failedUrl = page.url();
  mode = 'populated';
  await region.getByRole('button', { name: 'Retry audit', exact: true }).click();
  await expect(region.getByRole('status')).toHaveText('1 matching event');
  await expect(region.getByRole('table')).toContainText(event.reason);
  assert.equal(requests.at(-1), failedRequest);
  assert.equal(page.url(), failedUrl);
  await search.fill('Pending request');
  gate = new Promise((resolve) => (release = resolve));
  mode = 'loading';
  await apply.click();
  await expect(region.getByRole('status')).toHaveText('Loading administrative events…');
  await expect(region).toHaveAttribute('aria-busy', 'true');
  await expect(fresh).toHaveCount(0);
  await expect(filtered).toHaveCount(0);
  await expect(region.getByRole('table')).toHaveCount(0);
  mode = 'empty';
  release();
  await expect(filtered).toBeVisible();
  await expect(region).toHaveAttribute('aria-busy', 'false');
  mode = 'paged';
  await page.goto(origin + '/platform/audit?page=2');
  await expect(region.getByText('No events on this page', { exact: true })).toBeVisible();
  await expect(region.getByRole('status')).toHaveText('1 administrative event');
  await expect(fresh).toHaveCount(0);
  await region.getByRole('button', { name: 'Return to first page', exact: true }).click();
  await expect(region.getByRole('table')).toContainText(event.reason);
  assert.equal(new URL(page.url()).searchParams.get('page'), null);
  const { mkdir } = await import('node:fs/promises');
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  await mkdir('output/playwright/audit-empty', { recursive: true });
  mode = 'empty';
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const view of ['unfiltered', 'filtered']) {
      await page.goto(origin + '/platform/audit' + (view === 'filtered' ? '?query=absent' : ''));
      await expect(view === 'filtered' ? filtered : fresh).toBeVisible();
      assert.deepEqual(
        (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
          .violations,
        [],
      );
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
      );
      await page.screenshot({
        path: `output/playwright/audit-empty/${view}-${width}.png`,
        fullPage: true,
      });
    }
  }
  assert.equal(mutations, 0);
  assert.deepEqual(errors, []);
  console.log(
    'PASS: unfiltered and all six filtered empty cases; draft vs applied filters; keyboard Clear filters; populated counts; loading exclusivity; failed request retains filters and exact retry; out-of-range page recovery; desktop/mobile axe and overflow; zero mutations.',
  );
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
