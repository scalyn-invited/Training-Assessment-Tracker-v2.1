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
  const before = (await (await api.get(origin + '/api/platform/clients')).json()).total;
  await page.goto(origin + '/platform/clients');
  await page.getByRole('button', { name: 'Create client', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Create client', exact: true });
  const name = dialog.getByLabel('Directory name', { exact: true });
  const reason = dialog.getByLabel('Creation reason', { exact: true });
  const submit = dialog.getByRole('button', { name: 'Create client', exact: true });
  await expect(dialog.getByText('Fields marked * are required.')).toBeVisible();
  await expect(dialog.locator('#client-reason-help')).toContainText('At least 8 characters');
  await expect(name).toHaveAttribute('required', '');
  await expect(reason).toHaveAttribute('required', '');
  await expect(name).toHaveAttribute('aria-describedby', 'client-name-help');
  await expect(reason).toHaveAttribute('aria-describedby', 'client-reason-help');
  let attempts = 0,
    mode = 'failure',
    lastBody;
  await page.route('**/api/platform/clients', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    attempts++;
    lastBody = route.request().postDataJSON();
    if (mode === 'success') return route.fulfill({ json: {} });
    if (mode === 'reason')
      return route.fulfill({
        status: 422,
        json: { code: 'reason_required', message: 'Give a reason of 8 to 2000 characters.' },
      });
    if (mode === 'name')
      return route.fulfill({
        status: 422,
        json: { code: 'invalid_client', message: 'Enter a client name and current version.' },
      });
    return route.fulfill({
      status: 503,
      json: { message: 'Client service temporarily unavailable.' },
    });
  });
  await submit.focus();
  await page.keyboard.press('Enter');
  await expect(dialog.locator('#client-name-error')).toHaveText('Enter a directory name.');
  await expect(dialog.locator('#client-reason-error')).toHaveText('Enter a creation reason.');
  await expect(name).toBeFocused();
  await expect(name).toHaveAttribute('aria-describedby', 'client-name-help client-name-error');
  await expect(reason).toHaveAttribute(
    'aria-describedby',
    'client-reason-help client-reason-error',
  );
  for (const [n, r, error] of [
    ['   ', '        ', 'Enter a creation reason.'],
    [
      'Valid client',
      '1234567',
      'Enter at least 8 characters, excluding leading and trailing spaces.',
    ],
    [
      'Valid client',
      ' 1234567 ',
      'Enter at least 8 characters, excluding leading and trailing spaces.',
    ],
  ]) {
    await name.fill(n);
    await reason.fill(r);
    await submit.click();
    await expect(dialog.locator('#client-reason-error')).toHaveText(error);
    await expect(name).toHaveValue(n);
    await expect(reason).toHaveValue(r);
  }
  assert.equal(attempts, 0);
  await name.fill('Valid client');
  await reason.fill('12345678');
  await submit.click();
  await expect(dialog.getByText('Client service temporarily unavailable.')).toBeVisible();
  await expect(name).toHaveValue('Valid client');
  await expect(reason).toHaveValue('12345678');
  for (const field of ['name', 'reason']) {
    mode = field;
    await submit.click();
    await expect(dialog.locator(`#client-${field}-error`)).toBeVisible();
    await expect(field === 'name' ? name : reason).toBeFocused();
    await expect(name).toHaveValue('Valid client');
    await expect(reason).toHaveValue('12345678');
  }
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  const { mkdir } = await import('node:fs/promises');
  await mkdir('output/playwright/create-client-guidance', { recursive: true });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.deepEqual(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations,
      [],
    );
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );
    await page.screenshot({
      path: `output/playwright/create-client-guidance/${width}.png`,
      fullPage: true,
    });
  }
  mode = 'failure';
  await name.fill('N'.repeat(160));
  await reason.fill('R'.repeat(2000));
  await submit.click();
  await expect(dialog.getByText('Client service temporarily unavailable.')).toBeVisible();
  assert.equal(lastBody.name.length, 160);
  assert.equal(lastBody.reason.length, 2000);
  await expect(name).toHaveValue('N'.repeat(160));
  await expect(reason).toHaveValue('R'.repeat(2000));
  // Bypass native maxlength to exercise defensive validation without sending invalid data.
  for (const [input, size, id] of [
    [name, 161, 'name'],
    [reason, 2001, 'reason'],
  ]) {
    await name.fill('Valid client');
    await reason.fill('12345678');
    await input.evaluate((el, size) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(
        el,
        'X'.repeat(size),
      );
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, size);
    const previous = attempts;
    await submit.click();
    await expect(dialog.locator(`#client-${id}-error`)).toContainText('no more than');
    assert.equal(attempts, previous);
  }
  mode = 'success';
  await name.fill(' N ');
  await reason.fill(' 12345678 ');
  await submit.click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByText('Client created.', { exact: true })).toBeVisible();
  assert.equal(lastBody.name, ' N ');
  assert.equal(lastBody.reason, ' 12345678 ');
  await page.getByRole('button', { name: 'Create client', exact: true }).click();
  await expect(name).toHaveValue('');
  await expect(reason).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  assert.equal((await (await api.get(origin + '/api/platform/clients')).json()).total, before);
  assert.deepEqual(errors, []);
  console.log(
    'PASS: required/help/error associations; empty, short, whitespace, trimmed minimum, maximum and over-limit boundaries; specific client/server validation; draft retention on 422/503; keyboard focus/Escape; desktop/mobile axe and overflow. Saves intercepted; no clients added.',
  );
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
