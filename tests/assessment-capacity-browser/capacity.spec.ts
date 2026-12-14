import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';

test('legacy plain-text draft and a full 30-question outline survive editing', async ({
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
    await action('Add question').tap();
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
  const questions = Array.from({ length: 30 }, (_, i) => ({
    id: 'question_' + i,
    prompt: 'Practice ' + i + ' ' + 'long content '.repeat(20),
  }));
  const sections = Array.from({ length: 3 }, (_, i) => ({
    id: randomUUID(),
    title: 'Section ' + i,
    instructions: 'Read carefully.',
    question_ids: questions.slice(i * 10, i * 10 + 10).map((q) => q.id),
  }));
  const large = await seed({ questions, sections });
  await page.goto('/assessments/definitions/' + large.id);
  await page.locator('[data-section=questions]').click();
  await expect(page.locator('.outline-question')).toHaveCount(30);
  const started = performance.now();
  await page.locator('.outline-question').last().click();
  await expect(page.getByTestId('prompt-editor')).toHaveText(questions[29].prompt.trim());
  const selected = performance.now();
  await page.getByTestId('prompt-editor').fill('');
  await page.locator('[data-section=review]').click();
  await page.getByRole('button', { name: 'Fix: Question 30: add a prompt.' }).click();
  await expect(page.getByTestId('prompt-editor')).toBeFocused();
  console.log('30-question Chrome fixture, elapsed milliseconds', {
    selectAndVerify: Math.round(selected - started),
    clearValidateAndFocus: Math.round(performance.now() - selected),
  });
  await page.getByTestId('prompt-editor').fill('Edited final practice');
  await page.getByRole('button', { name: 'Question 30 actions', exact: true }).click();
  await page.getByRole('button', { name: 'Move up', exact: true }).click();
  await page.locator('#save-definition').click();
  await expect(page.locator('#save-status')).toHaveText('Draft saved. Not published.');
  const saved = await read(large.id);
  expect(saved.questions[28]).toMatchObject({ id: 'question_29', prompt: 'Edited final practice' });
  expect(saved.sections[2].question_ids.slice(-2)).toEqual(['question_29', 'question_28']);
  await page.locator('[data-section=review]').click();
  await expect(page.locator('#readiness-status')).toHaveText('Ready for server checks');
  await page.locator('[data-section=questions]').click();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  for (let i = 0; i < 2; i++) {
    await button('Section 1 actions').click();
    await button('Delete section').click();
    page.once('dialog', (dialog) => dialog.accept());
    await button('Remove section and questions').click();
  }
  await expect(page.locator('.outline-question')).toHaveCount(10);
  await button('Undo section removal').click();
  await button('Undo section removal').click();
  await expect(page.locator('.outline-question')).toHaveCount(30);
  await page.locator('#save-definition').click();
  await expect(page.locator('#save-status')).toHaveText('Draft saved. Not published.');
  const restored = await read(large.id);
  expect(restored.sections).toEqual(saved.sections);
  expect(restored.questions).toEqual(saved.questions);
});
