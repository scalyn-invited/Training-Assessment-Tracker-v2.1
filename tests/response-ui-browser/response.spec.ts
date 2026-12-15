import { test, expect } from '@playwright/test';

import AxeBuilder from '@axe-core/playwright';

test('shared response and review preserve submission recovery and independent decisions', async ({
  page,
}) => {
  test.setTimeout(360000);
  const origin = 'http://127.0.0.1:3110',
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
      path: `output/playwright/response-ui/${name}.png`,
      fullPage: !name.startsWith('after-active-'),
    });
  }
  await post('/auth/setup', {
    name: 'Curriculum reviewer',
    email: 'curriculum-ui@example.invalid',
    password,
    demoPassword: demo,
  });
  await page.goto('/assessments/assignments/00000000-0000-4000-8000-000000000000');
  await expect(page).toHaveURL(/\/login$/);
  await post('/auth/login', { email: 'curriculum-ui@example.invalid', password });
  await page.goto('/assessments/assignments/00000000-0000-4000-8000-000000000000');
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
  const first = crypto.randomUUID(),
    second = crypto.randomUUID();
  const content = {
    title: 'Shared response verification',
    questions: [
      {
        id: 'matrix',
        type: 'self_assessment',
        prompt: 'Reflect on practice.',
        matrix: {
          instructions: 'Rate current practice.',
          required: true,
          notes_enabled: true,
          areas: [{ id: crypto.randomUUID(), text: 'I verify evidence.' }],
          ratings: [
            { id: crypto.randomUUID(), text: 'Confident' },
            { id: crypto.randomUUID(), text: 'Needs practice' },
          ],
        },
      },
      {
        id: 'choice',
        type: 'multiple_choice',
        prompt: 'Choose the supported practice.',
        choices: [
          { id: 'yes', text: 'Verify evidence' },
          { id: 'no', text: 'Ignore evidence' },
        ],
      },
      { id: 'written', type: 'open_response', prompt: 'Explain the evidence.' },
      { id: 'final', type: 'open_response', prompt: 'Give another example.', duration_seconds: 3 },
    ],
    sections: [
      {
        id: first,
        title: 'Reflection',
        instructions: 'Complete the reflection before continuing.',
        question_ids: ['matrix', 'choice'],
      },
      {
        id: second,
        title: 'Evidence',
        introduction_seconds: 3,
        instructions: 'Provide a worked example.',
        question_ids: ['written', 'final'],
      },
    ],
    answer_key: { choice: 'yes' },
    rubric: {
      threshold: 75,
      criteria: [
        {
          id: 'evidence',
          category: 'Practice',
          label: 'Evidence',
          guidance: 'Use submitted evidence',
          weight: 1,
        },
      ],
    },
  };
  const definition = await post('/assessments/definitions', {
    clientId: client,
    source: null,
    version: 0,
    saveToken: crypto.randomUUID(),
    content,
  });
  await post('/assessments/publish', { clientId: client, id: definition.id, version: 1 });
  const assignment = await post('/assessments/assignments', {
    clientId: client,
    definition: definition.id,
    mode: 'member',
    target: id,
    confirmed: true,
  });
  const responseUrl = '/assessments/assignments/' + assignment.id;
  const responseApi = '**/api/assessments/responses/' + assignment.id;
  async function summary(heading: string, message: string, total: number, expired: number) {
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: heading, exact: true })).toBeVisible();
    await expect(dialog.getByText(message, { exact: true })).toBeVisible();
    const counts = dialog.locator('dl[aria-label="Submission summary"]');
    await expect(counts.locator('dt')).toHaveText([
      'Total questions',
      'Confirmed answers',
      'Timed-out questions',
    ]);
    await expect(counts.locator('dd')).toHaveText([
      String(total),
      String(total - expired),
      String(expired),
    ]);
    await expect(dialog.getByText(/%|correct answer/i)).toHaveCount(0);
    await expect(dialog.getByRole('link', { name: 'View assessment result' })).toBeVisible();
    await expect(page).toHaveURL(/\?completed=[\da-f-]+$/);
  }
  async function completionLayouts(scenario: string) {
    const root = page.locator('html');
    const original = await root.getAttribute('data-theme');
    try {
      // Exercise the actual theme selectors without changing the learner's saved preference.
      for (const theme of ['light', 'dark']) {
        await root.evaluate((element, name) => element.setAttribute('data-theme', name), theme);
        for (const width of [320, 375, 390, 430, 768, 1440]) {
          await page.setViewportSize({ width, height: 900 });
          await expect(root).toHaveAttribute('data-theme', theme);
          const issues = await page
            .locator('dialog[open] [data-outcome]')
            .evaluate(async (panel) => {
              await document.fonts.ready;
              const heading = panel.querySelector('h1')!;
              const message = panel.querySelector('#completion-message')!;
              const summary = panel.parentElement!.querySelector('dl')!;
              const button = panel.parentElement!.querySelector('a')!;
              const box = panel.getBoundingClientRect();
              const style = getComputedStyle(panel);
              const problems: string[] = [];
              const blocks = [heading, message, summary, button];
              for (const [index, block] of blocks.entries()) {
                const rect = block.getBoundingClientRect();
                if (index && rect.top < blocks[index - 1].getBoundingClientRect().bottom - 1)
                  problems.push(block.tagName + ' overlaps previous block');
                if (
                  rect.left < 0 ||
                  rect.right > innerWidth ||
                  block.scrollWidth > block.clientWidth + 1
                )
                  problems.push(block.tagName + ' overflows horizontally');
              }
              if (
                box.bottom > summary.getBoundingClientRect().top ||
                panel.scrollHeight > panel.clientHeight + 1
              )
                problems.push('Panel overlaps summary or clips content');
              // Text presence and Playwright visibility alone do not detect a clipped last line.
              for (const block of [heading, message]) {
                const rect = block.getBoundingClientRect();
                const range = document.createRange();
                range.selectNodeContents(block);
                const lines = [...range.getClientRects()];
                if (!lines.length || block.scrollHeight > block.clientHeight + 1)
                  problems.push(block.tagName + ' has missing or clipped lines');
                for (const line of lines) {
                  if (
                    line.top < Math.max(rect.top, box.top + parseFloat(style.paddingTop)) - 1 ||
                    line.bottom >
                      Math.min(
                        rect.bottom,
                        box.bottom - parseFloat(style.paddingBottom),
                        innerHeight,
                      ) +
                        1 ||
                    line.left < box.left ||
                    line.right > box.right
                  )
                    problems.push(
                      block.tagName +
                        ' line outside content area ' +
                        JSON.stringify({ line, rect, box }),
                    );
                }
              }
              const icon = getComputedStyle(heading, '::before');
              if (!parseFloat(icon.width) || !parseFloat(icon.height) || icon.maskImage === 'none')
                problems.push('Missing completion icon');
              if (
                document.documentElement.scrollWidth > innerWidth ||
                panel.closest('dialog')!.scrollWidth > innerWidth
              )
                problems.push('Horizontal page overflow');
              return problems;
            });
          expect.soft(issues, scenario + ' ' + theme + ' ' + width).toEqual([]);
          if (width === 390 || width === 1440) await a11y();
          await screenshot(scenario + '-' + theme + '-' + width);
        }
      }
    } finally {
      await root.evaluate((element, name) => {
        if (name === null) element.removeAttribute('data-theme');
        else element.setAttribute('data-theme', name);
      }, original);
    }
  }
  const automatic =
    'Your assessment has been automatically submitted. Unconfirmed answers were marked as unanswered.';
  await login('demo.1.3@example.invalid');
  await page.route('**/api/enrolments/*/files?*', (route) =>
    route.fulfill({
      json: { files: [{ id: crypto.randomUUID(), name: 'existing.txt', status: 'clean', bytes: 5 }] },
    }),
  );
  await page.goto(responseUrl);
  await expect(page.locator('[data-application-shell]')).toHaveCount(1);
  const initialStart = page.getByRole('button', { name: 'Start assessment' });
  await page.getByText('Additional context and supporting evidence').click();
  const cancelBack = async () => {
    const prompt = page.waitForEvent('dialog').then(async (dialog) => {
      await dialog.dismiss();
      expect(dialog.type()).toBe('confirm');
    });
    await page.getByRole('link', { name: 'Back to assessments', exact: true }).click();
    await prompt;
  };
  const prep = page.getByLabel('Additional context', { exact: true });
  await prep.fill('Unsaved preparation');
  await cancelBack();
  await expect(prep).toHaveValue('Unsaved preparation');
  await prep.clear();
  const existing = page.getByRole('checkbox', { name: 'existing.txt - clean' });
  await existing.check();
  await cancelBack();
  await expect(existing).toBeChecked();
  await existing.uncheck();
  await page.unroute('**/api/enrolments/*/files?*');
  await page
    .locator('input[type=file]')
    .setInputFiles({
      name: 'pending.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('Upload test'),
    });
  let releaseUpload!: () => void;
  const uploadGate = new Promise<void>((resolve) => {
    releaseUpload = resolve;
  });
  await page.route('**/api/enrolments/*/files', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    await uploadGate;
    await route.fulfill({ status: 201, json: { id: crypto.randomUUID() } });
  });
  await page.getByRole('button', { name: 'Upload evidence', exact: true }).click();
  await expect(initialStart).toBeDisabled();
  await expect(page.getByText(/Uploading evidence. Wait for scanning/)).toBeVisible();
  releaseUpload();
  await expect(initialStart).toBeEnabled();
  await page.unroute('**/api/enrolments/*/files');
  await initialStart.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Begin questions' }).click();
  await expect(page.getByRole('radio', { name: 'Verify evidence', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('required ratings');
  await page.getByRole('radio', { name: 'I verify evidence.: Confident', exact: true }).check();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Verify evidence', exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('radio', { name: 'Verify evidence', exact: true }).check();
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await a11y();
    await screenshot('timed-question-' + width);
  }
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Evidence', exact: true })).toBeVisible();
  // This section's introduction expires automatically.
  const answer = page.getByRole('textbox', { name: /Evidence.*Question 3/ });
  await answer.fill('First submitted evidence with a worked example.');
  await expect(page.getByRole('dialog').getByText(/marked as unanswered/)).toHaveCount(0);
  let lost = false;
  await page.route(responseApi, async (route) => {
    if (!lost && route.request().postDataJSON().action === 'submit') {
      lost = true;
      await route.fetch();
      await route.abort('failed');
    } else await route.continue();
  });
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('textbox', { name: /Question 4/ }).fill('Unconfirmed text');
  await expect(page.getByRole('dialog').getByRole('status')).toContainText(
    'Time’s up for Question 4. Your unconfirmed answer was marked as unanswered.',
  );
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  expect(lost).toBe(true);
  await summary('Time’s up!', automatic, 4, 1);
  await page.unroute(responseApi);
  const completionUrl = page.url();
  await page.reload();
  await expect(page).toHaveURL(completionUrl);
  await summary('Time’s up!', automatic, 4, 1);
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.locator('html')).toHaveAttribute('data-theme', /dark/);
    await a11y();
    await screenshot('automatic-dark-' + width);
  }
  await page.getByRole('link', { name: 'View assessment result' }).click();
  await expect(page.getByText('Review status: submitted')).toBeVisible();
  const snapshot = await (
    await page.request.get('/api' + responseUrl + '?clientId=' + client)
  ).json();
  expect(snapshot.attempts).toHaveLength(1);
  expect(snapshot.attempts[0].expired).toEqual(['final']);
  expect(snapshot.attempts[0].responses).not.toHaveProperty('final');
  const receipt = snapshot.attempts[0].id;
  expect(completionUrl).toBe(origin + responseUrl + '?completed=' + receipt);
  await login('demo.1.2@example.invalid');
  await page.goto(completionUrl);
  await expect(page.getByRole('heading', { name: 'Human review', exact: true })).toBeVisible();
  await expect(page.getByText('Timed out · Unanswered')).toBeVisible();
  await expect(page.getByText('Time’s up!', { exact: true })).toHaveCount(0);
  await page
    .getByLabel('Private decision rationale', { exact: true })
    .fill('Private rationale for the returned attempt.');
  page.once('dialog', (d) => d.dismiss());
  await page.getByRole('link', { name: 'Back to assessments', exact: true }).click();
  await expect(page.getByLabel('Private decision rationale', { exact: true })).toHaveValue(
    'Private rationale for the returned attempt.',
  );
  await page.getByRole('button', { name: 'Reject and allow resubmission', exact: true }).click();
  await expect(
    page.getByText('Enter member-safe return feedback between 8 and 4,000 characters.', {
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByLabel('Member-safe return feedback', { exact: true })
    .fill('Add a specific example showing the evidence check.');
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Reject and allow resubmission', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Changes requested', exact: true })).toBeVisible();
  const revision = await post('/assessments/definitions', {
    clientId: client,
    source: definition.id,
    version: 2,
    saveToken: crypto.randomUUID(),
    content: { ...content, title: 'Later revision' },
  });
  await post('/assessments/publish', {
    clientId: client,
    id: revision.id,
    version: revision.version,
  });
  await login('demo.1.3@example.invalid');
  await page.goto(responseUrl);
  await expect(
    page.getByText('Add a specific example showing the evidence check.', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Private rationale for the returned attempt.', { exact: true }),
  ).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Approved result', exact: true })).toHaveCount(0);
  const retake = page.getByRole('button', { name: 'Retake assessment' });
  await expect(retake).toBeVisible();
  const reviewApi = '**/api/assessments/reviews/' + assignment.id + '?*';
  await page.route(reviewApi, (route) =>
    route.fulfill({ status: 503, json: { message: 'Feedback unavailable' } }),
  );
  await page.reload();
  await expect(page.getByText(/We could not load your feedback/)).toBeVisible();
  await expect(retake).toHaveCount(0);
  await page.unroute(reviewApi);
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(retake).toBeVisible();
  await page.reload();
  await expect(retake).toBeVisible();
  await expect(page.getByRole('button', { name: /Save draft|Submit response/ })).toHaveCount(0);
  await expect(page.getByText(/Attempt 1 -/)).toBeVisible();
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByRole('heading', { name: 'Changes requested' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    const headings = await page.getByRole('heading').allTextContents();
    expect(headings.indexOf('Changes requested')).toBeLessThan(
      headings.indexOf('Submission history'),
    );
    expect(headings.indexOf('Submission history')).toBeLessThan(
      headings.indexOf('Prepare for attempt 2'),
    );
    await screenshot('after-rejected-' + width);
  }
  const peer = await page.context().newPage();
  await peer.setViewportSize({ width: 390, height: 900 });
  await peer.goto(responseUrl);
  await peer.getByText('Additional context and supporting evidence').click();
  await peer.getByLabel('Additional context', { exact: true }).fill('Other tab context');
  const filePicker = peer.locator('input[type=file]');
  const localFile = {
    name: 'local.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Local evidence'),
  };
  await filePicker.setInputFiles(localFile);
  const matching = await page.context().newPage();
  await matching.goto(responseUrl);
  const matchingStart = matching.getByRole('button', { name: 'Retake assessment' });
  await expect(matchingStart).toBeVisible();
  await page.route(
    responseApi,
    async (route) => {
      await route.fetch();
      await route.abort('failed');
    },
    { times: 1 },
  );
  await retake.focus();
  await retake.press('Enter');
  const retryStart = page.getByRole('button', { name: 'Retry', exact: true });
  await expect(retryStart).toBeVisible();
  const readAttempt = async () =>
    (await page.request.get('/api' + responseUrl + '?clientId=' + client)).json();
  const started = await readAttempt();
  expect(started.draft).toMatchObject({
    responses: {},
    files: [],
    timing: { index: 0, expired: [] },
  });
  expect(started.revision).toBe(1);
  const peerStart = peer.getByRole('button', { name: 'Retake assessment' });
  const conflict = peer.getByRole('alert').filter({ hasText: 'another tab' });
  const resume = peer.getByRole('button', { name: 'Resume assessment' });
  async function verifyConflict() {
    await expect(resume).toHaveCount(1);
    await expect(resume).toBeFocused();
    for (const theme of ['light', 'dark']) {
      await peer
        .locator('html')
        .evaluate((root, value) => root.setAttribute('data-theme', value), theme);
      for (const width of [1440, 320, 390]) {
        await peer.setViewportSize({ width, height: 900 });
        await expect(conflict).toBeVisible();
        await expect(resume).toBeEnabled();
        expect(
          await peer.evaluate(
            () =>
              document.documentElement.scrollWidth <= innerWidth &&
              Array.from(document.querySelectorAll('dialog[open]')).every(
                (d) => d.scrollWidth <= d.clientWidth,
              ),
          ),
        ).toBe(true);
      }
    }
  }
  await expect(peer.getByRole('button', { name: 'Request alternate review' })).toBeVisible();
  await Promise.all([peerStart.click(), matchingStart.click(), retryStart.click()]);
  await expect(matching.getByRole('dialog')).toBeVisible();
  await matching.close();
  await expect(conflict).toContainText('were not applied');
  await expect(peerStart).toBeDisabled();
  await expect(peer.getByText('Request alternate review', { exact: true })).toHaveCount(0);
  const localContext = peer.getByLabel('Additional context', { exact: true });
  await expect(localContext).toHaveValue('Other tab context');
  await expect(localContext).toBeDisabled();
  await expect(peer.locator('input[type=file]')).toBeDisabled();
  for (const name of ['Upload evidence', 'Refresh evidence'])
    await expect(peer.getByRole('button', { name, exact: true })).toBeDisabled();
  await verifyConflict();
  await peer.screenshot({
    path: 'output/playwright/response-ui/after-start-conflict.png',
    fullPage: true,
  });
  expect((await readAttempt()).draft).toEqual(started.draft);
  const prompts: string[] = [];
  let authorized = false;
  peer.on('dialog', async (d) => {
    prompts.push(d.type());
    if (authorized) await d.accept();
    else await d.dismiss();
  });
  for (const theme of ['light', 'dark']) {
    await peer
      .locator('html')
      .evaluate((root, value) => root.setAttribute('data-theme', value), theme);
    for (const width of [320, 1440, 390]) {
      await peer.setViewportSize({ width, height: 900 });
      const count = prompts.length;
      await resume.press('Enter');
      await expect(resume).toBeFocused();
      await expect(resume).toBeEnabled();
      await expect(conflict).toBeVisible();
      await expect(peerStart).toBeDisabled();
      await expect(localContext).toHaveValue('Other tab context');
      expect(await filePicker.evaluate((el: HTMLInputElement) => el.files?.[0]?.name)).toBe(
        'local.txt',
      );
      expect(prompts.slice(count)).toEqual(['confirm']);
    }
  }
  await peer.screenshot({
    path: 'docs/implementation/screenshots/assessment-retake/ret10-after.png',
    fullPage: true,
  });
  authorized = true;
  const assignmentApi = '**/api' + responseUrl + '?*';
  let reads = 0;
  await peer.route(assignmentApi, async (route) => {
    reads++;
    await route.continue();
  });
  await resume.dblclick();

  const peerDialog = peer.getByRole('dialog');
  await expect(peerDialog).toBeVisible();
  expect(reads).toBe(1);
  expect(prompts).toEqual(Array(7).fill('confirm'));
  expect((await readAttempt()).draft).toEqual(started.draft);
  await peer.unroute(assignmentApi);
  const active = page.getByRole('dialog');
  const warning = active.locator('.sr-only[aria-live=polite]');
  await expect(warning).toHaveText('30 seconds remaining.', { timeout: 35000 });
  await page.setViewportSize({ width: 390, height: 900 });
  await expect(warning).toHaveText('10 seconds remaining.', { timeout: 23000 });
  await expect(active.locator('h1')).toBeFocused();
  await Promise.all(
    [active, peerDialog].map((d) => d.getByRole('button', { name: 'Begin questions' }).click()),
  );
  const rating = active.getByRole('radio', { name: 'I verify evidence.: Confident', exact: true });
  await expect(rating).not.toBeChecked();
  const current = await readAttempt();
  await page.goto('about:blank');
  await page.goBack();
  await expect(rating).toBeVisible();
  expect((await readAttempt()).draft.timing).toEqual(current.draft.timing);
  await page.reload();
  await expect(rating).toBeVisible();
  expect((await readAttempt()).draft.timing).toEqual(current.draft.timing);
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await a11y();
    await screenshot('after-active-' + width);
  }
  await rating.check();
  const forward = active.getByRole('button', { name: 'Next', exact: true });
  await peerDialog.getByRole('radio', { name: /Needs practice/ }).check();
  await page.route(
    responseApi,
    async (route) => {
      await route.fetch();
      await route.abort('failed');
    },
    { times: 1 },
  );
  await forward.click();
  await expect(active.getByRole('button', { name: 'Retry' })).toBeVisible();
  const confirmed = await readAttempt();
  const peerNext = peerDialog.getByRole('button', { name: 'Next', exact: true });
  await peerNext.click();
  await expect(conflict).toContainText('was not saved');
  await expect(peerNext).toBeDisabled();
  await expect(peerDialog.getByRole('timer')).toHaveCount(0);
  await expect(peerDialog.getByText('Time remaining')).toHaveCount(0);
  await expect(peerDialog.locator('.sr-only[aria-live=polite]')).toHaveCount(0);
  const localRating = peerDialog.getByRole('radio', { name: /Needs practice/ });
  await expect(localRating).toBeChecked();
  await expect(localRating).toBeDisabled();
  await verifyConflict();
  await peer.screenshot({ path: 'output/playwright/response-ui/after-answer-conflict.png' });
  await active.getByRole('button', { name: 'Retry' }).click();
  await peer.route(assignmentApi, (route) => route.abort('failed'), { times: 1 });
  await resume.press('Enter');
  await peer.getByRole('button', { name: 'Try again', exact: true }).click();
  expect(prompts).toHaveLength(7);
  await expect(
    peerDialog.getByRole('radio', { name: 'Verify evidence', exact: true }),
  ).toBeVisible();
  expect((await readAttempt()).draft).toEqual(confirmed.draft);
  await peer.close();
  await active.getByRole('radio', { name: 'Verify evidence', exact: true }).check();
  await forward.click();
  await active.getByRole('button', { name: 'Begin questions' }).click();
  await expect(answer).toHaveValue('');
  await answer.fill('Revised worked example: I compared the record with its source.');
  await forward.click();
  await active.getByRole('textbox', { name: /Question 4/ }).fill('Another confirmed example.');
  await forward.click();
  await expect(page).toHaveURL(/completed=/);
  const next = await (await page.request.get('/api' + responseUrl + '?clientId=' + client)).json();
  expect(next.attempts).toHaveLength(2);
  expect(next.attempts.find((a: any) => a.id === receipt).responses.written).toBe(
    'First submitted evidence with a worked example.',
  );
  const latest = next.attempts.find((a: any) => a.id !== receipt).id;
  await login('demo.1.2@example.invalid');
  await page.goto(responseUrl);
  await page.getByLabel('Score for Evidence', { exact: true }).fill('85');
  await page
    .getByLabel('Feedback for Evidence', { exact: true })
    .fill('Your example supports this criterion.');
  await page.getByRole('checkbox', { name: latest + ':written', exact: true }).check();
  await page
    .getByLabel('Private decision rationale', { exact: true })
    .fill('Verified source evidence against this revision.');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await a11y();
  await expect(
    page.getByRole('complementary', { name: 'Review summary' }).getByText('100%', { exact: true }),
  ).toBeVisible();
  await screenshot('review-desktop');
  await page.setViewportSize({ width: 390, height: 900 });
  await a11y();
  const historyHeading = page.getByRole('heading', { name: 'Submission history' });
  const attempts = historyHeading.locator('..').locator('details');
  await expect(attempts).toHaveCount(2);
  await expect(attempts.first()).toHaveAttribute('open', '');
  await expect(attempts.last()).not.toHaveAttribute('open', '');
  const shortcut = page.getByRole('link', { name: 'Go to scoring and feedback' });
  expect((await shortcut.boundingBox())!.y).toBeLessThan((await historyHeading.boundingBox())!.y);
  await shortcut.click();
  await expect(page.getByRole('heading', { name: 'Human review' })).toBeFocused();
  await screenshot('review-mobile');
  page.once('dialog', (d) => d.dismiss());
  await page.getByRole('button', { name: 'Approve reviewed result', exact: true }).click();
  await expect(page.getByLabel('Score for Evidence', { exact: true })).toHaveValue('85');
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Approve reviewed result', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Approved result', exact: true })).toBeVisible();
  await login('demo.1.3@example.invalid');
  await page.goto(responseUrl);
  await expect(page.getByRole('heading', { name: 'Approved result', exact: true })).toBeVisible();
  await expect(
    page.getByText('Your example supports this criterion.', { exact: false }),
  ).toBeVisible();
  await expect(page.getByLabel('Private decision rationale', { exact: true })).toHaveCount(0);
  await page
    .getByLabel('Reason for appeal', { exact: true })
    .fill('Please request an independent evidence review.');
  page.once('dialog', (d) => d.dismiss());
  await page.getByRole('link', { name: 'Back to assessments', exact: true }).click();
  await expect(page.getByLabel('Reason for appeal', { exact: true })).toHaveValue(
    'Please request an independent evidence review.',
  );
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Request alternate review', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Alternate review requested', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Approved result', exact: true })).toBeVisible();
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
  await page.getByRole('button', { name: 'Personal settings', exact: true }).click();
  await personal.getByRole('button', { name: /^Theme(?: |$)/ }).click();
  await personal.getByRole('button', { name: 'Use client default', exact: true }).click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'client-dark');
  await login('demo.1.0@example.invalid');
  const routing = await (
    await page.request.get('/api/assessments/appeals?clientId=' + client)
  ).json();
  const appeal = routing.appeals.find((a: any) => a.assignmentId === assignment.id);
  const alternate = appeal.reviewers.find((r: any) => r.name === 'Demo Coordinator 1.1');
  await post('/assessments/appeals/' + appeal.id + '/route', {
    clientId: client,
    id: appeal.id,
    reviewer: alternate.id,
    reason: 'Assign an independent reviewer for this evidence',
    confirmed: true,
  });
  await login('demo.1.1@example.invalid');
  await page.goto(responseUrl);
  await expect(
    page.getByRole('button', { name: 'Uphold previous decision', exact: true }),
  ).toBeVisible();
  await page
    .getByLabel('Private decision rationale', { exact: true })
    .fill('Independent review confirms the recorded evidence.');
  await page.getByRole('button', { name: 'Uphold previous decision' }).click();
  await expect(page.getByLabel('Explanation from your Coordinator')).toBeFocused();
  await page
    .getByLabel('Explanation from your Coordinator')
    .fill('Your evidence supports the original result.');
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Uphold previous decision', exact: true }).click();
  await expect(page).toHaveURL(/\/assessments\?review=recorded$/);
  expect((await page.request.get('/api' + responseUrl + '?clientId=' + client)).status()).toBe(404);
  await login('demo.1.3@example.invalid');
  await page.goto(responseUrl);
  await expect(
    page.getByText('Your evidence supports the original result.', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Independent review confirms the recorded evidence.')).toHaveCount(0);
  await screenshot('resolved-appeal');
  await page.goto(responseUrl + '?result=' + latest);
  await expect(page.getByRole('heading', { name: 'Approved result' })).toBeVisible();
  for (const email of ['demo.1.0@example.invalid', 'curriculum-ui@example.invalid']) {
    await login(email);
    await page.goto(responseUrl);
    await expect(page.getByRole('button', { name: 'Try again', exact: true })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Submission history', exact: true }),
    ).toHaveCount(0);
  }
  for (const scenario of ['normal', 'mixed', 'all', 'boundary'] as const) {
    await test.step('Timed multiple choice: ' + scenario, async () => {
      await login('demo.1.2@example.invalid');
      const quiz = await post('/assessments/definitions', {
        clientId: client,
        source: null,
        version: 0,
        saveToken: crypto.randomUUID(),
        content: {
          title: 'Timeout verification ' + scenario,
          questions: ['one', 'two'].map((key, index) => ({
            ...content.questions[1],
            id: key,
            prompt: 'Practice ' + key,
            duration_seconds:
              index === 0
                ? scenario === 'mixed' || scenario === 'all'
                  ? 3
                  : 10
                : scenario === 'all' || scenario === 'boundary'
                  ? 3
                  : 10,
          })),
          answer_key: { one: 'yes', two: 'yes' },
          rubric: { threshold: 75, criteria: [] },
        },
      });
      await post('/assessments/publish', { clientId: client, id: quiz.id, version: 1 });
      const assigned = await post('/assessments/assignments', {
        clientId: client,
        definition: quiz.id,
        mode: 'member',
        target: id,
        confirmed: true,
      });
      const path = '/assessments/assignments/' + assigned.id;
      await login('demo.1.3@example.invalid');
      await page.goto(path);
      const start = page.getByRole('button', { name: 'Start assessment' });
      await expect(start).toBeVisible();
      if (scenario === 'normal') {
        await page
          .getByRole('button', { name: /^Theme(?: |$)/ })
          .first()
          .click();
        await page.getByRole('button', { name: 'Light', exact: true }).click();
        await expect(page.locator('html')).toHaveAttribute('data-theme', /light/);
      }
      await start.click();
      const dialog = page.getByRole('dialog');
      const radio = dialog.getByRole('radio', { name: 'Verify evidence', exact: true });
      const advance = dialog.getByRole('button', { name: 'Next', exact: true });
      await expect(dialog.getByText('Practice one')).toBeVisible();
      if (scenario !== 'all') await radio.check();
      if (scenario === 'normal' || scenario === 'boundary') await advance.click();
      await expect(dialog.getByText('Practice two')).toBeVisible();
      if (scenario === 'mixed' || scenario === 'all') {
        const status = dialog.getByRole('status').filter({ hasText: /marked as unanswered/ });
        await expect(status).toHaveAttribute('aria-atomic', 'true');
        await expect(status).toContainText('Time’s up for Question 1.');
        if (scenario === 'mixed') {
          await expect(status).toContainText('Your unconfirmed answer was marked as unanswered.');
          await screenshot('intermediate-timeout');
        } else await expect(status).not.toContainText('Your unconfirmed answer');
        await expect(radio).not.toBeChecked();
      }
      if (scenario === 'boundary') {
        // Hold the real Next request in transit until the server's deadline has elapsed.
        const draft = await (await page.request.get('/api' + path + '?clientId=' + client)).json();
        const deadline = draft.draft.timing.deadline;
        expect(deadline).toBeGreaterThan(Date.now());
        await page.route(
          '**/api/assessments/responses/' + assigned.id,
          async (route) => {
            expect(route.request().postDataJSON().action).toBe('next');
            await new Promise((resolve) => setTimeout(resolve, deadline - Date.now() + 15));
            await route.continue();
          },
          { times: 1 },
        );
      }
      if (scenario !== 'all') {
        await radio.check();
        await advance.click();
      }
      if (scenario === 'normal') {
        await summary('Congratulations!', 'You’ve completed the assessment.', 2, 0);
      } else if (scenario === 'mixed') {
        await summary(
          'Assessment submitted',
          'Your assessment has been submitted. Some questions timed out and were marked as unanswered.',
          2,
          1,
        );
      } else await summary('Time’s up!', automatic, 2, scenario === 'all' ? 2 : 1);
      if (scenario !== 'boundary') await completionLayouts(scenario);
      const record = await (await page.request.get('/api' + path + '?clientId=' + client)).json();
      expect(record.attempts).toHaveLength(1);
      const expired = { normal: [], mixed: ['one'], all: ['one', 'two'], boundary: ['two'] }[
        scenario
      ];
      expect(record.attempts[0].expired).toEqual(expired);
      for (const key of expired) expect(record.attempts[0].responses).not.toHaveProperty(key);
      await login('demo.1.2@example.invalid');
      await page.goto(path);
      await expect(
        page.getByText(
          new RegExp((2 - expired.length) * 50 + '% - ' + (2 - expired.length) + ' of 2 correct'),
        ),
      ).toBeVisible();
      await expect(page.getByText('Timed out · Unanswered')).toHaveCount(expired.length);
      if (scenario === 'all') await screenshot('coordinator-zero-credit');
      if (scenario === 'normal' || scenario === 'all') {
        const feedback = 'Review the evidence again. ' + 'A'.repeat(1000);
        await page
          .getByLabel('Private decision rationale', { exact: true })
          .fill('Review the answer independently.');
        await page.getByLabel('Member-safe return feedback', { exact: true }).fill(feedback);
        page.once('dialog', (d) => d.accept());
        await page
          .getByRole('button', { name: 'Reject and allow resubmission', exact: true })
          .click();
        await expect(page.getByRole('heading', { name: 'Changes requested' })).toBeVisible();
        await login('demo.1.3@example.invalid');
        await page.setViewportSize({ width: 390, height: 900 });
        await page.goto(path);
        await expect(page.getByText(feedback, { exact: true })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          390,
        );
        const stale = await page.context().newPage();
        await stale.goto(path);
        await stale.getByText('Additional context and supporting evidence').click();
        await stale.getByLabel('Additional context', { exact: true }).fill('Stale preparation');
        await stale.locator('input[type=file]').setInputFiles(localFile);
        await retake.dblclick();
        await expect(dialog.getByText('Practice one')).toBeVisible();
        await expect(radio).not.toBeChecked();
        await stale.getByRole('button', { name: 'Retake assessment' }).click();
        const recover = stale.getByRole('button', { name: 'Resume assessment' });
        await expect(recover).toBeVisible();
        if (scenario === 'all') {
          await page.goto('about:blank');
          stale.once('dialog', async (d) => {
            await new Promise((resolve) => setTimeout(resolve, 6200));
            await d.accept();
          });
          await recover.press('Enter');
          await expect(stale).toHaveURL(/completed=/);
          await page.goto(stale.url());
          await summary('Time\u2019s up!', automatic, 2, 2);
        } else {
          await radio.check();
          await advance.click();
          await expect(dialog.getByText('Practice two')).toBeVisible();
          await radio.check();
          await advance.click();
          await summary('Congratulations!', 'You\u2019ve completed the assessment.', 2, 0);
        }
        if (scenario === 'normal') {
          stale.once('dialog', (d) => d.accept());
          await recover.press('Enter');
          await expect(stale.getByText(/Demo Member 1.3 - submitted/)).toBeVisible();
        }
        await stale.close();
        const history = await (
          await page.request.get('/api' + path + '?clientId=' + client)
        ).json();
        expect(history.attempts).toHaveLength(2);
        expect(history.attempts[1]).toEqual(record.attempts[0]);
      }
    });
  }
  expect(errors).toEqual([]);
});
