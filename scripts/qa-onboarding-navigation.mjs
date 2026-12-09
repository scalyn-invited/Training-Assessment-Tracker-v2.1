// Run only against scripts/overview-browser-start.ts on the dedicated QA ports below.
// Uses fictional seeded users; never submits an account creation or invitation.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';

const origin = 'http://127.0.0.1:3124';
const output = 'output/playwright/global-admin-onboarding';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const errors = [];
const writes = [];
async function login(email, password) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', (error) => errors.push(error.message));
  // Even an accidental final confirmation must never create or send anything.
  await page.route('**/api/accounts/**', async (route) => {
    if (route.request().method() !== 'GET') {
      writes.push(route.request().url());
      await route.abort();
    } else await route.continue();
  });
  if (email === 'onboarding@example.invalid') {
    const initial = await (await context.request.get(origin + '/api/auth/context')).json();
    if (!initial.installed) {
      const setup = await context.request.post(origin + '/api/auth/setup', {
        headers: { Origin: origin },
        data: {
          csrf: initial.csrf,
          name: 'Onboarding QA',
          email,
          password,
          demoPassword: 'Isolated onboarding member password',
        },
      });
      assert.equal(setup.ok(), true, await setup.text());
    }
  }
  await page.goto(origin + '/login');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL((url) => url.pathname !== '/login');
  return { page, context };
}
async function shell(page, expected) {
  await page.locator(`[data-application-shell="${expected}"]`).waitFor();
}
async function reviewOnly(page, clientName) {
  const client = page.getByRole('combobox', { name: 'Client', exact: true });
  await client.waitFor();
  await client.selectOption({ label: clientName });
  await page.getByLabel('Name', { exact: true }).fill('Navigation QA only');
  await page.getByLabel('Email', { exact: true }).fill('not-created@example.invalid');
  await page.getByLabel('Reason', { exact: true }).fill('Review navigation only, do not create');
  await page.getByRole('button', { name: 'Review and continue', exact: true }).click();
  assert.equal(
    await page.getByRole('group', { name: 'Review account action' }).count(),
    0,
    'Current password remains required before review',
  );
  await page.getByLabel('Your current password', { exact: true }).fill('Not submitted to the API');
  await page.getByRole('button', { name: 'Review and continue', exact: true }).click();
  const review = page.getByRole('group', { name: 'Review account action' });
  await review.waitFor();
  assert.match(await review.innerText(), new RegExp(clientName));
  await page.getByRole('button', { name: 'Create private link', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Back to details', exact: true }).click();
  await page.getByRole('combobox', { name: 'Account operation' }).selectOption('existing');
  await page.getByRole('button', { name: 'Review and continue', exact: true }).click();
  await page.getByRole('heading', { name: 'Review invitation', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Back to details', exact: true }).click();
}
async function layoutCheck(page, filename) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
      .violations,
    [],
  );
  await page.screenshot({ path: `${output}/${filename}.png`, fullPage: true });
}
try {
  const { page, context } = await login(
    'onboarding@example.invalid',
    'Isolated onboarding administrator password',
  );
  for (const query of ['?search=demo&page=2', '?view=admins&search=Onboarding&page=2']) {
    const directory = '/platform/people' + query;
    await page.goto(origin + directory);
    await page.getByRole('searchbox', { name: 'Search name or email' }).waitFor();
    // Wait for applied filters, not the initial pre-effect render.
    await page.waitForFunction(
      (expected) =>
        document.querySelector('a[href*="add-account"]')?.getAttribute('href') ===
        '/platform/people/add-account' + expected,
      query,
    );
    await page.getByRole('link', { name: 'Add account', exact: true }).click();
    await shell(page, 'platform');
    await page.getByRole('heading', { name: 'Accounts', exact: true }).waitFor();
    const back = page.getByRole('link', { name: 'Back to People & access', exact: true });
    assert.equal(await back.getAttribute('href'), directory);
    assert.equal(
      await page
        .getByRole('navigation', { name: 'Main navigation' })
        .getByRole('link', { name: 'People & access' })
        .getAttribute('aria-current'),
      'page',
    );
    await page.reload();
    await back.waitFor();
    assert.equal(await back.getAttribute('href'), directory);
    await back.click();
    await page.getByRole('heading', { name: 'People & access', exact: true }).waitFor();
    assert.equal(new URL(page.url()).pathname + new URL(page.url()).search, directory);
    assert.equal(
      await page.getByRole('searchbox', { name: 'Search name or email' }).inputValue(),
      query.includes('admins') ? 'Onboarding' : 'demo',
    );
    await page.getByRole('button', { name: 'Previous', exact: true }).waitFor();
    assert.equal(
      await page.getByRole('button', { name: 'Previous', exact: true }).isEnabled(),
      true,
    );
    await page.goBack();
    await back.waitFor();
    await page.goForward();
    await page.getByRole('heading', { name: 'People & access', exact: true }).waitFor();
  }
  await page.goto(origin + '/platform/people/add-account');
  await page.getByRole('combobox', { name: 'Client', exact: true }).waitFor();
  await layoutCheck(page, 'platform-desktop');
  await page.setViewportSize({ width: 390, height: 844 });
  await layoutCheck(page, 'platform-mobile');
  await reviewOnly(page, 'Demo Client 2');
  await page.goto(
    origin + '/platform/people/add-account?view=bad&page=-1&returnTo=https://example.invalid',
  );
  assert.equal(
    await page
      .getByRole('link', { name: 'Back to People & access', exact: true })
      .getAttribute('href'),
    '/platform/people',
  );
  // Original /accounts remains Learning even for a Global Admin.
  await page.goto(origin + '/accounts');
  await shell(page, 'learning');
  assert.equal(
    await page.getByRole('link', { name: 'Back to workspace', exact: true }).getAttribute('href'),
    '/dashboard',
  );
  await context.close();
  console.log(
    'PASS: Platform shell, People active state, both directory tabs/search/page, reload and browser history, safe return URL, original Global Admin /accounts, desktop/mobile axe and overflow.',
  );

  const clientSession = await login(
    'demo.1.0@example.invalid',
    'Isolated onboarding member password',
  );
  const clientPage = clientSession.page;
  const api = clientSession.context.request;
  const state = await (await api.get(origin + '/api/auth/context')).json();
  const clients = await (await api.get(origin + '/api/clients')).json();
  const chosen = clients.find((client) => client.name === 'Demo Client 1');
  const selected = await api.post(origin + '/api/clients/select', {
    headers: { Origin: origin },
    data: { csrf: state.csrf, clientId: chosen.id },
  });
  assert.equal(selected.ok(), true);
  await clientPage.goto(origin + '/people');
  await clientPage.getByRole('link', { name: 'Add account', exact: true }).click();
  await clientPage.waitForURL('**/accounts');
  await shell(clientPage, 'learning');
  assert.equal(new URL(clientPage.url()).pathname, '/accounts');
  assert.equal(
    await clientPage
      .getByRole('link', { name: 'Back to workspace', exact: true })
      .getAttribute('href'),
    '/dashboard',
  );
  const select = clientPage.getByRole('combobox', { name: 'Client', exact: true });
  await select.waitFor();
  assert.equal(await select.inputValue(), chosen.id);
  assert.deepEqual(await select.locator('option').allTextContents(), [
    'Choose client…',
    'Demo Client 1',
  ]);
  await layoutCheck(clientPage, 'client-desktop');
  await reviewOnly(clientPage, 'Demo Client 1');
  await clientPage.goto(origin + '/accounts');
  await clientPage.setViewportSize({ width: 390, height: 844 });
  await clientPage.getByRole('combobox', { name: 'Client', exact: true }).waitFor();
  await layoutCheck(clientPage, 'client-mobile');
  await clientPage.getByRole('link', { name: 'Back to workspace', exact: true }).click();
  await clientPage.waitForURL('**/dashboard');
  await clientPage.goto(origin + '/platform/people/add-account');
  await clientPage
    .getByRole('heading', { name: 'Global Admin access required', exact: true })
    .waitFor();
  assert.equal(await clientPage.getByRole('button', { name: 'Review and continue' }).count(), 0);
  await clientSession.context.close();
  assert.deepEqual(writes, [], 'No account writes or invitations may be submitted');
  assert.deepEqual(errors, []);
  console.log(
    'PASS: Client People onboarding, selected-client isolation, required password, explicit review for new/existing accounts, dashboard return, Platform role denial, desktop/mobile axe and overflow; zero account mutation requests.',
  );
} finally {
  await browser.close();
}
