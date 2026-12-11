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
  const { mkdir, writeFile } = await import('node:fs/promises');
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  const baseline = process.env.QA_BASELINE === '1';
  const output = 'output/playwright/people-metadata';
  await mkdir(output, { recursive: true });
  const clients = [
    { id: 'c1', name: 'Northwestern Regional Training and Professional Development Organisation' },
    { id: 'c2', name: 'InternationalCommunityLearningAndAssessmentPartnership'.repeat(2) },
    { id: 'c3', name: 'South Coast Learning Centre' },
  ];
  const account = (
    id,
    name,
    email,
    memberships,
    roles,
    global_admin_id = null,
    account_active = true,
  ) => ({
    id,
    name,
    email,
    memberships,
    roles,
    global_admin_id,
    account_active,
    permission_version: 1,
    defaultClientId: memberships.length === 1 ? memberships[0].id : '',
  });
  const accounts = [
    account(
      'a1',
      'Alexandria Catherine Montgomery-Santos Professional Learning Coordinator',
      'alexandria.catherine.montgomery.santos.professional.learning@international-training-and-assessment.example.invalid',
      [clients[0]],
      [
        { clientId: 'c1', role: 'admin' },
        { clientId: 'c1', role: 'coordinator' },
      ],
      'g1',
    ),
    account(
      'a2',
      'AlexandriaMontgomerySantos'.repeat(4),
      'a'.repeat(64) + '@' + 'regionaltraining'.repeat(3) + '.example.invalid',
      clients,
      [
        { clientId: 'c1', role: 'admin' },
        { clientId: 'c1', role: 'coordinator' },
        { clientId: 'c2', role: 'coordinator' },
      ],
    ),
    account(
      'a3',
      'Inactive platform administrator',
      'inactive.admin@example.invalid',
      [],
      [],
      'g2',
      false,
    ),
    account('a4', 'Jordan Lee', 'jordan@example.invalid', [clients[2]], []),
  ];
  let mutations = 0;
  await page.route('**/api/**', async (route) => {
    if (route.request().method() === 'POST') {
      mutations++;
      return route.abort();
    }
    return route.continue();
  });
  await page.route('**/api/platform/client-accounts*', async (route) => {
    const params = new URL(route.request().url()).searchParams;
    const rows =
      params.get('view') === 'admins' ? accounts.filter((a) => a.global_admin_id) : accounts;
    return route.fulfill({
      json: {
        accounts: rows,
        clients,
        total: rows.length,
        page: 1,
        accountTotal: accounts.length,
        adminTotal: 2,
        activeAdmins: 1,
        allowJoin: false,
      },
    });
  });
  const results = [];
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(origin + '/platform/people');
    const rows = page.locator('tbody tr');
    await expect(rows).toHaveCount(4);
    const data = await rows.evaluateAll((rows) =>
      rows.map((row) => {
        const bounds = row.getBoundingClientRect();
        const samples = [
          ...row.querySelectorAll(
            'td,strong,small,[class*="badge"],[class*="Badge"],[class*="mobileLabel"],button',
          ),
        ].map((e) => ({
          text: e.textContent.trim(),
          font: parseFloat(getComputedStyle(e).fontSize),
        }));
        const clipping = [];
        for (const badge of row.querySelectorAll('[class*="badge"],[class*="Badge"]')) {
          if (
            badge.scrollWidth > badge.clientWidth + 1 ||
            badge.scrollHeight > badge.clientHeight + 1
          )
            clipping.push(badge.textContent);
        }
        const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const node = walker.currentNode;
          if (!node.textContent.trim()) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const r of range.getClientRects())
            if (r.left < bounds.left - 1 || r.right > bounds.right + 1)
              clipping.push(node.textContent);
        }
        return { height: bounds.height, samples, clipping };
      }),
    );
    results.push({ width, data });
    console.log(
      JSON.stringify({
        width,
        heights: data.map((r) => r.height),
        fonts: [...new Set(data.flatMap((r) => r.samples.map((s) => s.font)))],
      }),
    );
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
    for (const row of data) {
      assert.deepEqual(row.clipping, []);
      if (!baseline)
        assert.deepEqual(
          row.samples.filter((s) => s.font < 14),
          [],
        );
    }
    await expect(rows.nth(0).locator('[data-label="Platform role"]')).toContainText('Global Admin');
    await expect(rows.nth(0).locator('td').first()).toContainText('Client Admin');
    await expect(rows.nth(1).locator('[data-label="Platform role"]')).toContainText(
      'Standard account',
    );
    await expect(rows.nth(1).locator('[data-label="Client memberships"]')).toContainText(
      'Client Admin, Coordinator',
    );
    await expect(rows.nth(1).locator('[data-label="Client memberships"]')).toContainText('Member');
    await expect(rows.nth(2).locator('[data-label="Platform role"]')).toContainText(
      'Inactive Global Admin',
    );
    await expect(rows.nth(3).locator('td').first()).toContainText('Member');
    for (let i = 0; i < 4; i++) {
      await rows
        .nth(i)
        .evaluate((row) =>
          window.scrollTo(0, window.scrollY + row.getBoundingClientRect().top - 100),
        );
      await rows.nth(i).screenshot({
        path: `${output}/${baseline ? 'before' : 'after'}-${width}-card-${i + 1}.png`,
      });
    }
    if (!baseline) {
      assert.deepEqual(
        (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
          .violations,
        [],
      );
      const manage = rows.first().getByRole('button');
      await manage.focus();
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('dialog', { name: 'Manage access', exact: true });
      await expect(dialog).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog).not.toBeVisible();
      await page.getByRole('button', { name: 'Global admins', exact: false }).click();
      await expect(rows).toHaveCount(2);
      await expect(rows.last()).toContainText('Inactive Global Admin');
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
      );
    }
  }
  if (!baseline) {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(origin + '/platform/people');
    await expect(page.locator('tbody tr')).toHaveCount(4);
    assert.equal(
      await page
        .locator('tbody small')
        .first()
        .evaluate((e) => getComputedStyle(e).fontSize),
      '12px',
    );
  }
  assert.equal(mutations, 0);
  assert.deepEqual(errors, []);
  await writeFile(
    `${output}/${baseline ? 'before' : 'after'}-measurements.json`,
    JSON.stringify(results, null, 2),
  );
  console.log(
    baseline
      ? 'Baseline recorded.'
      : 'PASS: 320/390px metadata >=14px, long names/emails and multiple memberships wrap; platform/client roles remain distinct; no clipping/overflow; axe and Manage access keyboard flow; desktop typography retained; zero mutations.',
  );
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
