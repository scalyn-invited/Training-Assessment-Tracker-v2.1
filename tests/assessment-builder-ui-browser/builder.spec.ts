import { tryShellAction } from '../client-navigation.js';
import { test, expect } from '@playwright/test';
import sharp from 'sharp';
import AxeBuilder from '@axe-core/playwright';

test('shared builder preserves authoring, immutable publication and recovery', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(420000);
  const origin = baseURL!,
    password = 'Isolated curriculum administrator',
    demo = 'Isolated curriculum demonstration';
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  async function post(path: string, data: Record<string, unknown>) {
    const ctx = await (await page.request.get('/api/auth/context')).json();
    const r = await page.request.post('/api' + path, {
      headers: { Origin: origin },
      data: { ...data, csrf: ctx.csrf },
    });
    expect(r.ok(), await r.text()).toBe(true);
    return r.json();
  }
  async function a11y() {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations,
    ).toEqual([]);
  }
  async function screenshot(name: string) {
    await page.evaluate(() => {
      (document.activeElement as HTMLElement)?.blur();
      scrollTo(0, 0);
    });
    await page.screenshot({
      path: `output/playwright/assessment-builder-ui/${name}.png`,
      fullPage: true,
    });
  }
  await post('/auth/setup', {
    name: 'Curriculum reviewer',
    email: 'curriculum-ui@example.invalid',
    password,
    demoPassword: demo,
  });
  await page.goto('/assessments/definitions/new');
  await expect(page).toHaveURL(/\/login$/);
  await post('/auth/login', { email: 'curriculum-ui@example.invalid', password });
  await page.goto('/assessments/definitions/new');
  await expect(page).toHaveURL(/\/clients$/);
  const clients = await (await page.request.get('/api/clients')).json(),
    client = clients.find((c: { name: string }) => c.name === 'Demo Client 1').id,
    other = clients.find((c: { name: string }) => c.name === 'Demo Client 2').id;
  await post('/clients/select', { clientId: client });
  const choices = await (
    await page.request.get('/api/enrolments/choices?clientId=' + client)
  ).json();
  const created = await post('/enrolments', {
    clientId: client,
    memberId: choices.members.find((m: { name: string }) => m.name === 'Demo Member 1.3').id,
    coordinatorId: choices.coordinators.find(
      (m: { name: string }) => m.name === 'Demo Coordinator 1.2',
    ).id,
    groupId: choices.teams[0].id,
    title: 'Progress and evidence verification',
    reason: 'Isolated curriculum UI fixture',
  });
  const id = created.id,
    url = `/enrolments/${id}/plan`;
  await page.goto(url);
  await expect(page.getByRole('button', { name: 'Retry curriculum', exact: true })).toBeVisible();
  const brand = await (await page.request.get('/api/branding?clientId=' + client)).json();
  await post('/branding', {
    clientId: client,
    version: brand.version,
    displayName: 'Curriculum fixture',
    appName: brand.appName,
    accent: '#7255a4',
    mode: 'white-label',
    theme: 'client-dark',
    reason: 'Curriculum theme verification',
  });
  // Reuse real role sessions; repeated switches should not exercise the login rate limiter.
  const sessions = new Map([['curriculum-ui@example.invalid', await page.context().cookies()]]);
  async function login(email: string) {
    await page.context().clearCookies();
    const cookies = sessions.get(email);
    if (cookies) await page.context().addCookies(cookies);
    else
      await post('/auth/login', {
        email,
        password: email === 'curriculum-ui@example.invalid' ? password : demo,
      });
    await post('/clients/select', { clientId: client });
    sessions.set(email, await page.context().cookies());
  }
  await login('demo.1.0@example.invalid');
  const admin = await (
    await page.request.get('/api/clients/administration?clientId=' + client)
  ).json();
  const allocation = admin.allocations.find(
    (a: { coordinator_name: string; member_name: string }) =>
      a.coordinator_name === 'Demo Coordinator 1.2' && a.member_name === 'Demo Member 1.3',
  );
  await post('/clients/sensitive', {
    clientId: client,
    allocationId: allocation.id,
    grant: true,
    reason: 'Isolated curriculum sensitive access',
  });
  await login('demo.1.2@example.invalid');
  const newUrl = '/assessments/definitions/new';
  const builderApi = '**/api/assessments/builder';
  await page.goto(newUrl);
  await expect(page.locator('[data-application-shell]')).toHaveCount(1);
  await expect(
    page.getByRole('heading', { name: 'Build an assessment', exact: true }),
  ).toBeVisible();
  const step = async (name: string) => page.locator('[data-section=' + name + ']').click();
  // A separate draft exercises sectionless persistence and recovery after removing the last section.
  await page.getByLabel('Assessment title', { exact: true }).fill('Sectionless verification');
  await step('questions');
  await page.locator('.workspace-summary').click();
  await page.getByTestId('prompt-editor').fill('x'.repeat(4001));
  await page.locator('#save-definition').click();
  await expect(page.locator('#builder-errors')).toContainText('4,000 characters');
  await step('details');
  await page.locator('#assessment-title').fill('Updated sectionless verification');
  await expect(page.locator('[data-question-status]').first()).toHaveText('Invalid');
  await page.locator('#builder-errors').getByRole('button', { name: /Fix/ }).click();
  await expect(page.getByTestId('prompt-editor')).toBeFocused();
  await page.getByTestId('prompt-editor').fill('Direct question');
  await expect(page.locator('#builder-errors')).toBeHidden();
  const actions = (name: string) => page.getByRole('button', { name, exact: true });
  await actions('Question 1 actions').click();
  await page
    .locator('.outline-menu:visible')
    .getByText('Duplicate question', { exact: true })
    .click();
  await page.locator('.workspace-summary').first().click();
  await page.getByTestId('prompt-editor').fill('Independent copy');
  const handle = actions('Reorder Question 2');
  const targetRow = page.locator('li.workspace-card > .workspace-row').first();
  await actions('Collapse all questions').click();
  await handle.scrollIntoViewIfNeeded();
  const sourceBox = (await handle.boundingBox())!,
    targetBox = (await targetRow.boundingBox())!;
  await page.mouse.move(sourceBox.x + 12, sourceBox.y + 12);
  await page.mouse.down();
  await page.mouse.move(targetBox.x + 18, targetBox.y + 12, { steps: 12 });
  await page.mouse.move(targetBox.x + 20, targetBox.y + 12);
  await expect(targetRow).toHaveAttribute('data-insert', 'before');
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(targetRow).not.toHaveAttribute('data-insert');
  await expect(targetRow.locator('[data-question-title]')).toHaveText('Direct question');
  await page.mouse.move(sourceBox.x + 12, sourceBox.y + 12);
  await page.mouse.down();
  await page.mouse.move(targetBox.x + 18, targetBox.y + 12, { steps: 12 });
  await page.mouse.move(targetBox.x + 20, targetBox.y + 12);
  await expect(targetRow).toHaveAttribute('data-insert', 'before');
  await page.mouse.up();
  await expect(page.locator('[data-question-title]').first()).toHaveText('Independent copy');
  await expect(page.locator('.workspace-summary').first()).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await actions('Question 1 actions').click();
  await actions('Move down').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-question-title]').first()).toHaveText('Direct question');
  await actions('Question 2 actions').click();
  await actions('Delete question').click();
  await page.locator('#save-definition').click();
  await expect(page).toHaveURL(/definitions\/[0-9a-f-]{36}$/);
  await page.reload();
  await step('questions');
  await page.locator('.workspace-summary').click();
  await expect(page.getByTestId('prompt-editor')).toHaveText('Direct question');
  await page.setViewportSize({ width: 320, height: 900 });
  await openOutline();
  await page.getByRole('button', { name: 'Add section' }).click();
  await page.getByText('Remove section', { exact: true }).click();
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Remove section and questions' }).click();
  await expect(page.getByRole('button', { name: 'Add question', exact: true })).toBeFocused();
  await step('review');
  await page.getByRole('button', { name: 'Fix: Add at least one section.' }).click();
  await expect(page.getByRole('button', { name: 'Add section', exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Add question', exact: true }).click();
  await expect(page.locator('[data-field=question-type]')).toHaveValue('multiple_choice');
  await page.getByTestId('prompt-editor').fill('Added after removal');
  await openOutline();
  await page.getByRole('button', { name: 'Undo section removal' }).click();
  await openOutline();
  await expect(page.locator('.workspace-summary')).toHaveCount(2);
  await expect(page.locator('[data-question-title]').first()).toHaveText('Direct question');
  await expect(page.locator('[data-question-title]').last()).toHaveText('Added after removal');
  await page.locator('#save-definition').click();
  await expect(page.locator('#save-status')).toHaveText('Draft saved. Not published.');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(newUrl);
  await page.getByLabel('Assessment title', { exact: true }).fill('Shared authoring verification');
  for (const name of ['Choose your client', 'Sign out']) {
    page.once('dialog', (d) => d.dismiss());
    await tryShellAction(page, name);
    await expect(page.getByLabel('Assessment title', { exact: true })).toHaveValue(
      'Shared authoring verification',
    );
  }
  page.once('dialog', (d) => d.dismiss());
  await page.getByRole('link', { name: 'Back to assessments', exact: true }).click();
  await expect(page).toHaveURL(/\/definitions\/new$/);
  await step('review');
  await expect(
    page.getByRole('button', { name: 'Publish assessment', exact: true }),
  ).toBeDisabled();
  await expect(page.locator('#readiness-list')).toContainText('Question 1: add a prompt');
  await expect(page.locator('#readiness-list')).toContainText('0 of 1 question complete');
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await a11y();
    await screenshot('phase3-readiness-' + width);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('button', { name: 'Fix: Question 1: add a prompt.' }).click();
  await expect(page.getByTestId('prompt-editor')).toBeFocused();
  await expect(page.locator('#active-field-issue')).toBeVisible();
  async function openOutline() {
    const toggle = page.locator('#outline-toggle');
    if ((await toggle.isVisible()) && (await toggle.getAttribute('aria-expanded')) === 'false')
      await toggle.click();
  }
  const outlineRow = await page.locator('.workspace-summary').elementHandle();
  await page.getByTestId('prompt-editor').pressSequentially('Unsectioned draft edit');
  expect(await outlineRow!.evaluate((node) => node.isConnected)).toBe(true);
  await expect(page.locator('[data-question-status]').first()).toContainText('Complete');
  await openOutline();
  await page.locator('.workspace-summary').first().click();
  await page.getByRole('button', { name: 'Add question', exact: true }).click();
  await page.getByTestId('prompt-editor').fill('Restorable question');
  await page.getByRole('button', { name: 'Previous question' }).click();
  await expect(page.getByTestId('prompt-editor').first()).toHaveText('Unsectioned draft edit');
  await page.getByRole('button', { name: 'Next question' }).first().click();
  await page.locator('.workspace-summary').first().click();
  await expect(page.getByTestId('prompt-editor')).toHaveText('Restorable question');
  await page.getByRole('button', { name: 'Remove question', exact: true }).click();
  await openOutline();
  await page.getByRole('button', { name: 'Add section' }).click();

  await page.getByRole('button', { name: 'Undo removal' }).click();
  await expect(page.getByTestId('prompt-editor')).toHaveText('Restorable question');
  await page.getByRole('button', { name: 'Remove question', exact: true }).click();
  await openOutline();
  await actions('Section 1 actions').click();
  await actions('Edit section').click();
  const editDialog = page.getByRole('dialog', { name: 'Edit section' });
  const sectionTitle = editDialog.getByLabel('Section title (required for publication)');
  await expect(sectionTitle).toBeFocused();
  const originalTitle = await sectionTitle.inputValue();
  await sectionTitle.fill('Discard me');
  await page.keyboard.press('Escape');
  await expect(actions('Section 1 actions')).toBeFocused();
  await actions('Section 1 actions').click();
  await actions('Edit section').click();
  await expect(sectionTitle).toHaveValue(originalTitle);
  await sectionTitle.fill('Practice');
  await editDialog
    .getByLabel('Learner instructions (optional)', { exact: true })
    .fill('Review the evidence before answering.');
  const seconds = editDialog.getByLabel('Introduction duration (seconds)');
  await seconds.fill('0');
  await actions('Apply changes').click();
  await expect(seconds).toBeFocused();
  await seconds.fill('45');
  await actions('Apply changes').click();
  await expect(editDialog).toBeHidden();
  await expect(actions('Section 1 actions')).toBeFocused();
  await openOutline();
  if (!(await page.getByTestId('prompt-editor').count()))
    await page.locator('.workspace-summary').first().click();
  await expect(page.getByLabel('Time allowed (seconds)', { exact: true })).toHaveValue('60');
  await page.getByLabel('Time allowed (seconds)', { exact: true }).fill('0');
  await expect(page.locator('[data-question-status]').first()).toContainText('Invalid');
  await step('review');
  await page.getByRole('button', { name: /Fix: Question 1: enter a positive/ }).click();
  await expect(page.getByLabel('Time allowed (seconds)', { exact: true })).toBeFocused();
  await page.getByLabel('Time allowed (seconds)', { exact: true }).fill('90');

  await page.getByLabel('Question type', { exact: true }).selectOption('multiple_choice');
  await page.getByTestId('prompt-editor').fill('Choose the supported practice.');
  await step('review');
  await page.getByRole('button', { name: 'Fix: Question 1: enter text for choice 1.' }).click();
  await expect(page.getByLabel('Choice 1', { exact: true })).toBeFocused();
  await page.getByLabel('Choice 1', { exact: true }).fill('Verify the evidence');
  await page.getByLabel('Choice 2', { exact: true }).fill('Skip the evidence');
  await page.getByRole('radio', { name: 'Correct answer: choice 1', exact: true }).check();
  await page.getByRole('button', { name: 'Duplicate question', exact: true }).click();
  await page.locator('.workspace-summary').first().click();
  await page.getByRole('button', { name: 'Remove question', exact: true }).click();
  await page.getByRole('button', { name: 'Undo removal', exact: true }).click();
  await page.getByRole('button', { name: 'Remove question', exact: true }).click();
  await openOutline();
  await page.locator('#workspace-toolbar [data-add-question]').click();
  await page.getByRole('button', { name: 'Create manually', exact: true }).click();
  await expect(page.locator('[data-field=question-type]')).toBeFocused();
  await expect(page.locator('[data-field=question-type]')).toHaveValue('multiple_choice');
  await expect(page.getByLabel('Choice 1', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Choice 2', { exact: true })).toHaveValue('');
  await expect(page.locator('.question-body input[type=radio]:checked')).toHaveCount(0);
  await page.getByLabel('Question type', { exact: true }).selectOption('self_assessment');
  await page.getByTestId('prompt-editor').fill('Reflect on current practice.');
  await step('review');
  await page.getByRole('button', { name: 'Fix: Enter a statement for area 1.' }).click();
  await expect(page.getByLabel('Assessment area 1', { exact: true })).toBeFocused();
  await page.getByLabel('Assessment area 1', { exact: true }).fill('I verify the evidence.');
  await page.getByLabel('Require a rating for every area', { exact: true }).check();
  await page.getByLabel('Include optional Notes column', { exact: true }).check();
  await page.getByRole('button', { name: 'Remove rating 4', exact: true }).click();
  await page.getByRole('button', { name: 'Undo matrix removal', exact: true }).click();
  await expect(page.getByLabel('Rating heading 4', { exact: true })).toHaveValue(
    'Not at all confident',
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await a11y();
  await screenshot('matrix-author-desktop');
  await page.setViewportSize({ width: 390, height: 900 });
  await a11y();
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await openOutline();
    const outlineBox = (await page.locator('#assessment-outline').boundingBox())!;
    const editorBox = (await page.locator('#workspace-groups').boundingBox())!;
    if (width > 800) {
      expect(outlineBox.x + outlineBox.width).toBeLessThan(editorBox.x);
      expect(outlineBox.width).toBeGreaterThanOrEqual(240);
      expect(outlineBox.width).toBeLessThanOrEqual(280);
    } else {
      expect(outlineBox.y + outlineBox.height).toBeLessThan(editorBox.y);
      expect(outlineBox.width).toBeCloseTo(editorBox.width, 0);
    }
    await a11y();
    await expect(page.locator('[data-question-status]')).toHaveText(['Complete', 'Complete']);
    await screenshot('phase3-outline-' + width);
    const trigger = page.getByRole('button', { name: 'Question 1 actions', exact: true });
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(
      page
        .locator('.outline-menu:popover-open')
        .getByRole('button', { name: 'Duplicate question', exact: true }),
    ).toBeFocused();
    await expect(page.getByRole('button', { name: 'Move up', exact: true })).toBeDisabled();
    await a11y();
    await page.screenshot({
      path: 'output/playwright/assessment-builder-ui/phase2-actions-' + width + '.png',
      fullPage: true,
    });
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    if (width <= 800) {
      await page.locator('.workspace-all').focus();
      await page.keyboard.press('Escape');
      await expect(page.locator('#outline-toggle')).toBeFocused();
    }
  }
  await page.setViewportSize({ width: 390, height: 900 });
  await screenshot('matrix-author-mobile');
  await actions('Collapse all questions').click();
  await openOutline();
  await page.locator('#workspace-toolbar [data-add-question]').click();
  await page.getByRole('button', { name: 'Create manually', exact: true }).click();
  await expect(page.locator('[data-field=question-type]')).toBeFocused();
  await page.getByLabel('Question type', { exact: true }).selectOption('open_response');
  await page.getByTestId('prompt-editor').fill('Explain the evidence for your choice.');
  await openOutline();
  await page.getByRole('button', { name: 'Add section', exact: true }).click();
  await page
    .getByLabel('Section title (required for publication)', { exact: true })
    .fill('Evidence');
  await openOutline();
  const evidenceGroup = page.getByRole('group', { name: '2. Evidence', exact: true });
  await expect(evidenceGroup).toContainText('No questions in this section yet.');
  await screenshot('empty-section');
  await evidenceGroup.getByRole('button', { name: 'Add question', exact: true }).click();
  await page.getByRole('button', { name: 'Create manually', exact: true }).click();
  await expect(page.locator('[data-field=question-type]')).toBeFocused();
  await expect(page.locator('[data-field=question-type]')).toHaveValue('multiple_choice');
  await expect(page.locator('.question-body h3').first()).toHaveText('Question 4');
  await openOutline();
  await expect(evidenceGroup.locator('.workspace-summary')).toHaveAttribute(
    'aria-expanded',
    'true',
  );

  await page.getByRole('button', { name: 'Remove question', exact: true }).click();
  await openOutline();
  await page.locator('.workspace-all').click();

  await page
    .getByLabel('Move question to section', { exact: true })
    .selectOption({ label: 'Evidence' });
  await page.getByRole('button', { name: 'Move question', exact: true }).click();
  await openOutline();
  await page.locator('#question-list').getByRole('button', { name: 'Section 2 actions' }).click();
  await actions('Edit section').click();
  await expect(sectionTitle).toHaveValue('Evidence');
  await sectionTitle.fill('Discard this change');
  await page.setViewportSize({ width: 1440, height: 900 });
  await a11y();
  await screenshot('phase1-section-editor');
  await actions('Cancel').click();
  await expect(actions('Section 2 actions')).toBeFocused();
  await actions('Section 2 actions').click();
  await actions('Move up').click();
  await actions('Section 1 actions').click();
  await actions('Move down').click();
  await page.getByRole('button', { name: 'Section 1 actions', exact: true }).click();
  await page.getByRole('button', { name: 'Duplicate section', exact: true }).click();
  const groups = page.locator('.workspace-group');
  await expect(page.locator('#question-list').locator('.workspace-row')).toHaveCount(3);
  await expect(page.locator('#section-instructions')).toHaveValue(
    'Review the evidence before answering.',
  );
  await page.locator('#save-definition').click();
  await expect(page.locator('#save-status')).toHaveText('Draft saved. Not published.');
  const duplicateDraft = await (
    await page.request.get(
      '/api/assessments/definitions?clientId=' + client + '&id=' + page.url().split('/').pop(),
    )
  ).json();
  const [firstSection, copiedSection] = duplicateDraft.sections;
  expect(copiedSection.id).not.toBe(firstSection.id);
  expect(copiedSection).toMatchObject({
    title: firstSection.title,
    instructions: firstSection.instructions,
    introduction_seconds: 45,
  });
  const [mc, matrix, copiedMc, copiedMatrix] = duplicateDraft.questions;
  expect(copiedSection.question_ids).toEqual([copiedMc.id, copiedMatrix.id]);
  expect(copiedMc).toMatchObject({ prompt_html: mc.prompt_html, duration_seconds: 90 });
  expect(copiedMc.choices[0].id).not.toBe(mc.choices[0].id);
  expect(duplicateDraft.answer_key[copiedMc.id]).toBe(copiedMc.choices[0].id);
  for (const key of ['areas', 'ratings']) {
    expect(copiedMatrix.matrix[key].map((item: { id: string }) => item.id)).not.toEqual(
      matrix.matrix[key].map((item: { id: string }) => item.id),
    );
    expect(copiedMatrix.matrix[key].map(({ id, ...fields }: { id: string }) => fields)).toEqual(
      matrix.matrix[key].map(({ id, ...fields }: { id: string }) => fields),
    );
  }
  await page.reload();
  await step('questions');
  await expect(groups).toHaveCount(3);
  const copy = groups.nth(1);
  await page.locator('.workspace-all').click();
  if (await actions('Collapse all questions').isEnabled())
    await actions('Collapse all questions').click();
  const originalIds = await groups
    .first()
    .locator('li [id^="actions-"]')
    .evaluateAll((nodes) => nodes.map((node) => node.id));
  const copiedIds = await copy
    .locator('li [id^="actions-"]')
    .evaluateAll((nodes) => nodes.map((node) => node.id));
  expect(copiedIds).toHaveLength(2);
  expect(new Set([...originalIds, ...copiedIds]).size).toBe(4);
  const copyHeader = copy.locator('.workspace-group-header');
  const copyActions = copy.getByRole('button', { name: 'Question 3 actions', exact: true });
  await copyActions.click();
  await actions('Move to section').click();
  await actions('Move to Evidence (section 3)').click();
  await expect(page.locator('.workspace-all')).toHaveAttribute('aria-pressed', 'true');
  await groups.last().getByRole('button', { name: 'Question 5 actions', exact: true }).click();
  await actions('Move to section').click();
  await actions('Move to Practice (section 2)').click();
  await copy
    .locator('li [draggable]')
    .last()
    .dragTo(copy.locator('li > .workspace-row').first(), {
      targetPosition: { x: 8, y: 8 },
      steps: 12,
    });
  await expect(copy.locator('li [id^=actions-]').first()).toHaveAttribute('id', copiedIds[0]);
  await page
    .locator('#question-list')
    .locator('[draggable]')
    .nth(1)
    .dragTo(groups.first().locator('li').first());

  await expect(copy.locator('li [id^="actions-"]').first()).toHaveAttribute('id', copiedIds[0]);
  async function appendByDragging(
    handle: import('@playwright/test').Locator,
    header: import('@playwright/test').Locator,
  ) {
    await header.scrollIntoViewIfNeeded();
    await handle.scrollIntoViewIfNeeded();
    const from = (await handle.boundingBox())!,
      to = (await header.boundingBox())!;
    await page.mouse.move(from.x + 12, from.y + 12);
    await page.mouse.down();
    await page.mouse.move(from.x + 22, from.y + 15, { steps: 4 });
    await page.mouse.move(to.x + 75, to.y + 16, { steps: 16 });
    await page.mouse.move(to.x + 77, to.y + 16);
    await expect(header).toHaveAttribute('data-insert', 'inside');
    await page.mouse.up();
  }
  await appendByDragging(
    copy.locator('li [draggable]').first(),
    groups.last().locator('.workspace-group-header'),
  );
  await expect(groups.last().locator('li')).toHaveCount(2);
  await appendByDragging(groups.last().locator('li [draggable]').last(), copyHeader);
  await expect(copy.locator('li')).toHaveCount(2);
  const handles = page.locator('#question-list').locator('.workspace-row');
  await handles
    .nth(1)
    .locator('[draggable]')
    .dragTo(handles.first(), {
      targetPosition: { x: 106, y: 14 },
      steps: 12,
    });
  await expect(groups.first().locator('li [id^="actions-"]').last()).toHaveAttribute(
    'id',
    copiedIds[0],
  );
  await page.locator('#question-list').getByRole('button', { name: 'Section 1 actions' }).click();
  await page.getByRole('button', { name: 'Delete section', exact: true }).click();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Remove section and questions', exact: true }).click();
  await expect(handles).toHaveCount(2);
  await actions('Undo section removal').click();
  await actions('Section 1 actions').click();
  await actions('Delete section').click();
  await actions('Move questions and remove section').click();
  await page.locator('.workspace-all').click();
  const movedCard = page.locator(`[data-card="${copiedMc.id}"]`);
  const showMovedEditor = async () => {
    if (!(await movedCard.getByTestId('prompt-editor').count()))
      await movedCard.locator('.workspace-summary').click();
  };
  await showMovedEditor();
  await movedCard.getByTestId('prompt-editor').fill('Edited after moving');
  const editedKey = movedCard.getByRole('radio', { name: 'Correct answer: choice 2', exact: true });
  await editedKey.check();
  await movedCard.locator('[id^="actions-"]').click();
  await actions('Delete question').click();
  await actions('Undo section removal').click();
  await showMovedEditor();
  await expect(movedCard.getByTestId('prompt-editor')).toHaveText('Edited after moving');
  await expect(editedKey).toBeChecked();
  await page.locator('.workspace-all').click();
  await expect(page.locator('li.workspace-card > .workspace-row')).toHaveCount(5);
  await expect(actions('Undo removal')).toBeHidden();
  await handles.first().locator('[id^=actions-]').click();
  await actions('Delete section').click();
  page.once('dialog', (dialog) => dialog.accept());
  await actions('Remove section and questions').click();
  await page.locator('.workspace-all').click();
  await expect(page.locator('li.workspace-card > .workspace-row')).toHaveCount(3);

  await step('rubric');
  await page.getByRole('button', { name: 'Add criterion', exact: true }).click();
  await page.getByLabel('Category', { exact: true }).fill('Practice');
  await page.getByLabel('Criterion', { exact: true }).fill('Evidence quality');
  await page
    .getByLabel('Scoring guidance', { exact: true })
    .fill('Use the submitted evidence to support the rating.');
  await page.getByRole('button', { name: 'Distribute equally', exact: true }).click();
  await expect(page.getByLabel('Weight (%)', { exact: true })).toHaveValue('100');
  await step('details');
  await page.locator('#assessment-threshold').fill('75');
  // A failed save must preserve all editor state; a later successful save stays exact.
  await page.route(builderApi, (r) =>
    r.fulfill({
      status: 422,
      json: {
        message: 'Fixture validation failure',
        errors: { title: 'Review the assessment title.' },
      },
    }),
  );
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(page.locator('#save-status')).toHaveText('Save failed. Your content is preserved.');
  await expect(page.getByLabel('Assessment title', { exact: true })).toHaveValue(
    'Shared authoring verification',
  );
  await page.unroute(builderApi);
  let releaseSave!: () => void;
  const heldSave = new Promise<void>((resolve) => {
    releaseSave = resolve;
  });
  await page.route(builderApi, async (r) => {
    await heldSave;
    await r.continue();
  });
  await page.getByRole('button', { name: 'Retry save', exact: true }).click();
  page.once('dialog', (d) => {
    expect(d.type()).toBe('alert');
    return d.accept();
  });
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  releaseSave();
  await expect(page.locator('#save-status')).toHaveText('Draft saved. Not published.');
  await page.unroute(builderApi);
  const savedUrl = page.url(),
    savedId = savedUrl.split('/').pop()!;
  const read = async (definition = savedId) =>
    (
      await page.request.get(
        '/api/assessments/definitions?clientId=' + client + '&id=' + definition,
      )
    ).json();
  const snapshot = await read();
  expect(snapshot.questions).toHaveLength(3);
  expect(snapshot.sections).toHaveLength(2);
  expect(
    snapshot.sections.flatMap((group: { question_ids: string[] }) => group.question_ids),
  ).toEqual(snapshot.questions.map((question: { id: string }) => question.id));
  await page.reload();
  await expect(page.locator('#save-status')).toHaveText('Draft saved. Not published.');
  await step('review');
  await expect(page.getByRole('button', { name: 'Publish assessment', exact: true })).toBeEnabled();
  await expect(page.locator('#learner-preview')).toContainText(
    'Content only: save, submission, permissions and file scanning are not simulated.',
  );
  await expect(page.locator('#learner-preview')).toContainText('Introduction: 45 seconds');
  await expect(page.locator('#learner-preview')).toContainText('Time allowed: 90 seconds');
  await expect(page.locator('#learner-preview').getByRole('radiogroup')).toHaveCount(1);
  expect(
    await page
      .locator('#learner-preview .matrix-choice')
      .first()
      .evaluate((e) => getComputedStyle(e).display),
  ).toBe('flex');
  await expect(page.locator('#learner-preview')).not.toContainText('Correct answer');
  await expect(page.locator('#learner-preview')).not.toContainText(
    'Use the submitted evidence to support the rating.',
  );
  // The Figma summaries must follow the real saved draft, without saving on tab changes.
  await expect(page.locator('#publish-revision')).toContainText(`Revision ${snapshot.revision}`);
  await expect(page.locator('#publish-contents')).toHaveText(
    '3 questions · 1 rubric criterion · threshold 75',
  );
  await expect(page.locator('#readiness-status')).toHaveText('Ready for server checks');
  let tabWrites = 0;
  const countWrites = (request: import('@playwright/test').Request) => {
    if (request.method() === 'POST' && request.url().endsWith('/assessments/builder')) tabWrites++;
  };
  page.on('request', countWrites);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page
    .getByRole('button', { name: /^Theme(?: |$)/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  for (const tab of ['details', 'questions', 'rubric', 'review']) {
    await step(tab);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await a11y();
      for (const asset of await page
        .locator('.builder-badge img:visible, .builder-ready-list img:visible')
        .all()) {
        expect(
          await asset.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0),
        ).toBe(true);
        const size = await asset.getAttribute('width');
        expect((await asset.boundingBox())!.width).toBe(Number(size));
        expect((await asset.boundingBox())!.height).toBe(Number(size));
      }
      await screenshot(`figma-${tab}-${width}`);
    }
  }
  page.off('request', countWrites);
  expect(tabWrites).toBe(0);
  await step('details');
  await expect(page.locator('#draft-question-list li')).toHaveCount(3);
  await page.getByRole('button', { name: 'Go to Questions', exact: true }).click();
  await expect(page.locator('#scoring-counts')).toHaveText('1 automatic1 rubric1 not graded');
  await step('rubric');
  await expect(page.locator('#rubric-question-list')).toContainText('Scored by the rubric.');
  await page.getByLabel('Weight (%)', { exact: true }).fill('90');
  await step('review');
  await expect(page.locator('#readiness-list')).toContainText('Criterion weights must total 100%.');
  await expect(page.locator('#publish-definition')).toBeDisabled();
  await step('rubric');
  await page.getByLabel('Weight (%)', { exact: true }).fill('100');
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(page.locator('#save-status')).toHaveText('Draft saved. Not published.');
  await step('review');
  for (const width of [320, 390, 800, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await a11y();
  }
  await screenshot('review-desktop');
  await page.setViewportSize({ width: 390, height: 900 });
  await screenshot('review-mobile');
  page.once('dialog', (d) => d.dismiss());
  await page.getByRole('button', { name: 'Publish assessment', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Publish assessment', exact: true })).toBeEnabled();
  await page.route(builderApi, (route) =>
    route.fulfill({
      status: 422,
      json: {
        code: 'media_not_ready',
        message: 'Wait for image scanning or replace the failed image.',
      },
    }),
  );
  page.once('dialog', (d) => d.accept());
  await page.locator('#publish-definition').click();
  await expect(page.locator('#readiness-status')).toHaveText('Publication blocked');
  await expect(page.locator('#readiness-list')).toContainText('Wait for image scanning');
  await page.unroute(builderApi);
  // The real server commits publication; its response is deliberately lost. Existing readback must reconcile it.
  await page.route(builderApi, async (r) => {
    const response = await r.fetch();
    expect(response.ok()).toBe(true);
    await r.abort('failed');
  });
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Publish assessment', exact: true }).click();
  await expect(page.locator('#save-status')).toContainText(
    'Publication confirmed for this exact definition.',
  );
  await page.unroute(builderApi);
  await expect(page.getByRole('link', { name: 'Assign assessment', exact: true })).toHaveAttribute(
    'href',
    '/assessments/definitions/' + savedId + '/assign',
  );
  const published = await read();
  expect(published.status).toBe('published');
  const assignment = await post('/assessments/assignments', {
    clientId: client,
    definition: savedId,
    mode: 'member',
    target: id,
    confirmed: true,
  });
  await step('details');
  await page
    .getByLabel('Assessment title', { exact: true })
    .fill('Separate revised authoring draft');
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(page.locator('#save-status')).toHaveText('Draft saved. Not published.');
  const forkId = page.url().split('/').pop()!;
  expect(forkId).not.toBe(savedId);
  expect((await read(savedId)).title).toBe('Shared authoring verification');
  expect((await read(forkId)).source_definition_id).toBe(savedId);
  const pinned = await (
    await page.request.get('/api/assessments/assignments/' + assignment.id + '?clientId=' + client)
  ).json();
  expect(pinned.title).toBe('Shared authoring verification');
  expect(pinned.revision).toBe(published.revision);
  const sequence = (questions: { id: string }[]) => questions.map((question) => question.id);
  const expectedSequence = sequence(snapshot.questions);
  expect(sequence(pinned.definition.questions)).toEqual(expectedSequence);
  await login('demo.1.3@example.invalid');
  const learner = await (
    await page.request.get('/api/assessments/assignments/' + assignment.id + '?clientId=' + client)
  ).json();
  expect(learner.member).toBe(true);
  expect(sequence(learner.definition.questions)).toEqual(expectedSequence);
  expect(
    learner.definition.sections.flatMap((group: { question_ids: string[] }) => group.question_ids),
  ).toEqual(expectedSequence);
  await login('demo.1.2@example.invalid');
  await page.reload();
  // A real competing save makes the visible version stale. Preserve edits and compare before explicit discard.
  const fork = await read(forkId);
  await expect(page.getByLabel('Assessment title', { exact: true })).toHaveValue(fork.title);
  await post('/assessments/definitions', {
    clientId: client,
    source: forkId,
    version: fork.version,
    saveToken: crypto.randomUUID(),
    content: {
      title: 'Competing saved title',
      questions: fork.questions,
      sections: fork.sections,
      rubric: fork.rubric,
      answer_key: fork.answer_key,
    },
  });
  await page
    .getByLabel('Assessment title', { exact: true })
    .fill('Local title retained during conflict');
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(page.locator('#builder-errors')).toContainText('Writes are stopped.');
  await expect(page.getByLabel('Assessment title', { exact: true })).toHaveValue(
    'Local title retained during conflict',
  );
  await page.getByRole('button', { name: 'Compare with saved definition', exact: true }).click();
  await page.getByText('Private structured comparison', { exact: true }).click();
  await expect(page.locator('#definition-comparison')).toContainText('Competing saved title');
  await expect(page.locator('#definition-comparison')).toContainText(
    'Local title retained during conflict',
  );
  page.once('dialog', (d) => d.dismiss());
  await page.getByRole('button', { name: 'Discard local edits and reload', exact: true }).click();
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Discard local edits and reload', exact: true }).click();
  await expect(page.getByLabel('Assessment title', { exact: true })).toHaveValue(
    'Competing saved title',
  );
  await step('questions');
  await openOutline();
  await page
    .locator('#workspace-groups')
    .getByRole('button', { name: /Choose the supported/ })
    .click();
  const promptBefore = await page.getByTestId('prompt-editor').innerText();
  const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#123456' } })
    .png()
    .toBuffer();
  // Isolated response fixture: no scanner or usable media asset is claimed.
  let releaseScan!: () => void;
  const scanGate = new Promise<void>((resolve) => {
    releaseScan = resolve;
  });
  await page.route('**/assessments/media/*/status', async (r) => {
    await scanGate;
    await r.fulfill({ json: { status: 'unavailable' } });
  });
  let releaseUpload!: () => void;
  const uploadGate = new Promise<void>((resolve) => {
    releaseUpload = resolve;
  });
  const uploadUrl = await page.locator('[data-upload]').getAttribute('data-upload');
  await page.route('**' + uploadUrl, async (r) => {
    await uploadGate;
    await r.continue();
  });
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Insert image', exact: true }).click();
  await (await picker).setFiles({ name: 'diagram.png', mimeType: 'image/png', buffer: png });
  await expect(page.getByTestId('prompt-image-busy')).toContainText('Uploading image');
  await expect(page.getByTestId('prompt-editor')).toHaveAttribute('contenteditable', 'false');
  await expect(
    page.getByRole('toolbar', { name: 'Prompt formatting' }).locator('button:enabled'),
  ).toHaveCount(0);
  releaseUpload();
  await expect(page.getByTestId('prompt-image-busy')).toContainText('Checking image');
  // Re-render while processing must retain the lock for the same question.
  await page.getByLabel('Question type', { exact: true }).selectOption('open_response');
  await expect(page.getByTestId('prompt-editor')).toHaveAttribute('contenteditable', 'false');
  await page.getByLabel('Question type', { exact: true }).selectOption('multiple_choice');
  await expect(page.getByTestId('prompt-image-busy')).toBeVisible();
  await screenshot('image-processing-disabled');
  releaseScan();
  await expect(
    page.getByText(
      'Image processing is unavailable or still pending. Retry after the scanner and worker are available. Your prompt is intact.',
      { exact: true },
    ),
  ).toBeVisible();
  await expect(page.getByTestId('prompt-editor')).toHaveText(promptBefore);
  await expect(page.getByRole('button', { name: 'Retry image upload', exact: true })).toBeEnabled();
  await expect(page.getByTestId('prompt-editor')).toHaveAttribute('contenteditable', 'true');
  await expect(page.getByTestId('prompt-image-busy')).toBeHidden();
  // Re-rendering the question must not discard the failed media ID or retry UI.
  await page.getByLabel('Question type', { exact: true }).selectOption('open_response');
  await page.getByLabel('Question type', { exact: true }).selectOption('multiple_choice');
  await expect(page.getByRole('button', { name: 'Retry image upload', exact: true })).toBeVisible();
  const retryRequest = page.waitForRequest((r) =>
    /\/assessments\/media\/[^/]+\/retry$/.test(r.url()),
  );
  await page.getByRole('button', { name: 'Retry image upload', exact: true }).click();
  await retryRequest;
  await expect(page.getByRole('button', { name: 'Retry image upload', exact: true })).toBeEnabled();
  await expect(page.getByTestId('prompt-editor')).toHaveText(promptBefore);
  await expect(page.getByTestId('prompt-editor').locator('img[src]')).toHaveCount(0);
  await page.unroute('**/assessments/media/*/status');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page
    .getByRole('button', { name: /^Theme(?: |$)/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Light', exact: true }).click();
  await a11y();
  await page.getByRole('button', { name: 'Personal settings', exact: true }).click();
  const personal = page.getByRole('dialog', { name: 'Personal settings', exact: true });
  await personal.getByRole('button', { name: /^Theme(?: |$)/ }).click();
  await personal.getByRole('button', { name: 'Dark', exact: true }).click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await a11y();
  await screenshot('questions-dark-desktop');
  await page.getByRole('button', { name: 'Personal settings', exact: true }).click();
  await personal.getByRole('button', { name: /^Theme(?: |$)/ }).click();
  await personal.getByRole('button', { name: 'Use client default', exact: true }).click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'client-dark');
  await a11y();
  const touchContext = await page
    .context()
    .browser()!
    .newContext({
      baseURL: origin,
      viewport: { width: 390, height: 900 },
      hasTouch: true,
      storageState: await page.context().storageState(),
    });
  try {
    const touch = await touchContext.newPage();
    await touch.goto('/assessments/definitions/' + forkId);
    await expect(touch.getByLabel('Assessment title', { exact: true })).toBeVisible();
    expect(
      await touch
        .getByLabel('Assessment title', { exact: true })
        .evaluate((e) => getComputedStyle(e).fontSize),
    ).toBe('16px');
    expect(
      (await touch.getByRole('button', { name: 'Save draft', exact: true }).boundingBox())!.height,
    ).toBeGreaterThanOrEqual(44);
    await touch.locator('[data-section=questions]').click();
    await touch.locator('.workspace-summary').first().click();
    expect(
      await touch.getByTestId('prompt-editor').evaluate((e) => getComputedStyle(e).fontSize),
    ).toBe('16px');
    await touch.locator('[data-section=review]').click();
    expect(
      (await new AxeBuilder({ page: touch }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations,
    ).toEqual([]);
  } finally {
    await touchContext.close();
  }
  page.once('dialog', (d) => d.accept());
  await page.getByRole('link', { name: 'Back to assessments', exact: true }).click();
  await expect(page).toHaveURL(/\/assessments$/);
  const definitionApi = '**/api/assessments/definitions?*';
  await page.route(definitionApi, (r) =>
    r.fulfill({ status: 503, json: { message: 'Builder definition unavailable.' } }),
  );
  await page.goto('/assessments/definitions/' + forkId);
  await expect(page.getByText('Builder definition unavailable.', { exact: true })).toBeVisible();
  await page.unroute(definitionApi);
  await page.getByRole('button', { name: 'Retry builder', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Assessment title', { exact: true })).toHaveValue(
    'Competing saved title',
  );
  for (const email of [
    'demo.1.3@example.invalid',
    'demo.1.0@example.invalid',
    'curriculum-ui@example.invalid',
  ]) {
    await login(email);
    await page.goto('/assessments/definitions/' + savedId);
    await expect(page.getByRole('button', { name: 'Retry builder', exact: true })).toBeVisible();
    await expect(page.getByLabel('Assessment title', { exact: true })).toHaveCount(0);
    expect(
      (
        await page.request.get('/api/assessments/definitions?clientId=' + client + '&id=' + savedId)
      ).status(),
    ).toBe(403);
  }
  expect(errors).toEqual([]);
});
