import AxeBuilder from '@axe-core/playwright';
import pg from 'pg';
import { test, expect } from '@playwright/test';

test('author previews an unsaved draft without learner mutations', async ({ page, baseURL }) => {
  test.setTimeout(180000);
  async function post(path: string, data: Record<string, unknown>) {
    const { csrf } = await (await page.request.get('/api/auth/context')).json();
    const res = await page.request.post('/api' + path, {
      headers: { Origin: baseURL! },
      data: { ...data, csrf },
    });
    expect(res.ok(), await res.text()).toBe(true);
  }
  const password = 'Isolated preview administrator';
  const email = 'preview@example.invalid';
  await post('/auth/setup', {
    name: 'Preview author',
    email,
    password,
    demoPassword: 'Isolated preview member',
  });
  await page.goto('/assessments/definitions/new');
  await expect(page).toHaveURL(/\/login$/);
  await post('/auth/login', { email, password });
  const clients = await (await page.request.get('/api/clients')).json();
  await post('/clients/select', { clientId: clients[0].id });
  await page.goto('/assessments/definitions/new');
  const enter = page.getByRole('button', { name: 'Preview assessment', exact: true });
  await expect(page.getByRole('alert').filter({ hasText: 'coordinator membership' })).toBeVisible();
  await expect(enter).toHaveCount(0);
  await page.context().clearCookies();
  await post('/auth/login', {
    email: 'demo.1.2@example.invalid',
    password: 'Isolated preview member',
  });
  await post('/clients/select', { clientId: clients[0].id });
  await page.goto('/assessments/definitions/new');
  const mutations: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/api/assessments') && r.method() !== 'GET') mutations.push(r.url());
  });
  async function recordCounts() {
    const db = new pg.Client({
      host: '127.0.0.1',
      port: Number(process.env.OVERVIEW_QA_DB_PORT ?? 55432),
      database: 'postgres',
      user: 'postgres',
      password: 'postgres',
    });
    await db.connect();
    try {
      return (
        await db.query(`select
        (select count(*) from assessment_assignments) assignments,
        (select count(*) from assessment_attempts) attempts,
        (select count(*) from submission_attempts) submissions,
        (select count(*) from evidence_files) evidence,
        (select count(*) from grade_attempts) grades,
        (select count(*) from assessment_reviews) reviews`)
      ).rows[0];
    } finally {
      await db.end();
    }
  }
  const baseline = await recordCounts();
  await enter.click();
  await expect(page.getByText(/This draft is incomplete/)).toBeVisible();
  await page.goBack();
  await expect(enter).toBeFocused();
  await page.locator('#assessment-title').fill('Unsaved preview');
  await page.locator('[data-section=questions]').click();
  await page.locator('.workspace-summary').click();
  await page.getByTestId('prompt-editor').last().fill('Draft question');
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await enter.click();
    await page.getByText('Additional context and supporting evidence').click();
    await page.getByRole('button', { name: 'Attach sample evidence' }).click();
    await page.getByRole('button', { name: 'Start preview' }).click();
    const screen = page.getByRole('dialog', { name: 'Assessment preview' });
    await expect(screen.getByText('Draft question')).toBeVisible();
    await expect(screen.getByRole('timer')).toBeVisible();
    await expect(screen.getByRole('textbox')).toHaveValue('');
    await screen.getByRole('textbox').fill('Temporary answer');
    expect(await screen.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    const audit = await new AxeBuilder({ page })
      .include('dialog[open]')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(audit.violations).toEqual([]);
    await page.screenshot({
      path: 'docs/implementation/screenshots/assessment-builder-phase-5/preview-' + width + '.png',
    });
    await screen.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(screen.getByText('Temporary answer')).toBeVisible();
    await screen.getByRole('button', { name: 'Simulate submission' }).click();
    await expect(screen.getByText('Preview complete')).toBeVisible();
    await screen.getByRole('button', { name: 'Exit preview' }).click();
    await expect(enter).toBeFocused();
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Add section').click();
  await page
    .getByLabel('Learner instructions (optional)', { exact: true })
    .fill('Read the first section.');
  await button('Add section').click();
  await page
    .getByLabel('Section title (required for publication)', { exact: true })
    .fill('Practice');
  await page
    .getByLabel('Learner instructions (optional)', { exact: true })
    .fill('Read the practice notes.');
  await page
    .getByRole('group', { name: '2. Practice', exact: true })
    .getByRole('button', { name: 'Add question', exact: true })
    .click();
  await button('Create manually').click();
  await expect(page.getByLabel('Question type', { exact: true }).last()).toHaveValue(
    'multiple_choice',
  );
  await page.getByTestId('prompt-editor').last().fill('Choose a practice');
  await page.getByLabel('Choice 1', { exact: true }).fill('Practice A');
  await page.getByLabel('Choice 2', { exact: true }).fill('Practice B');
  await page
    .getByRole('group', { name: '2. Practice', exact: true })
    .getByRole('button', { name: 'Add question', exact: true })
    .click();
  await button('Create manually').click();
  await page.getByLabel('Question type', { exact: true }).last().selectOption('self_assessment');
  await page.getByTestId('prompt-editor').last().fill('Rate your practice');
  await page.getByLabel('Assessment area 1', { exact: true }).fill('Preparation');
  await page.getByLabel('Require a rating for every area', { exact: true }).check();
  await button('Section 2 actions').click();
  await button('Preview section').click();
  const scoped = page.getByRole('dialog', { name: /Section preview/ });
  await button('Start preview').click();
  await expect(scoped.getByText('Read the practice notes.')).toBeVisible();
  await button('Begin questions').click();
  await expect(scoped.getByRole('heading', { name: /Question 2/ })).toBeVisible();
  await expect(scoped.getByText('Question 2 of 3', { exact: true })).toBeVisible();
  await expect(scoped.locator('[aria-current="step"]')).toHaveAttribute(
    'aria-label',
    'Question 2: Current',
  );
  await scoped.getByRole('radio').first().check();
  await button('Next').click();
  await button('Next').click();
  await expect(scoped.getByText('Select a rating for this area.')).toBeVisible();
  await scoped.getByRole('radio').first().check();
  await button('Next').click();
  await expect(scoped.getByText('Draft question')).toHaveCount(0);
  await expect(scoped.getByText('Choose a practice')).toBeVisible();
  await expect(scoped.getByText('Rate your practice')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button('Section 2 actions')).toBeFocused();
  await expect(page.getByTestId('prompt-editor').last()).toContainText('Rate your practice');
  await page.getByLabel('Time allowed (seconds)', { exact: true }).last().fill('1');
  await button('Section 2 actions').click();
  await button('Preview section').click();
  await button('Start preview').click();
  await button('Begin questions').click();
  await scoped.getByRole('radio').first().check();
  await button('Next').click();
  await expect(scoped.getByRole('heading', { name: 'Review preview answers' })).toBeVisible();
  await expect(scoped.getByText('Timed out · Unanswered')).toBeVisible();
  await button('Exit preview').click();
  await enter.click();
  page.once('dialog', (dialog) => dialog.accept());
  await page.reload();
  await expect(enter).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Assessment preview' })).toHaveCount(0);
  expect(await recordCounts()).toEqual(baseline);
  expect(mutations).toEqual([]);
});
