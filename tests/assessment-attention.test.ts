import { beforeAll, afterAll, it, expect } from 'vitest';
import { randomBytes, randomUUID } from 'node:crypto';
import { testDatabase } from './helpers.js';
import { Auth } from '../packages/domain/src/auth.js';
import { Tenancy } from '../packages/domain/src/tenancy.js';
import { Enrolments } from '../packages/domain/src/enrolments.js';
import { AssessmentDefinitions } from '../packages/domain/src/assessment-definitions.js';
import { AssessmentAssignments } from '../packages/domain/src/assessment-assignments.js';
let instance: Awaited<ReturnType<typeof testDatabase>>,
  auth: Auth,
  tenancy: Tenancy,
  enrolments: Enrolments,
  definitions: AssessmentDefinitions,
  assignments: AssessmentAssignments;
let admin: { token: string; csrf: string },
  coordinator: { token: string; csrf: string },
  member: { token: string; csrf: string };
let client: string,
  other: string,
  memberId: string,
  reviewerId: string,
  team: string,
  record: string,
  definition: string,
  rule: string,
  media: string,
  coordinatorUser: string;
const reason = 'Create synthetic assignment fixture';
async function enrol(title = 'Assignment practice') {
  return enrolments.create(admin.token, admin.csrf, client, {
    memberId,
    coordinatorId: reviewerId,
    groupId: team,
    title,
    reason,
  });
}
beforeAll(async () => {
  instance = await testDatabase({ port: 55491 });
  const key = randomBytes(32);
  auth = new Auth(instance.db, key);
  tenancy = new Tenancy(auth);
  enrolments = new Enrolments(auth);
  definitions = new AssessmentDefinitions(auth, key);
  assignments = new AssessmentAssignments(definitions);
  const g = await auth.context();
  await auth.setup(g.token!, g.csrf, {
    name: 'Admin',
    email: 'admin@example.invalid',
    password: 'Unique administrator passphrase',
    demoPassword: 'Separate demonstration password',
  });
  async function login(email: string, password = 'Separate demonstration password') {
    const guest = await auth.context();
    return auth.login(guest.token!, guest.csrf, email, password);
  }
  admin = await login('admin@example.invalid', 'Unique administrator passphrase');
  coordinator = await login('demo.1.2@example.invalid');
  member = await login('demo.1.3@example.invalid');
  const clients = await tenancy.choices(admin.token);
  client = clients[0].id;
  other = clients[1].id;
  for (const s of [admin, coordinator, member]) await tenancy.select(s.token, s.csrf, client);
  const rows = (
    await instance.db.pool.query(
      'SELECT cm.id,u.id user_id,u.email FROM client_memberships cm JOIN users u ON u.id=cm.user_id WHERE cm.organisation_id=$1',
      [client],
    )
  ).rows;
  memberId = rows.find((r) => r.email === 'demo.1.3@example.invalid').id;
  reviewerId = rows.find((r) => r.email === 'demo.1.2@example.invalid').id;
  coordinatorUser = rows.find((r) => r.email === 'demo.1.2@example.invalid').user_id;
  team = (await instance.db.pool.query('SELECT id FROM groups WHERE organisation_id=$1', [client]))
    .rows[0].id;
  record = (await enrol()).id;
  media = randomUUID();
  await instance.db.pool.query(
    "INSERT INTO assessment_media(id,organisation_id,environment,actor_id,path,source_hash,status) VALUES($1,$2,'test',$3,'fixture','fixture','ready')",
    [media, client, coordinatorUser],
  );
  definition = (
    await definitions.save(
      coordinator.token,
      coordinator.csrf,
      client,
      {
        title: 'Assignment assessment',
        questions: [
          {
            id: 'q',
            type: 'multiple_choice',
            prompt: 'Choose',
            prompt_html:
              '<p>Choose</p><img src="/assessments/media/' + media + '" alt="Test image">',
            choices: [
              { id: 'yes', text: 'Safe' },
              { id: 'no', text: 'Unsafe' },
            ],
          },
        ],
        answer_key: { q: 'yes' },
        rubric: { threshold: 75, criteria: [] },
      },
      null,
      0,
      randomUUID(),
    )
  ).id;
});
afterAll(async () => {
  await instance?.close();
});
it('rejects unpublished revisions and missing independent sensitive authority', async () => {
  await expect(
    assignments.create(coordinator.token, coordinator.csrf, client, definition, 'member', record),
  ).rejects.toMatchObject({ status: 422 });
  await definitions.publish(coordinator.token, coordinator.csrf, client, definition, 1);
  await expect(
    assignments.create(coordinator.token, coordinator.csrf, client, definition, 'member', record),
  ).rejects.toMatchObject({ status: 404 });
  expect((await assignments.choices(coordinator.token, client, definition)).members).toEqual([]);
  await expect(
    assignments.create(admin.token, admin.csrf, client, definition, 'member', record),
  ).rejects.toMatchObject({ status: 403 });
  const allocation = (
    await instance.db.pool.query(
      "SELECT id FROM coordinator_allocations WHERE member_membership_id=$1 AND kind='primary' AND ends_at IS NULL",
      [memberId],
    )
  ).rows[0].id;
  const actor = (await auth.context(admin.token)).user!;
  await instance.db.pool.query(
    "INSERT INTO client_sensitive_grants(id,organisation_id,environment,allocation_id,granted_by,reason) VALUES($1,$2,'test',$3,$4,$5)",
    [randomUUID(), client, allocation, actor.id, reason],
  );
});
it('assigns one pinned revision idempotently and exposes only scoped assignment metadata', async () => {
  const first = await assignments.create(
    coordinator.token,
    coordinator.csrf,
    client,
    definition,
    'member',
    record,
  );
  expect(
    await assignments.create(
      coordinator.token,
      coordinator.csrf,
      client,
      definition,
      'member',
      record,
    ),
  ).toEqual(first);
  const own = await assignments.list(member.token, client);
  expect(own).toMatchObject({ author: false, total: 1 });
  expect(own.assignments[0].id).toBe(first.id);
  expect(JSON.stringify(own)).not.toContain('answer_key');
  expect((await assignments.list(admin.token, client)).total).toBe(0);
  await expect(assignments.list(coordinator.token, other)).rejects.toMatchObject({ status: 403 });
  const actor = (await auth.context(member.token)).user!;
  expect(
    await instance.db.transaction((sql) => assignments.canReadMedia(sql, actor, client, media)),
  ).toBe(true);
  expect(
    await instance.db.transaction((sql) =>
      assignments.canReadMedia(sql, actor, client, randomUUID()),
    ),
  ).toBe(false);
  expect((await assignments.list(member.token, client, 99)).total).toBe(1);
  expect((await assignments.list(member.token, client, 99)).assignments).toEqual([]);
});
it('reconciles only the exact requirement and preserves other revisions, assessments and enrolments', async () => {
  const separate = randomUUID(),
    nextRevision = randomUUID();
  const taskIds = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  const anotherRecord = await enrol('Separate requirement record');
  for (const [id, sameFamily, title] of [
    [separate, false, 'Separate safety requirement'],
    [nextRevision, true, 'Assignment assessment revision two'],
  ] as const) {
    await instance.db.pool.query(
      `INSERT INTO assessment_definitions(id,organisation_id,environment,family_id,revision,actor_id,title,status,questions,rubric,answer_key)
        SELECT $1,organisation_id,environment,CASE WHEN $2 THEN family_id ELSE $1::uuid END,CASE WHEN $2 THEN 2 ELSE 1 END,actor_id,$3,'published',questions,rubric,answer_key FROM assessment_definitions WHERE id=$4`,
      [id, sameFamily, title, definition],
    );
  }
  for (const [i, required, enrolment] of [
    [0, definition, record],
    [1, separate, record],
    [2, nextRevision, record],
    [3, definition, anotherRecord.id],
  ] as const) {
    await instance.db.pool.query(
      `INSERT INTO coordinator_work_items(id,organisation_id,environment,enrolment_id,kind,due_at,definition_id)
        VALUES($1,$2,'test',$3,'assign_assessment',now()-interval '1 day',$4)`,
      [taskIds[i], client, enrolment, required],
    );
    if (i === 0) {
      const roster = await enrolments.coordinatorLearners(coordinator.token, client, {}, memberId);
      expect(roster.rows[0].plans.find((p) => p.id === record)?.task).toBeNull();
    }
  }
  for (const status of [
    'approved',
    'rejected',
    'assigned',
    'draft',
    'submitted',
    'queued',
    'review_pending',
    'technical_failure',
  ]) {
    await instance.db.pool.query(
      'UPDATE assessment_assignments SET status=$1 WHERE definition_id=$2 AND enrolment_id=$3',
      [status, definition, record],
    );
    const overview = await enrolments.coordinatorOverview(coordinator.token, client);
    expect(overview.attention.map((t) => t.id)).not.toContain(taskIds[0]);
    expect(overview.attention.map((t) => t.id)).toEqual(expect.arrayContaining(taskIds.slice(1)));
    expect(overview.waiting).toBe(3);
    expect(overview.attention.find((t) => t.id === taskIds[1])).toMatchObject({
      assessment_title: 'Separate safety requirement',
      revision: 1,
    });
  }
  const pinned = await assignments.choices(coordinator.token, client, undefined, taskIds[2]);
  expect(pinned.definition).toMatchObject({ id: nextRevision, revision: 2 });
  await expect(
    assignments.choices(coordinator.token, client, definition, taskIds[2]),
  ).rejects.toMatchObject({ code: 'assignment_requirement_mismatch' });
  await expect(
    assignments.create(
      coordinator.token,
      coordinator.csrf,
      client,
      definition,
      'member',
      record,
      taskIds[2],
    ),
  ).rejects.toMatchObject({ code: 'assignment_requirement_mismatch' });
  expect(
    (await assignments.choices(coordinator.token, client, undefined, taskIds[0]))
      .existingAssignment,
  ).not.toBeNull();
  await assignments.create(
    coordinator.token,
    coordinator.csrf,
    client,
    nextRevision,
    'member',
    record,
    taskIds[2],
  );
  expect(
    (await enrolments.coordinatorOverview(coordinator.token, client)).attention.map((t) => t.id),
  ).not.toContain(taskIds[2]);
  expect(
    (
      await instance.db.pool.query(
        'SELECT definition_id FROM assessment_assignments WHERE enrolment_id=$1 ORDER BY definition_id',
        [record],
      )
    ).rows.map((r) => r.definition_id),
  ).toEqual(expect.arrayContaining([definition, nextRevision]));
});

it('keeps unspecified requirements explicit until confirmed and derives complete counts from reconciled tasks', async () => {
  const task = randomUUID();
  await instance.db.pool.query(
    `INSERT INTO coordinator_work_items(id,organisation_id,environment,enrolment_id,kind,due_at)
    VALUES($1,$2,'test',$3,'assign_assessment',now()-interval '1 day')`,
    [task, client, record],
  );
  await instance.db.pool.query(
    "UPDATE assessment_assignments SET status='approved' WHERE definition_id=$1 AND enrolment_id=$2",
    [definition, record],
  );
  for (let i = 0; i < 5; i++)
    await instance.db.pool.query(
      `INSERT INTO coordinator_work_items(id,organisation_id,environment,enrolment_id,kind,due_at)
    VALUES($1,$2,'test',$3,'check_evidence',now()+$4::int*interval '1 day')`,
      [randomUUID(), client, record, i === 0 ? 1 : -1],
    );
  const overview = await enrolments.coordinatorOverview(coordinator.token, client);
  const all = [...overview.attention, ...overview.upcoming];
  expect(overview.attention.length).toBeGreaterThan(4);
  expect(overview.waiting).toBe(all.filter((t) => t.kind === 'assign_assessment').length);
  expect(overview.unresolved).toBe(all.filter((t) => t.kind === 'review_requirement').length);
  expect(overview.needing).toBe(
    new Set(overview.attention.map((t) => t.member_membership_id)).size,
  );
  expect(overview.due).toBe(all.filter((t) => t.soon).length);
  expect(overview.attention.find((t) => t.id === task)).toMatchObject({
    kind: 'review_requirement',
    assessment_title: null,
  });
  const options = await assignments.choices(coordinator.token, client, definition, task);
  expect(options.existingAssignment).toMatchObject({ status: 'approved' });
  expect(
    (
      await instance.db.pool.query('SELECT definition_id FROM coordinator_work_items WHERE id=$1', [
        task,
      ])
    ).rows[0].definition_id,
  ).toBeNull();
  const count = (await assignments.list(member.token, client)).total;
  await assignments.create(
    coordinator.token,
    coordinator.csrf,
    client,
    definition,
    'member',
    record,
    task,
  );
  expect((await assignments.list(member.token, client)).total).toBe(count);
  expect(
    (await enrolments.coordinatorOverview(coordinator.token, client)).attention.map((t) => t.id),
  ).not.toContain(task);
  expect(
    (
      await instance.db.pool.query('SELECT definition_id FROM coordinator_work_items WHERE id=$1', [
        task,
      ])
    ).rows[0].definition_id,
  ).toBe(definition);
  expect(
    (
      await instance.db.pool.query(
        'SELECT status FROM assessment_assignments WHERE definition_id=$1 AND enrolment_id=$2',
        [definition, record],
      )
    ).rows[0].status,
  ).toBe('approved');
  expect(
    (await assignments.choices(coordinator.token, client, undefined, task)).existingAssignment,
  ).toMatchObject({ status: 'approved' });
});

it('replays a committed task assignment after its response is lost without duplicate writes', async () => {
  const target = (await enrol('Lost response replay')).id;
  const task = randomUUID();
  await instance.db.pool.query(
    `INSERT INTO coordinator_work_items(id,organisation_id,environment,enrolment_id,kind,due_at)
     VALUES($1,$2,'test',$3,'assign_assessment',now())`,
    [task, client, target],
  );
  const submit = () =>
    assignments.create(
      coordinator.token,
      coordinator.csrf,
      client,
      definition,
      'member',
      target,
      task,
    );
  // Commit succeeds, but the caller receives no result.
  await submit();
  const stored = (
    await instance.db.pool.query(
      'SELECT id FROM assessment_assignments WHERE enrolment_id=$1 AND definition_id=$2',
      [target, definition],
    )
  ).rows[0];
  expect(await submit()).toEqual({ id: stored.id, mode: 'member' });
  expect(
    (
      await instance.db.pool.query(
        "SELECT count(*)::int count FROM audit_events WHERE target_id=$1 AND action='assessment.assigned'",
        [stored.id],
      )
    ).rows[0].count,
  ).toBe(1);
  expect(
    (
      await instance.db.pool.query(
        'SELECT count(*)::int count FROM learning_notifications WHERE enrolment_id=$1 AND event_key=$2',
        [target, 'assessment:' + stored.id],
      )
    ).rows[0].count,
  ).toBe(1);
  expect(
    (await assignments.choices(coordinator.token, client, undefined, task)).existingAssignment,
  ).toMatchObject({ id: stored.id });
  expect(
    (
      await instance.db.pool.query(
        'SELECT count(*)::int count FROM assessment_assignments WHERE enrolment_id=$1',
        [target],
      )
    ).rows[0].count,
  ).toBe(1);
  await expect(
    assignments.create(
      coordinator.token,
      coordinator.csrf,
      client,
      randomUUID(),
      'member',
      target,
      task,
    ),
  ).rejects.toMatchObject({ code: 'assignment_requirement_mismatch' });
  await expect(
    assignments.create(
      coordinator.token,
      coordinator.csrf,
      client,
      definition,
      'member',
      record,
      task,
    ),
  ).rejects.toMatchObject({ code: 'assignment_context_mismatch' });
  await expect(
    assignments.create(member.token, member.csrf, client, definition, 'member', target, task),
  ).rejects.toMatchObject({ status: 403 });
  await expect(
    assignments.create(
      coordinator.token,
      coordinator.csrf,
      other,
      definition,
      'member',
      target,
      task,
    ),
  ).rejects.toMatchObject({ status: 403 });
  await instance.db.pool.query("UPDATE enrolments SET status='completed' WHERE id=$1", [target]);
  await expect(submit()).rejects.toMatchObject({ status: 404 });
});

it('rejects cross-client requirement references at the database boundary', async () => {
  const foreignDefinition = randomUUID();
  await instance.db.pool.query(
    `INSERT INTO assessment_definitions(id,organisation_id,environment,family_id,revision,actor_id,title,status,questions,rubric,answer_key)
    SELECT $1,$2,environment,$1,1,actor_id,'Other client requirement','published',questions,rubric,answer_key FROM assessment_definitions WHERE id=$3`,
    [foreignDefinition, other, definition],
  );
  await expect(
    instance.db.pool.query(
      `INSERT INTO coordinator_work_items(id,organisation_id,environment,enrolment_id,kind,due_at,definition_id)
    VALUES($1,$2,'test',$3,'assign_assessment',now(),$4)`,
      [randomUUID(), client, record, foreignDefinition],
    ),
  ).rejects.toMatchObject({ constraint: 'work_item_definition_scope' });
});

it('uses identical deadline state for rows and counts and omits completed tasks', async () => {
  await instance.db.pool.query("UPDATE enrolments SET timezone='America/Los_Angeles' WHERE id=$1", [
    record,
  ]);
  const ids = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  for (const [i, day, completed] of [
    [0, -1, false],
    [1, 0, false],
    [2, 1, false],
    [3, -1, true],
  ] as const) {
    await instance.db.pool.query(
      `INSERT INTO coordinator_work_items(id,organisation_id,environment,enrolment_id,kind,due_date,completed_at)
      SELECT $1,organisation_id,environment,id,'check_evidence',(now() AT TIME ZONE timezone)::date+$3::int,CASE WHEN $4 THEN now() END FROM enrolments WHERE id=$2`,
      [ids[i], record, day, completed],
    );
  }
  for (const [i, hours] of [
    [4, -1],
    [5, 1],
  ])
    await instance.db.pool.query(
      `INSERT INTO coordinator_work_items(id,organisation_id,environment,enrolment_id,kind,due_at)
    VALUES($1,$2,'test',$3,'check_evidence',now()+$4::int*interval '1 hour')`,
      [ids[i], client, record, hours],
    );
  const overview = await enrolments.coordinatorOverview(coordinator.token, client);
  const all = [...overview.attention, ...overview.upcoming];
  expect(overview.attention.map((t) => t.id)).toEqual(expect.arrayContaining([ids[0], ids[4]]));
  expect(overview.upcoming.map((t) => t.id)).toEqual(
    expect.arrayContaining([ids[1], ids[2], ids[5]]),
  );
  expect(all.map((t) => t.id)).not.toContain(ids[3]);
  expect(overview.attention.every((t) => t.overdue)).toBe(true);
  expect(overview.upcoming.every((t) => !t.overdue)).toBe(true);
  expect(overview.needing).toBe(
    new Set(all.filter((t) => t.overdue).map((t) => t.member_membership_id)).size,
  );
  expect(overview.due).toBe(all.filter((t) => t.soon).length);
  expect(all.find((t) => t.id === ids[1])).toMatchObject({
    timezone: 'America/Los_Angeles',
    overdue: false,
    soon: true,
  });
  expect(typeof all.find((t) => t.id === ids[1])?.due_date).toBe('string');
  await expect(
    instance.db.pool.query(
      `INSERT INTO coordinator_work_items(id,organisation_id,environment,enrolment_id,kind,due_at,due_date)
    VALUES($1,$2,'test',$3,'check_evidence',now(),CURRENT_DATE)`,
      [randomUUID(), client, record],
    ),
  ).rejects.toMatchObject({ constraint: 'work_item_one_deadline' });
});
