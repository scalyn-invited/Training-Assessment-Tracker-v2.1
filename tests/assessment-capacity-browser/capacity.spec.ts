import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';

test('legacy plain-text draft and a full 150-question outline survive editing', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(180000);
  async function post(path: string, data: Record<string, unknown>) {
    const { csrf } = await (await page.request.get('/api/auth/context')).json();
    const response = await page.request.post('/api' + path, {
      headers: { Origin: baseURL! },
      data: { ...data, csrf },
    });
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  }
  page.on('pageerror', (e) => console.log('Page error', e.message));
  const shot = async (name: string) =>
    page.screenshot({ path: 'output/playwright/workspace/' + name + '.png' });
  const password = 'Isolated capacity fixture';
  await post('/auth/setup', {
    name: 'Fixture operator',
    email: 'capacity@example.invalid',
    password: 'Isolated capacity operator',
    demoPassword: password,
  });
  await post('/auth/login', { email: 'demo.1.2@example.invalid', password });
  const [{ id: clientId }] = await (await page.request.get('/api/clients')).json();
  await post('/clients/select', { clientId });
  const read = async (id: string) =>
    (
      await page.request.get('/api/assessments/definitions?clientId=' + clientId + '&id=' + id)
    ).json();
  const seed = (content: Record<string, unknown>) =>
    post('/assessments/builder', {
      action: 'save',
      clientId,
      id: null,
      expected_version: 0,
      save_token: randomUUID(),
      title: 'Legacy assessment',
      threshold: 70,
      criteria: [
        {
          id: 'criterion',
          category: 'Practice',
          label: 'Explain',
          guidance: 'Give reasons',
          weight: 1,
        },
      ],
      ...content,
    });
  const legacy = await seed({
    questions: [{ id: 'old_reference', prompt: 'Explain your practice.' }],
  });
  const before = await read(legacy.id);
  await page.goto('/assessments/definitions/' + legacy.id);
  await page.locator('#assessment-title').fill('Renamed legacy assessment');
  await page.locator('#save-definition').click();
  await expect(page.locator('#save-status')).toHaveText('Draft saved. Not published.');
  await page.reload();
  await page.locator('[data-section=questions]').click();
  await page.locator('.workspace-summary').click();
  await expect(page.getByTestId('prompt-editor')).toHaveText('Explain your practice.');
  const after = await read(legacy.id);
  for (const key of ['questions', 'sections', 'rubric', 'answer_key'])
    expect(after[key]).toEqual(before[key]);
  const touch = await page
    .context()
    .browser()!
    .newContext({
      baseURL,
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      storageState: await page.context().storageState(),
    });
  try {
    const phone = await touch.newPage();
    const action = (name: string) => phone.getByRole('button', { name, exact: true });
    await phone.goto('/assessments/definitions/' + legacy.id);
    await phone.locator('[data-section=questions]').tap();
    await phone.locator('#outline-toggle').tap();
    await action('Question 1 actions').tap();
    await expect(action('Duplicate question')).toBeVisible();
    await phone.keyboard.press('Escape');
    await action('Add question').tap();
    await expect(phone.getByLabel('Question type', { exact: true })).toHaveValue('multiple_choice');
    await phone.getByLabel('Question type', { exact: true }).selectOption('open_response');
    await phone.getByTestId('prompt-editor').fill('Explain the follow-up.');
    await phone.locator('#save-definition').tap();
    await expect(phone.locator('#save-status')).toHaveText('Draft saved. Not published.');
    await phone.reload();
    await phone.locator('[data-section=review]').tap();
    await expect(phone.locator('#readiness-status')).toHaveText('Ready for server checks');
    await action('Preview assessment').tap();
    await action('Start preview').tap();
    const dialog = phone.getByRole('dialog');
    await expect(dialog.getByText('Explain your practice.', { exact: true })).toBeVisible();
    await action('Next').tap();
    await expect(dialog.getByText('Explain the follow-up.', { exact: true })).toBeVisible();
    await action('Exit preview').tap();
  } finally {
    await touch.close();
  }
  const small = await seed({
    questions: [
      { id: 'first', prompt: 'What should you do before operating electrical equipment?' },
      { id: 'next', prompt: 'Explain how you would report a workplace incident.' },
      { id: 'other', prompt: 'Identify the correct protective equipment for this task.' },
    ],
    sections: [
      {
        id: randomUUID(),
        instructions: 'Read carefully.',
        title: 'Workplace Safety',
        question_ids: ['first', 'next'],
      },
      {
        id: randomUUID(),
        instructions: 'Read carefully.',
        title: 'Customer Service',
        question_ids: ['other'],
      },
    ],
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/assessments/definitions/' + small.id);
  await page.locator('[data-section=questions]').click();
  const summaries = page.locator('.workspace-summary');
  const expandAll = page.getByRole('button', { name: 'Expand all questions' });
  const collapseAll = page.getByRole('button', { name: 'Collapse all questions' });
  const navigate = page.locator('#question-list [aria-pressed]');
  await shot('overview');
  await summaries.first().click();
  await page.getByTestId('prompt-editor').fill('Unsaved first response');
  await summaries.nth(2).click();
  await page.getByTestId('prompt-editor').last().fill('Unsaved other response');
  await navigate.nth(1).click();
  await expandAll.click();
  await expect(page.getByTestId('prompt-editor')).toHaveCount(2);
  await page
    .locator('#workspace-groups')
    .screenshot({ path: 'output/playwright/workspace/multiple.png' });
  await collapseAll.click();
  await navigate.first().click();
  await expect(page.getByTestId('prompt-editor')).toHaveText('Unsaved other response');
  await summaries.first().click();
  await expect(page.getByTestId('prompt-editor').first()).toHaveText('Unsaved first response');
  await collapseAll.click();
  await page.locator('#workspace-toolbar [data-add-question]').click();
  await page.locator('.outline-menu:popover-open button').last().click();
  await page.getByRole('button', { name: 'Create manually' }).click();
  await expect(page.getByLabel('Question type', { exact: true })).toBeFocused();
  await page.getByTestId('prompt-editor').fill('Give an example of clear communication.');
  await page.locator('#save-definition').click();
  await expect(page.locator('#save-status')).toHaveText('Draft saved. Not published.');
  expect((await read(small.id)).sections[1].question_ids).toHaveLength(2);
  await page.locator('#add-assessment-section').click();
  await page.locator('#section-title').fill('Final review');
  await page.locator('.workspace-group').scrollIntoViewIfNeeded();
  await shot('empty');
  await page.locator('#save-definition').click();
  await expect(page.locator('#save-status')).toHaveText('Draft saved. Not published.');
  const questions = Array.from({ length: 150 }, (_, i) => ({
    id: 'question_' + i,
    prompt: 'Practice ' + i + ' ' + 'long content '.repeat(20),
  }));
  const sections = Array.from({ length: 3 }, (_, i) => ({
    id: randomUUID(),
    title: [
      'Workplace safety and incident reporting for new team members',
      'Customer service',
      'Final review',
    ][i],
    instructions: 'Read carefully.',
    question_ids: questions.slice(i * 50, i * 50 + 50).map((q) => q.id),
  }));
  const large = await seed({ questions, sections });
  await page.goto('/assessments/definitions/' + large.id);
  await page.locator('[data-section=questions]').click();
  await expect(page.locator('.workspace-summary')).toHaveCount(150);
  const act = (name: string) => page.getByRole('button', { name, exact: true });
  const nav = page.locator('#question-list');
  const groups = page.locator('#workspace-groups');
  const tool = page.locator('#workspace-toolbar');
  const menu = page.locator('.outline-menu:popover-open');
  await expect(tool.locator('[data-add-question]')).toBeDisabled();
  await expect(page.locator('#question-count')).toContainText('150 of 150');
  await expect(page.getByTestId('prompt-editor')).toHaveCount(0);
  await expect(nav.locator('.workspace-summary')).toHaveCount(0);
  await expect(page.locator('.workspace-all')).toHaveAttribute('aria-pressed', 'true');
  for (const width of [1920, 1440, 1280, 1024, 390, 320]) {
    await page.setViewportSize({ width, height: 950 });
    await tool.evaluate((node) => node.scrollIntoView({ block: 'center' }));
    await shot('all-' + width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await act('Question 1 actions').click();
    const box = (await menu.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(950);
    if (width === 1440) await shot('question-menu');
    await page.keyboard.press('ArrowDown');
    await expect(act('Move to section')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(act('Question 1 actions')).toBeFocused();
  }
  await page.setViewportSize({ width: 1440, height: 950 });
  await nav.locator('[id^=actions-section]').first().click();
  await shot('section-menu');
  await page.locator('#workspace-title').click();
  await expect(menu).toHaveCount(0);
  await groups.locator('[id^=expand-]').first().click();
  await expect(page.locator('.workspace-summary')).toHaveCount(100);
  await shot('collapsed-section');
  await nav.locator('[aria-pressed]').nth(1).click();
  await expect(page.locator('.workspace-summary')).toHaveCount(50);
  await shot('section');
  await act('Expand all questions').hover();
  await shot('tooltip');
  await act('Expand all questions').click();
  await expect(page.getByTestId('prompt-editor')).toHaveCount(50);
  await expect(act('Expand all questions')).toBeDisabled();
  await page.locator('.question-body').first().scrollIntoViewIfNeeded();
  await shot('expanded');
  await page.locator('.workspace-all').click();
  await act('Expand all questions').click();
  await expect(page.getByTestId('prompt-editor')).toHaveCount(150);
  await act('Collapse all questions').click();
  await expect(page.getByTestId('prompt-editor')).toHaveCount(0);
  await expect(act('Collapse all questions')).toBeDisabled();
  await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
  await shot('light');
  const violations = (
    await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  ).violations;
  expect.soft(violations.map((v) => [v.id, v.nodes[0].failureSummary])).toEqual([]);
  await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
  await shot('dark');
  const started = performance.now();
  await page.locator('.workspace-summary').last().click();
  await expect(page.getByTestId('prompt-editor')).toHaveText(questions[149].prompt.trim());
  const selected = performance.now();
  await page.getByTestId('prompt-editor').fill('');
  await page.locator('[data-section=review]').click();
  await page.getByRole('button', { name: 'Fix: Question 150: add a prompt.' }).click();
  await expect(page.getByTestId('prompt-editor')).toBeFocused();
  console.log('150-question Chrome fixture, elapsed milliseconds', {
    selectAndVerify: Math.round(selected - started),
    clearValidateAndFocus: Math.round(performance.now() - selected),
  });
  await shot('validation');
  await page.getByTestId('prompt-editor').fill('Edited final practice');
  await page.getByRole('button', { name: 'Question 150 actions', exact: true }).click();
  await page.getByRole('button', { name: 'Move up', exact: true }).click();
  await page.locator('#save-definition').click();
  await expect(page.locator('#save-status')).toHaveText('Draft saved. Not published.');
  const saved = await read(large.id);
  expect(saved.questions[148]).toMatchObject({ id: 'question_149', prompt: 'Edited final practice' });
  expect(saved.sections[2].question_ids.slice(-2)).toEqual(['question_149', 'question_148']);
  await page.locator('[data-section=review]').click();
  await expect(page.locator('#readiness-status')).toHaveText('Ready for server checks');
  await page.locator('[data-section=questions]').click();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  for (let i = 0; i < 2; i++) {
    await page.locator('#question-list').getByRole('button', { name: 'Section 1 actions' }).click();
    await button('Delete section').click();
    page.once('dialog', (dialog) => dialog.accept());
    await button('Remove section and questions').click();
  }
  await expect(page.locator('.workspace-summary')).toHaveCount(50);
  await button('Undo section removal').click();
  await button('Undo section removal').click();
  await page.locator('.workspace-all').click();
  await expect(page.locator('.workspace-summary')).toHaveCount(150);
  await page.locator('#save-definition').click();
  await expect(page.locator('#save-status')).toHaveText('Draft saved. Not published.');
  const restored = await read(large.id);
  expect(restored.sections).toEqual(saved.sections);
  expect(restored.questions).toEqual(saved.questions);
  for (const size of [10, 50, 100]) {
    const rows = Array.from({ length: size }, (_, i) => ({ ...questions[0], id: 'item_' + i }));
    await page.route('**/api/assessments/definitions?*', (route) =>
      route.fulfill({
        json: {
          ...restored,
          questions: rows,
          sections: [{ ...sections[0], question_ids: rows.map((q) => q.id) }],
        },
      }),
    );
    await page.reload();
    await page.locator('[data-section=questions]').click();
    await expect(page.locator('.workspace-summary')).toHaveCount(size);
    const start = performance.now();
    await act('Expand all questions').click();
    await expect(page.getByTestId('prompt-editor')).toHaveCount(size);
    const opened = performance.now();
    await act('Collapse all questions').click();
    await expect(page.getByTestId('prompt-editor')).toHaveCount(0);
    console.log(
      'UI-only fixture',
      size,
      Math.round(opened - start),
      Math.round(performance.now() - opened),
    );
    await page.unroute('**/api/assessments/definitions?*');
  }
});
