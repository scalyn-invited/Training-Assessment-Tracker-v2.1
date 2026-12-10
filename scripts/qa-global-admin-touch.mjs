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
  const { mkdir, writeFile } = await import('node:fs/promises');
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  const output = 'output/playwright/global-admin-touch';
  await mkdir(output, { recursive: true });
  const measurements = [];
  let mutations = 0;
  await page.route('**/api/**', async (route) => {
    if (route.request().method() === 'POST') {
      mutations++;
      return route.abort();
    }
    return route.continue();
  });
  async function measure(scope, label, touch = true) {
    const result = await scope.evaluate((el) => {
      const items = [
        ...el.querySelectorAll('button,a[class*="add"],a[class*="textAction"],a[class*="button"]'),
      ]
        .filter((e) => {
          const s = getComputedStyle(e);
          return (
            e.getClientRects().length &&
            s.visibility !== 'hidden' &&
            s.display !== 'none' &&
            !e.closest('details:not([open])')
          );
        })
        .map((e) => {
          const r = e.getBoundingClientRect();
          return {
            text: e.getAttribute('aria-label') || e.textContent.trim(),
            x: r.x,
            y: r.y,
            width: r.width,
            height: r.height,
          };
        });
      const overlaps = [];
      for (let i = 0; i < items.length; i++)
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i],
            b = items[j];
          if (
            Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 1 &&
            Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 1
          )
            overlaps.push([a.text, b.text]);
        }
      return { items, overlaps, overflow: document.documentElement.scrollWidth > innerWidth };
    });
    assert.equal(result.overflow, false, label + ' page overflow');
    assert.deepEqual(result.overlaps, [], label + ' overlapping actions');
    if (touch)
      assert.deepEqual(
        result.items.filter((i) => i.height < 43.9),
        [],
        label + ' targets below 44px',
      );
    measurements.push({ label, ...result });
  }
  async function focusRing(control) {
    await page.keyboard.press('Tab');
    await control.focus();
    assert.equal(
      await control.evaluate(
        (el) =>
          el.matches(':focus-visible') &&
          getComputedStyle(el).outlineStyle !== 'none' &&
          parseFloat(getComputedStyle(el).outlineWidth) >= 2,
      ),
      true,
    );
  }
  const main = page.getByRole('main');
  for (const width of [320, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(origin + '/platform/people');
    const manage = page.getByRole('button', { name: /Manage access for/ }).first();
    await manage.waitFor();
    await measure(main, `people-${width}`);
    await focusRing(manage);
    await page.screenshot({ path: `${output}/people-${width}.png`, fullPage: true });
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page.getByRole('button', { name: 'Previous', exact: true })).toBeEnabled();
    await measure(main, `people-pagination-${width}`);
    await page.getByRole('button', { name: 'Previous', exact: true }).click();
    await manage.click();
    const dialog = page.getByRole('dialog', { name: 'Manage access', exact: true });
    await expect(dialog).toBeVisible();
    await measure(dialog, `access-dialog-${width}`);
    const close = dialog.getByRole('button', { name: 'Close', exact: true });
    await focusRing(close);
    await page.screenshot({ path: `${output}/access-dialog-${width}.png`, fullPage: true });
    assert.deepEqual(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations,
      [],
    );
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await page.goto(origin + '/platform/clients');
    await page.getByRole('button', { name: 'Manage Demo Client 1', exact: true }).waitFor();
    await measure(main, `clients-${width}`);
    await page.getByRole('button', { name: 'Create client', exact: true }).click();
    const create = page.getByRole('dialog', { name: 'Create client', exact: true });
    await measure(create, `create-dialog-${width}`);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Manage Demo Client 1', exact: true }).click();
    await measure(page.getByRole('dialog'), `client-manage-dialog-${width}`);
    await page.keyboard.press('Escape');
    await page.goto(origin + '/platform/audit');
    await page.getByRole('heading', { name: 'Audit log', exact: true }).waitFor();
    await measure(main, `audit-${width}`);
    await page.goto(origin + '/platform/settings');
    await page.getByRole('button', { name: 'Save appearance', exact: true }).waitFor();
    await measure(main, `settings-${width}`);
    await page.goto(origin + '/platform');
    await page.getByRole('link', { name: 'Review access', exact: true }).waitFor();
    await measure(main, `overview-${width}`);
    console.log(`PASS: ${width}px Global Admin action measurements and dialogs`);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(origin + '/platform/people');
  const manage = page.getByRole('button', { name: /Manage access for/ }).first();
  await manage.waitFor();
  assert.equal((await manage.boundingBox()).height, 32);
  assert.equal(
    (await page.getByRole('link', { name: 'Add account', exact: true }).boundingBox()).height,
    36,
  );
  await measure(main, 'desktop-density', false);
  const touchContext = await browser.newContext({
    storageState: await context.storageState(),
    hasTouch: true,
    viewport: { width: 1440, height: 1000 },
  });
  const touchPage = await touchContext.newPage();
  await touchPage.goto(origin + '/platform/people');
  const touchManage = touchPage.getByRole('button', { name: /Manage access for/ }).first();
  await touchManage.waitFor();
  assert.ok((await touchManage.boundingBox()).height >= 44);
  assert.ok(
    (await touchPage.getByRole('link', { name: 'Add account', exact: true }).boundingBox())
      .height >= 44,
  );
  assert.equal(mutations, 0);
  assert.deepEqual(errors, []);
  await writeFile(`${output}/measurements.json`, JSON.stringify(measurements, null, 2));
  console.log(
    'PASS: 320/390/768/1024px actions >=44px; account cards, pagination, access/client dialogs, Clients, Audit, Settings and Overview; no overlaps/overflow; keyboard focus and axe; 1440px mouse density unchanged, coarse pointer targets retained; zero mutations.',
  );
  await touchContext.close();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
