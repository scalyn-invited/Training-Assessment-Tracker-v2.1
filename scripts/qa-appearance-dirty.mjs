// Dedicated disposable QA only: run overview-browser-start.ts on ports 3124/3125/55444.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import AxeBuilder from '@axe-core/playwright';
import { mkdir } from 'node:fs/promises';
const origin = 'http://127.0.0.1:3124';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const initial = await (await context.request.get(origin + '/api/auth/context')).json();
  if (!initial.installed) {
    const setup = await context.request.post(origin + '/api/auth/setup', {
      headers: { Origin: origin },
      data: {
        csrf: initial.csrf,
        name: 'Appearance QA',
        email: 'appearance@example.invalid',
        password: 'Isolated appearance administrator password',
        demoPassword: 'Isolated fictional member password',
      },
    });
    assert.equal(setup.ok(), true, await setup.text());
  }
  await page.goto(origin + '/login');
  await page.getByLabel('Email', { exact: true }).fill('appearance@example.invalid');
  await page
    .getByLabel('Password', { exact: true })
    .fill('Isolated appearance administrator password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL('**/platform');
  await page.goto(origin + '/platform/settings');
  const form = page.getByRole('form', { name: 'Platform appearance' });
  const name = form.getByLabel('Platform display name', { exact: true });
  const app = form.getByLabel('Application name', { exact: true });
  const reason = form.getByLabel('Reason for change', { exact: true });
  const colour = form.getByLabel('Brand colour hex value');
  const theme = form.getByLabel('Default theme');
  const file = form.locator('input[type=file]');
  const save = form.getByRole('button', { name: 'Save appearance', exact: true });
  const status = page.getByRole('link', { name: 'System status', exact: true });
  const appearance = page.getByRole('link', { name: 'Appearance', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Discard unsaved changes?' });
  const keep = dialog.getByRole('button', { name: 'Keep editing', exact: true });
  const discard = dialog.getByRole('button', { name: 'Discard changes', exact: true });
  async function dirty(value, pending = false) {
    await page.waitForFunction(
      ({ value, pending }) => {
        const state = { dirty: false, pending: false };
        window.dispatchEvent(new CustomEvent('tat:query-work', { detail: state }));
        return state.dirty === value && Boolean(state.pending) === pending;
      },
      { value, pending },
    );
  }
  async function atAppearance() {
    await name.waitFor();
    await dirty(false);
  }
  await atAppearance();
  const baseline = {
    name: await name.inputValue(),
    app: await app.inputValue(),
    colour: await colour.inputValue(),
    theme: await theme.inputValue(),
  };
  await status.click();
  await page.waitForURL('**/platform/settings/status');
  await appearance.click();
  await atAppearance();
  await name.fill('Unsaved appearance draft');
  await dirty(true);
  await status.focus();
  await page.keyboard.press('Enter');
  await dialog.waitFor();
  assert.equal(await keep.evaluate((el) => el === document.activeElement), true);
  await page.keyboard.press('Shift+Tab');
  assert.equal(await discard.evaluate((el) => el === document.activeElement), true);
  await page.keyboard.press('Tab');
  assert.equal(await keep.evaluate((el) => el === document.activeElement), true);
  assert.deepEqual(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
      .violations,
    [],
  );
  await mkdir('output/playwright/appearance-dirty', { recursive: true });
  await page.screenshot({ path: 'output/playwright/appearance-dirty/dialog-desktop.png' });
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(await name.inputValue(), 'Unsaved appearance draft');
  assert.equal(await status.evaluate((el) => el === document.activeElement), true);
  await status.click();
  await keep.click();
  await dirty(true);
  assert.equal(new URL(page.url()).pathname, '/platform/settings');
  await name.fill(baseline.name);
  await dirty(false);
  await app.fill('Changed application');
  await dirty(true);
  await app.fill(baseline.app);
  await dirty(false);
  await colour.fill('#123456');
  await dirty(true);
  await colour.fill(baseline.colour);
  await dirty(false);
  await theme.selectOption(baseline.theme === 'dark' ? 'light' : 'dark');
  await dirty(true);
  await theme.selectOption(baseline.theme);
  await dirty(false);
  await reason.fill('Unsaved audit reason');
  await dirty(true);
  await reason.fill('');
  await dirty(false);
  const png = await sharp({ create: { width: 4, height: 4, channels: 4, background: '#224466' } })
    .png()
    .toBuffer();
  await file.setInputFiles({ name: 'synthetic-logo.png', mimeType: 'image/png', buffer: png });
  await dirty(true);
  await status.click();
  await keep.click();
  assert.equal(await file.evaluate((el) => el.files[0].name), 'synthetic-logo.png');
  await file.setInputFiles([]);
  await dirty(false);
  await status.click();
  await page.waitForURL('**/platform/settings/status');
  await appearance.click();
  await atAppearance();
  await name.fill('Discard navigation draft');
  await dirty(true);
  await page.evaluate(() => history.back());
  await dialog.waitFor();
  await keep.click();
  await dirty(true);
  await page.evaluate(() => history.back());
  await dialog.waitFor();
  await discard.click();
  await page.waitForURL('**/platform/settings/status');
  await appearance.click();
  await atAppearance();
  assert.equal(await name.inputValue(), baseline.name);
  const people = page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'People & access' });
  await name.fill('Sidebar draft');
  await people.click();
  await keep.click();
  await dirty(true);
  await people.click();
  await discard.click();
  await page.waitForURL('**/platform/people');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Settings', exact: true })
    .click();
  await atAppearance();
  console.log(
    'PASS: pristine/restored values, name/app/theme/colour/reason/file tracking, tabs/sidebar/history cancellation and discard, keyboard focus trap/Escape/return, dialog axe.',
  );

  await name.fill('Retained failed save');
  await reason.fill('Isolated failed save verification');
  await file.setInputFiles({ name: 'synthetic-logo.png', mimeType: 'image/png', buffer: png });
  let releaseSave;
  const saveGate = new Promise((resolve) => {
    releaseSave = resolve;
  });
  await page.route('**/api/branding', async (route) => {
    if (route.request().method() === 'POST') {
      await saveGate;
      await route.fulfill({ status: 503, json: { message: 'Synthetic save unavailable' } });
    } else await route.continue();
  });
  await save.click();
  await dirty(true, true);
  const pendingWarning = page.waitForEvent('dialog');
  const pendingClick = status.click();
  const warning = await pendingWarning;
  assert.equal(warning.type(), 'alert');
  assert.match(warning.message(), /operation is pending/);
  await warning.dismiss();
  await pendingClick;
  assert.equal(new URL(page.url()).pathname, '/platform/settings');
  releaseSave();
  await page.getByText('Synthetic save unavailable', { exact: true }).waitFor();
  await dirty(true);
  assert.equal(await name.inputValue(), 'Retained failed save');
  assert.equal(await reason.inputValue(), 'Isolated failed save verification');
  assert.equal(await file.evaluate((el) => el.files.length), 1);
  await page.getByRole('button', { name: 'Reload appearance', exact: true }).click();
  await keep.click();
  await dirty(true);
  await page.unroute('**/api/branding');
  await save.click();
  await page.getByText('Platform appearance saved.', { exact: true }).waitFor();
  await dirty(false);
  assert.equal(await name.inputValue(), 'Retained failed save');
  assert.equal(await reason.inputValue(), '');
  assert.equal(await file.evaluate((el) => el.files.length), 0);
  await form.getByRole('img', { name: 'Current platform logo' }).waitFor();
  await form.getByLabel('Remove custom logo').check();
  await dirty(true);
  await form.getByLabel('Remove custom logo').uncheck();
  await dirty(false);
  await status.click();
  await page.waitForURL('**/platform/settings/status');
  await appearance.click();
  await atAppearance();
  await name.fill('Explicit discard');
  await colour.fill('#abcdef');
  await reason.fill('Discard this reason');
  await file.setInputFiles({ name: 'synthetic-logo.png', mimeType: 'image/png', buffer: png });
  await form.getByLabel('Remove custom logo').check();
  await form.getByRole('button', { name: 'Discard changes', exact: true }).click();
  await dirty(false);
  assert.equal(await name.inputValue(), 'Retained failed save');
  assert.equal(await colour.inputValue(), baseline.colour);
  assert.equal(await file.evaluate((el) => el.files.length), 0);
  assert.equal(await form.getByLabel('Remove custom logo').isChecked(), false);
  // Successful mutation followed by a failed baseline read must not look like a failed save.
  await name.fill('Saved despite refresh outage');
  await reason.fill('Isolated baseline-read outage');
  let saved = false;
  await page.route('**/api/branding', async (route) => {
    if (route.request().method() === 'POST') {
      const response = await route.fetch();
      saved = response.ok();
      await route.fulfill({ response });
    } else if (saved)
      await route.fulfill({ status: 503, json: { message: 'Synthetic read unavailable' } });
    else await route.continue();
  });
  await save.click();
  await page
    .getByText(/Appearance was saved, but the updated settings could not be loaded/)
    .waitFor();
  await dirty(false);
  assert.equal(await name.inputValue(), 'Saved despite refresh outage');
  assert.equal(await name.isDisabled(), true);
  await page.unroute('**/api/branding');
  await page.getByRole('button', { name: 'Reload appearance', exact: true }).click();
  await atAppearance();
  assert.equal(await name.inputValue(), 'Saved despite refresh outage');
  assert.equal(await name.isEnabled(), true);
  console.log(
    'PASS: failed save retains fields/file/reason and dirty state; reload guarded; successful real save clears dirty/file/reason; logo-removal revert; explicit discard; successful-save/read-outage recovery.',
  );

  await name.fill('Native warning draft');
  await dirty(true);
  await page.getByRole('button', { name: 'Sign out', exact: true }).first().click();
  await dialog.waitFor();
  await keep.click();
  await dirty(true);
  assert.equal(
    (await (await context.request.get(origin + '/api/auth/context')).json()).user.email,
    'appearance@example.invalid',
  );
  let nativeWarnings = 0;
  const denyUnload = async (warning) => {
    assert.equal(warning.type(), 'beforeunload');
    nativeWarnings++;
    await warning.dismiss();
  };
  page.on('dialog', denyUnload);
  await page.reload({ timeout: 5000 }).catch(() => {});
  assert.equal(nativeWarnings, 1);
  assert.equal(await name.inputValue(), 'Native warning draft');
  await dirty(true);
  await page.close({ runBeforeUnload: true });
  await page.waitForFunction(
    () => document.querySelector('input[name=displayName]')?.value === 'Native warning draft',
  );
  assert.equal(nativeWarnings, 2);
  assert.equal(page.isClosed(), false);
  page.off('dialog', denyUnload);
  await page.setViewportSize({ width: 390, height: 844 });
  await status.click();
  await dialog.waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
      .violations,
    [],
  );
  await page.screenshot({ path: 'output/playwright/appearance-dirty/dialog-mobile.png' });
  await keep.click();
  await form.getByRole('button', { name: 'Discard changes', exact: true }).click();
  await dirty(false);
  await page.reload();
  await atAppearance();
  assert.deepEqual(errors, []);
  console.log(
    'PASS: native refresh and close warning cancellation retains draft, clean refresh has no warning, mobile dialog axe/overflow.',
  );
  await context.close();
} finally {
  await browser.close();
}
