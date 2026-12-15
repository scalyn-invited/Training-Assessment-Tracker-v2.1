import { Database } from '../../packages/database/src/database.js';
import { seedCoordinatorTasks } from '../../packages/domain/src/demo-coordinator-tasks.js';
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
test.afterEach(async ({}, info) => {
  for (const error of info.errors) console.error(error.message);
});
test('Coordinator Overview supports the requested desktop and mobile widths', async ({ page }) => {
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  async function post(path: string, data: Record<string, unknown>) {
    const context = await (await page.request.get('/api/auth/context')).json();
    const response = await page.request.post('/api' + path, {
      headers: { Origin: 'http://127.0.0.1:3598' },
      data: { ...data, csrf: context.csrf },
    });
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  }
  const password = 'Isolated overview demonstration password';
  await post('/auth/setup', {
    name: 'Overview QA',
    email: 'overview-qa@example.invalid',
    password: 'Isolated administrator password for overview',
    demoPassword: password,
  });
  await post('/auth/login', {
    email: 'overview-qa@example.invalid',
    password: 'Isolated administrator password for overview',
  });
  const clients = await (await page.request.get('/api/clients')).json();
  const org = clients.find((row: { name: string }) => row.name === 'Demo Client 1').id;
  await post('/clients/select', { clientId: org });
  const choices = await (await page.request.get('/api/enrolments/choices?clientId=' + org)).json();
  const coordinator = choices.coordinators.find(
    (p: { name: string }) => p.name === 'Demo Coordinator 1.2',
  );
  const db = new Database('postgresql://postgres:postgres@127.0.0.1:55458/postgres');
  try {
    for (const [index, member] of choices.members
      .filter((p: { name: string }) =>
        ['Demo Member 1.3', 'Demo Member 1.4', 'Demo Member 1.5'].includes(p.name),
      )
      .entries()) {
      await post('/enrolments', {
        clientId: org,
        memberId: member.id,
        coordinatorId: coordinator.id,
        groupId: null,
        title: 'Demo learning plan ' + (index + 1),
        reason: 'Coordinator Overview isolated browser fixture',
      });
      await db.pool.query(
        `INSERT INTO client_sensitive_grants(id,organisation_id,environment,allocation_id,granted_by,reason)
        SELECT gen_random_uuid(),a.organisation_id,'test',a.id,u.id,'Isolated Overview browser fixture'
        FROM coordinator_allocations a JOIN users u ON u.email='overview-qa@example.invalid' AND u.environment='test'
        WHERE a.organisation_id=$1 AND a.environment='test' AND a.member_membership_id=$2 AND a.coordinator_membership_id=$3 AND a.ends_at IS NULL`,
        [org, member.id, coordinator.id],
      );
    }
    expect(await seedCoordinatorTasks(db)).toBeGreaterThan(0);
    await db.pool.query(
      `UPDATE coordinator_work_items t SET kind='assign_assessment',due_at=now()-interval '1 day'
      FROM enrolments e JOIN users u ON u.id=e.member_id WHERE t.enrolment_id=e.id
      AND t.organisation_id=$1 AND u.name='Demo Member 1.3'`,
      [org],
    );
  } finally {
    await db.close();
  }
  await post('/auth/login', { email: 'demo.1.2@example.invalid', password });
  const [client] = await (await page.request.get('/api/clients')).json();
  await post('/clients/select', { clientId: client.id });
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Recent activity' })).toBeVisible();
  const labels = ['Overview', 'Learning plans', 'Assessments', 'Updates', 'My Learners', 'Settings'];
  const nav = page.getByRole('navigation', { name: 'Main navigation', exact: true });
  await expect(nav.getByRole('heading')).toHaveText(['Learn', 'Manage']);
  await expect(nav.getByRole('link')).toHaveText(labels);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [name, path] of [
    ['Account security', '/account/security'],
    ['Review queue', '/learning-reviews'],
  ]) {
    await page.goto('/dashboard');
    await page.getByRole('button', { name: 'Client Demo Client 1', exact: true }).press('Enter');
    const link = page.getByRole('link', { name, exact: true });
    await expect(link).toBeVisible();
    await link.press('Enter');
    await expect(page).toHaveURL(path);
  }
  await page.setViewportSize({ width: 740, height: 320 });
  await page.route('**/api/auth/context', async (route) => {
    const response = await route.fetch();
    const context = await response.json();
    context.user.global_admin = true;
    context.canAdmin = true;
    await route.fulfill({ response, json: context });
  });
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Client Demo Client 1', exact: true }).press('Enter');
  const dropdown = page.getByRole('navigation', { name: 'Choose workspace' });
  for (const name of ['People', 'Administration', 'AI settings', 'Manage account access']) {
    await expect(dropdown.getByRole('link', { name, exact: true })).toBeVisible();
  }
  await expect(dropdown.locator('a[href="/accounts"]')).toHaveCount(1);
  const last = dropdown.getByRole('link').last();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  expect(await dropdown.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await page.unroute('**/api/auth/context');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/dashboard');
  for (const path of ['/enrolments', '/assessments', '/notifications', '/dashboard/learners', '/settings/appearance', '/dashboard']) {
    await nav.locator('a[href="' + path + '"]').click();
    await expect(nav.locator('[aria-current="page"]')).toHaveAttribute('href', path);
    if (path === '/assessments') {
      await nav.screenshot({ path: 'output/playwright/coordinator-overview/navigation.png' });
    }
  }
  // A dashboard task has a learner but no definition: opening it must only read options.
  const assignmentLink = page
    .getByRole('link', { name: /Review requirement.*Demo Member 1\.3/ })
    .first();
  const taskUrl = (await assignmentLink.getAttribute('href'))!;
  expect(taskUrl).toContain('/assessments/assign?');
  const taskId = new URL(taskUrl, 'http://127.0.0.1:3598').searchParams.get('task')!;
  const getAssignments = async () =>
    (await (await page.request.get('/api/assessments/assignments?clientId=' + org)).json()).total;
  const beforeAssignments = await getAssignments();
  await assignmentLink.click();
  await expect(
    page.getByRole('heading', { name: /^Choose an assessment for Demo Member/ }),
  ).toBeVisible();
  await expect(page.getByText(/No published assessments are available/)).toBeVisible();
  const learnerHeading = await page
    .getByRole('heading', { name: /^Choose an assessment for/ })
    .innerText();
  const definition = await post('/assessments/definitions', {
    clientId: org,
    source: null,
    version: 0,
    saveToken: crypto.randomUUID(),
    content: {
      title: 'Dashboard assignment assessment',
      questions: [
        {
          id: 'q',
          type: 'multiple_choice',
          prompt: 'Choose the safe action.',
          choices: [
            { id: 'a', text: 'Check first' },
            { id: 'b', text: 'Skip checks' },
          ],
        },
      ],
      answer_key: { q: 'a' },
      rubric: { threshold: 75, criteria: [] },
    },
  });
  await post('/assessments/publish', { clientId: org, id: definition.id, version: 1 });
  await page.getByRole('button', { name: 'Refresh assessments' }).click();
  await expect(page.getByLabel('Published assessment')).toBeVisible();
  await page.screenshot({
    path: 'output/playwright/coordinator-overview/assignment-chooser.png',
    fullPage: true,
  });
  await page.getByLabel('Published assessment').selectOption(definition.id);
  await expect(page.getByText('Learner:', { exact: false })).toContainText(
    learnerHeading.replace('Choose an assessment for ', ''),
  );
  await expect(page.getByText('Selected assessment:', { exact: false })).toContainText(
    'Dashboard assignment assessment',
  );
  await expect(page.getByLabel('Search recipients')).toHaveCount(0);
  expect(await getAssignments()).toBe(beforeAssignments);
  await page.getByRole('button', { name: 'Assign assessment', exact: true }).click();
  expect(await getAssignments()).toBe(beforeAssignments);
  for (const [width, height] of [
    [1440, 900],
    [1024, 600],
    [390, 844],
    [768, 1024],
    [320, 568],
    [740, 360],
  ]) {
    await page.setViewportSize({ width, height });
    const sidebar = page.getByRole('complementary');
    const controls = sidebar.locator('a:visible,button:visible');
    for (const control of await controls.all()) {
      await control.scrollIntoViewIfNeeded();
      const box = (await control.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    if (width > 800) {
      for (const name of ['Personal settings', 'Sign out']) {
        const box = (await page.getByRole('button', { name, exact: true }).boundingBox())!;
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
    } else {
      const trigger = page.getByRole('button', { name: 'Open navigation', exact: true });
      await trigger.click();
      const menu = page.getByRole('dialog', { name: 'Workspace menu', exact: true });
      await expect(menu.getByRole('link')).toHaveText(labels);
      if (width === 390) {
        await menu.screenshot({ path: 'output/playwright/coordinator-overview/mobile-navigation.png' });
      }
      for (const control of await menu.locator('a:visible,button:visible').all()) {
        await control.scrollIntoViewIfNeeded();
        const box = (await control.boundingBox())!;
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
      await page.keyboard.press('Escape');
      await expect(menu).not.toBeVisible();
      await expect(trigger).toBeFocused();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.getByRole('heading', { name: 'Assign assessment', exact: true }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations,
    ).toEqual([]);
    await page.screenshot({
      path: `output/playwright/coordinator-overview/assignment-${width}.png`,
      fullPage: true,
    });
  }
  await page.getByRole('checkbox').check();
  let lostAssignmentResponse = false;
  await page.route('**/api/assessments/assignments', async (route) => {
    if (route.request().method() !== 'POST' || lostAssignmentResponse) return route.continue();
    const committed = await route.fetch();
    expect(committed.ok()).toBeTruthy();
    lostAssignmentResponse = true;
    await route.abort('failed');
  });
  await page.getByRole('button', { name: 'Assign assessment', exact: true }).click();
  await expect(
    page.getByText('The application could not be reached. Check the connection and try again.'),
  ).toBeVisible();
  expect(await getAssignments()).toBe(beforeAssignments + 1);
  await page.getByRole('button', { name: 'Assign assessment', exact: true }).click();
  await expect(
    page.getByText('Assessment assigned to the selected member record.', { exact: true }),
  ).toBeVisible();
  expect(await getAssignments()).toBe(beforeAssignments + 1);
  await page.unroute('**/api/assessments/assignments');
  const staleDb = new Database('postgresql://postgres:postgres@127.0.0.1:55458/postgres');
  try {
    // No manual completion: the explicit selection bound the task, and its matching assignment satisfies it.
    expect(
      (
        await staleDb.pool.query(
          'SELECT definition_id,completed_at FROM coordinator_work_items WHERE id=$1',
          [taskId],
        )
      ).rows[0],
    ).toMatchObject({ definition_id: definition.id, completed_at: null });
  } finally {
    await staleDb.close();
  }
  await page.reload();
  await expect(page.getByText(/This exact revision is already assigned/)).toBeVisible();
  expect(await getAssignments()).toBe(beforeAssignments + 1);
  await page.goto('/assessments/assign?task=invalid&clientId=' + org);
  await expect(page.getByRole('button', { name: 'Retry assignment options' })).toBeVisible();
  await page.goto('/assessments/assign?task=' + taskId + '&clientId=' + crypto.randomUUID());
  await expect(page.getByText(/belongs to a different client/)).toBeVisible();
  await page.getByRole('link', { name: 'Return to dashboard' }).click();
  await expect(page.getByRole('heading', { name: 'Recent activity' })).toBeVisible();
  const separateDefinition = crypto.randomUUID(),
    separateTask = crypto.randomUUID(),
    fulfilledTask = crypto.randomUUID(),
    unspecifiedTask = crypto.randomUUID();
  const deadlineTasks = [
    crypto.randomUUID(),
    crypto.randomUUID(),
    crypto.randomUUID(),
    crypto.randomUUID(),
  ];
  const requirementsDb = new Database('postgresql://postgres:postgres@127.0.0.1:55458/postgres');
  try {
    // Synthetic state fixture: an approved result and an explicitly different requirement.
    await requirementsDb.pool.query(
      "UPDATE assessment_assignments SET status='approved' WHERE definition_id=$1",
      [definition.id],
    );
    await requirementsDb.pool.query(
      `INSERT INTO assessment_definitions(id,organisation_id,environment,family_id,revision,actor_id,title,status,questions,rubric,answer_key)
      SELECT $1,organisation_id,environment,$1,1,actor_id,'Separate safety requirement','published',questions,rubric,answer_key FROM assessment_definitions WHERE id=$2`,
      [separateDefinition, definition.id],
    );
    for (const [id, required] of [
      [fulfilledTask, definition.id],
      [separateTask, separateDefinition],
    ]) {
      await requirementsDb.pool.query(
        `INSERT INTO coordinator_work_items(id,organisation_id,environment,enrolment_id,kind,due_at,definition_id)
        SELECT $1,organisation_id,environment,enrolment_id,'assign_assessment',now()-interval '1 day',$2 FROM coordinator_work_items WHERE id=$3`,
        [id, required, taskId],
      );
    }
    await requirementsDb.pool.query(
      `INSERT INTO coordinator_work_items(id,organisation_id,environment,enrolment_id,kind,due_at)
      SELECT $1,organisation_id,environment,enrolment_id,'assign_assessment',now()-interval '1 day' FROM coordinator_work_items WHERE id=$2`,
      [unspecifiedTask, taskId],
    );
    await requirementsDb.pool.query(
      `UPDATE enrolments SET timezone='Asia/Manila'
      WHERE id=(SELECT enrolment_id FROM coordinator_work_items WHERE id=$1)`,
      [taskId],
    );
    await requirementsDb.pool.query(
      "UPDATE coordinator_work_items SET due_at='2026-11-23T09:00:00Z' WHERE id=$1",
      [separateTask],
    );
    for (const [i, offset, completed] of [
      [0, 0, false],
      [1, 1, false],
      [2, -1, false],
      [3, -1, true],
    ] as const) {
      await requirementsDb.pool.query(
        `INSERT INTO coordinator_work_items(id,organisation_id,environment,enrolment_id,kind,due_date,completed_at)
        SELECT $1,e.organisation_id,e.environment,e.id,'check_evidence',(now() AT TIME ZONE e.timezone)::date+$3::int,CASE WHEN $4 THEN now() END
        FROM enrolments e JOIN coordinator_work_items t ON t.enrolment_id=e.id WHERE t.id=$2`,
        [deadlineTasks[i], taskId, offset, completed],
      );
    }
  } finally {
    await requirementsDb.close();
  }
  await page.reload();
  await page.locator(`a[href*="task=${unspecifiedTask}"]`).click();
  await page.getByLabel('Published assessment').selectOption(definition.id);
  await expect(page.getByText(/This exact revision is already assigned/)).toContainText('approved');
  expect(await getAssignments()).toBe(beforeAssignments + 1);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Confirm requirement', exact: true }).click();
  await expect(
    page.getByText(
      'Requirement matched to the existing assignment. No new assignment was created.',
      { exact: true },
    ),
  ).toBeVisible();
  expect(await getAssignments()).toBe(beforeAssignments + 1);
  await page.getByRole('link', { name: 'Return to dashboard' }).click();
  await expect(page.getByRole('heading', { name: 'Recent activity' })).toBeVisible();
  await expect(page.locator(`a[href*="task=${unspecifiedTask}"]`)).toHaveCount(0);
  const separateLink = page.getByRole('link', {
    name: /Assign assessment.*Demo Member 1\.3.*Separate safety requirement/,
  });
  await expect(separateLink).toBeVisible();
  await expect(separateLink).toContainText('Revision 1');
  await expect(separateLink).toContainText('Overdue · Due 23 Nov 2026');
  await expect(separateLink).toContainText('Asia/Manila');
  for (const id of deadlineTasks.slice(0, 2))
    await expect(page.locator(`[data-task-id="${id}"]`)).not.toContainText('Overdue');
  await expect(page.locator(`[data-task-id="${deadlineTasks[2]}"]`)).toContainText('Overdue · Due');
  await expect(page.locator(`[data-task-id="${deadlineTasks[3]}"]`)).toHaveCount(0);
  await expect(separateLink).toContainText(
    'No assignment exists for this required assessment revision',
  );
  await expect(page.locator(`a[href*="task=${fulfilledTask}"]`)).toHaveCount(0);
  await expect(page.locator(`a[href*="task=${taskId}"]`)).toHaveCount(0);
  const overview = await (
    await page.request.get('/api/enrolments/coordinator-overview?clientId=' + org)
  ).json();
  expect(overview.waiting).toBe(1);
  for (const task of [...overview.attention, ...overview.upcoming]) {
    const row = page.locator(`[data-task-id="${task.id}"]`);
    if (task.overdue) await expect(row).toContainText('Overdue · Due');
    else await expect(row).not.toContainText('Overdue');
    await expect(row.locator('time')).toHaveText(/^\d{1,2} [A-Z][a-z]{2,3} \d{4}$/);
    if (task.due_date) await expect(row.locator('time')).toHaveAttribute('datetime', task.due_date);
  }
  expect(overview.needing).toBe(
    new Set(overview.attention.map((t: { member_membership_id: string }) => t.member_membership_id))
      .size,
  );
  expect(overview.due).toBe(
    [...overview.attention, ...overview.upcoming].filter((t: { soon: boolean }) => t.soon).length,
  );
  expect(overview.waiting).toBe(
    [...overview.attention, ...overview.upcoming].filter(
      (t: { kind: string }) => t.kind === 'assign_assessment',
    ).length,
  );
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations,
    ).toEqual([]);
    await page.screenshot({
      path: `output/playwright/coordinator-overview/overdue-${width}.png`,
      fullPage: true,
    });
  }
  await separateLink.click();
  await expect(page.getByText('Selected assessment:', { exact: false })).toContainText(
    'Separate safety requirement',
  );
  await expect(page.getByRole('button', { name: 'Choose a different assessment' })).toHaveCount(0);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Assign assessment', exact: true }).click();
  await expect(
    page.getByText('Assessment assigned to the selected member record.', { exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Return to dashboard' }).click();
  await expect(page.locator(`a[href*="task=${separateTask}"]`)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Recent activity' })).toBeVisible();
  await page
    .getByRole('button', { name: /^Theme(?: |$)/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  for (const width of [1920, 1440, 1280, 1024, 768, 430, 390, 375, 320]) {
    await page.setViewportSize({
      width,
      height: width === 1440 ? 1442 : width === 390 ? 2143 : 900,
    });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    if (width === 1440 || width === 390) {
      await page.screenshot({
        path: 'output/playwright/coordinator-overview/' + width + '.png',
        fullPage: true,
      });
      expect(
        (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations,
      ).toEqual([]);
    }
  }

  // Model the API returning options only from the name-matched roster.
  const directory = '**/api/enrolments/coordinator-learners?*';
  const fixture = [
    { id: 'a', name: 'Learner Alpha', team: 'Team A', stage: 'active' },
    { id: 'b', name: 'Learner Beta', team: 'Team B', stage: 'onboarding' },
  ];
  await page.route(directory, (route) => {
    const q = new URL(route.request().url()).searchParams;
    const matches = fixture.filter((r) => r.name.includes(q.get('search') ?? ''));
    const visible = matches.filter(
      (r) =>
        (!q.get('team') || r.team === q.get('team')) &&
        (!q.get('stage') || r.stage === q.get('stage')),
    );
    return route.fulfill({
      json: {
        teams: matches.map((r) => r.team),
        stages: matches.map((r) => r.stage),
        total: visible.length,
        example: true,
        rows: visible.map((r) => ({
          id: r.id,
          name: r.name,
          overdue: false,
          plans: [
            {
              id: r.id,
              title: 'Learning plan',
              status: r.stage,
              team: r.team,
              restricted: false,
              task: null,
            },
          ],
        })),
      },
    });
  });
  await page.getByRole('link', { name: /My Learners Learners assigned/ }).click();
  await expect(page).toHaveURL(/\/dashboard\/learners$/);
  for (const [key, value, label] of [
    ['team', 'Team A', 'Team A'],
    ['stage', 'active', 'Active'],
  ]) {
    const select = page.getByRole('combobox', { name: key, exact: true });
    await select.selectOption(value);
    await expect(page.getByRole('link', { name: 'Open Learner Alpha' })).toBeVisible();
    await page.getByLabel('Search Learners').fill('Beta');
    await expect(page.getByText('No learners to show.')).toBeVisible();
    await expect(select).toHaveValue(value);
    await expect(select.locator('option:checked')).toHaveText(label);
    await select.selectOption('');
    await expect(page.getByRole('link', { name: 'Open Learner Beta' })).toBeVisible();
    await page.getByLabel('Search Learners').fill('');
    await expect(page.getByRole('link', { name: 'Open Learner Alpha' })).toBeVisible();
  }
  await page.unroute(directory);
  await page.reload();
  const stage = page.getByRole('combobox', { name: 'stage', exact: true });
  await expect(stage.locator('option').nth(1)).toBeAttached();
  await stage.selectOption({ index: 1 });
  await expect(page).toHaveURL(/stage=/);
  await stage.selectOption('');
  const searches: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname === '/api/enrolments/coordinator-learners' && url.searchParams.has('search'))
      searches.push(url.searchParams.get('search')!);
  });
  await page.getByLabel('Search Learners').pressSequentially('Demo Member 1.3', { delay: 10 });
  await expect.poll(() => searches).toEqual(['Demo Member 1.3']);
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const open = page.getByRole('link', { name: 'Open Demo Member 1.3' });
    await expect(open).toBeVisible();
    await expect(page.getByRole('button', { name: 'Switch client', exact: true })).toBeHidden();
    await page.screenshot({
      path: 'output/playwright/learners/list-' + width + '.png',
      fullPage: true,
    });
    await open.click();
    await expect(page.getByRole('heading', { name: 'Plan foundation' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Switch client', exact: true })).toBeHidden();
    await expect(page.getByRole('link', { name: 'Progress and evidence' })).toBeVisible();
    await page.screenshot({
      path: 'output/playwright/learners/detail-' + width + '.png',
      fullPage: true,
    });
    await page.getByRole('link', { name: 'Back to My Learners' }).click();
    await expect(page.getByLabel('Search Learners')).toHaveValue('Demo Member 1.3');
  }
  await page.goto('/dashboard');
  await page.getByRole('link', { name: /Learning plans Plans for your Learners/ }).click();
  await expect(page).toHaveURL(/\/enrolments$/);
  const planSearch = page.getByLabel('Search plans');
  await expect(page.getByRole('heading', { name: 'Learning plans', exact: true })).toBeVisible();
  const stageFilter = page.getByRole('combobox', { name: 'Stage', exact: true });
  await stageFilter.selectOption('onboarding');
  await planSearch.fill('no matching plan');
  await expect(page.getByText('No plans match these filters.')).toBeVisible();
  await expect(stageFilter).toHaveValue('onboarding');
  await stageFilter.selectOption('');
  await planSearch.fill('');
  const openPlan = page.getByRole('link', { name: 'Open Demo learning plan 1', exact: true });
  await expect(openPlan).toBeVisible();
  for (const invalidPage of ['1.5', '100001']) {
    await page.goto('/enrolments?page=' + invalidPage);
    await expect(openPlan).toBeVisible();
  }
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    if (width !== 320)
      await page.screenshot({
        path: 'output/playwright/learning-plans/' + width + '.png',
        fullPage: true,
      });
  }
  await openPlan.click();
  await expect(page).toHaveURL(/\/enrolments\/[a-f0-9-]+$/);
  await page.goBack();
  await expect(openPlan).toBeVisible();
  await page.goto('/dashboard');
  const endpoint = '**/api/enrolments/coordinator-overview?*';
  const emptyMessage = page.getByText(
    'No upcoming deadlines for your assigned learners in the records you can access.',
    { exact: false },
  );
  const currentOverview = await (
    await page.request.get('/api/enrolments/coordinator-overview?clientId=' + org)
  ).json();
  await page.route(endpoint, (route) =>
    route.fulfill({ json: { ...currentOverview, upcoming: [] } }),
  );
  await page.reload();
  await expect(emptyMessage).toBeVisible();
  await expect(page.getByText(/with no future date limit/)).toBeVisible();
  for (const task of currentOverview.attention) {
    await expect(page.locator(`[data-task-id="${task.id}"]`)).toBeVisible();
  }
  await expect(
    page.getByRole('link', { name: 'View learning plans', exact: true }),
  ).toHaveAttribute('href', '/enrolments');
  await page.getByRole('link', { name: 'View learning plans', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Learning plans', exact: true })).toBeVisible();
  await page.unroute(endpoint);
  await page.goto('/dashboard');
  await page.route(endpoint, (route) =>
    route.fulfill({
      status: 403,
      json: { code: 'coordinator_required', message: 'Coordinator access is required.' },
    }),
  );
  await page.reload();
  await expect(page.getByText('Coordinator access is required.')).toBeVisible();
  await expect(emptyMessage).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'View learning plans', exact: true })).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Quick links' })).toHaveCount(0);
  await page.unroute(endpoint);
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route(endpoint, async (route) => {
    await held;
    await route.fulfill({ status: 503, json: { message: 'Overview temporarily unavailable' } });
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(
    page.getByRole('status').filter({ hasText: 'Loading your workspace' }),
  ).toBeVisible();
  await expect(emptyMessage).toHaveCount(0);
  release();
  await expect(page.getByText('Overview temporarily unavailable')).toBeVisible();
  await expect(emptyMessage).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Quick links' })).toBeVisible();
  await page.unroute(endpoint);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { name: 'Recent activity' })).toBeVisible();
  const roles = new Database('postgresql://postgres:postgres@127.0.0.1:55458/postgres');
  try {
    await roles.pool.query(
      "INSERT INTO role_assignments(id,user_id,role,organisation_id,environment,client_membership_id,scope_type,scope_key,granted_by,reason) SELECT gen_random_uuid(),user_id,'admin',organisation_id,environment,id,'client','client:'||organisation_id::text,user_id,'Dual role browser fixture' FROM client_memberships WHERE id=$1",
      [coordinator.id],
    );
  } finally {
    await roles.close();
  }
  await page.reload();
  await expect(page.getByRole('region', { name: 'Client Admin workspace' })).toBeVisible();
  await expect(page.locator('a[href="/dashboard#learning-plans"]').first()).toBeAttached();
  const listing = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/enrolments');
  await page.goto('/enrolments');
  expect(new URL((await listing).url()).searchParams.has('view')).toBe(false);
  const record = page.getByRole('article').filter({ hasText: 'Demo learning plan 1' });
  for (const [label, suffix] of [
    ['Open onboarding', '/onboarding'],
    ['Open learning plan', '/delivery'],
  ]) {
    await record.getByRole('link', { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(suffix));
    await page.goBack();
  }
  expect(errors).toEqual([]);
});
