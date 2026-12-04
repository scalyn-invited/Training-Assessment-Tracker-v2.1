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
  instance = await testDatabase();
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
it('preserves task learner context without assigning and rejects stale or unauthorised context', async () => {
  const task = randomUUID();
  await instance.db.pool.query(
    `INSERT INTO coordinator_work_items(id,organisation_id,environment,enrolment_id,kind,due_at)
    VALUES($1,$2,'test',$3,'assign_assessment',now())`,
    [task, client, record],
  );
  const count = async () =>
    (await instance.db.pool.query('SELECT id FROM assessment_assignments')).rowCount;
  const before = await count();
  await instance.db.pool.query(
    'UPDATE client_sensitive_grants SET ends_at=now() WHERE organisation_id=$1',
    [client],
  );
  await expect(
    assignments.choices(coordinator.token, client, undefined, task),
  ).rejects.toMatchObject({ status: 404 });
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
  ).rejects.toMatchObject({ status: 404 });
  await instance.db.pool.query(
    'UPDATE client_sensitive_grants SET ends_at=NULL WHERE organisation_id=$1',
    [client],
  );
  const chooser = await assignments.choices(coordinator.token, client, undefined, task);
  expect(chooser).toMatchObject({
    definition: null,
    members: [{ id: record, name: 'Demo Member 1.3' }],
  });
  expect(chooser.definitions).toEqual(
    expect.arrayContaining([expect.objectContaining({ id: definition })]),
  );
  expect((await assignments.choices(coordinator.token, client, definition, task)).members).toEqual(
    chooser.members,
  );
  await expect(assignments.choices(member.token, client, undefined, task)).rejects.toMatchObject({
    status: 403,
  });
  await expect(
    assignments.choices(coordinator.token, other, undefined, task),
  ).rejects.toMatchObject({ status: 403 });
  await expect(
    assignments.choices(coordinator.token, client, undefined, randomUUID()),
  ).rejects.toMatchObject({ status: 404 });
  for (const [mode, target] of [
    ['member', randomUUID()],
    ['team', team],
  ] as const) {
    await expect(
      assignments.create(
        coordinator.token,
        coordinator.csrf,
        client,
        definition,
        mode,
        target,
        task,
      ),
    ).rejects.toMatchObject({ code: 'assignment_context_mismatch' });
  }
  await instance.db.pool.query(
    "UPDATE coordinator_work_items SET kind='check_evidence' WHERE id=$1",
    [task],
  );
  await expect(
    assignments.choices(coordinator.token, client, definition, task),
  ).rejects.toMatchObject({ status: 404 });
  await instance.db.pool.query(
    "UPDATE coordinator_work_items SET kind='assign_assessment', completed_at=now() WHERE id=$1",
    [task],
  );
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
  ).rejects.toMatchObject({ status: 404 });
  await instance.db.pool.query('UPDATE coordinator_work_items SET completed_at=NULL WHERE id=$1', [
    task,
  ]);
  await instance.db.pool.query("UPDATE enrolments SET status='completed' WHERE id=$1", [record]);
  await expect(
    assignments.choices(coordinator.token, client, definition, task),
  ).rejects.toMatchObject({ status: 404 });
  await instance.db.pool.query("UPDATE enrolments SET status='onboarding' WHERE id=$1", [record]);
  expect(await count()).toBe(before);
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
it('filters authorised assignments before pagination with literal title search and validated status', async () => {
  const ids: string[] = [];
  try {
    // Isolated listing fixtures: 21 matching rows plus the existing nonmatching assignment.
    for (let i = 0; i < 21; i++) {
      const id = randomUUID();
      ids.push(id);
      await instance.db.pool.query(
        `INSERT INTO assessment_definitions(id,organisation_id,environment,family_id,revision,actor_id,title,status,questions,rubric,answer_key)
         SELECT $1,organisation_id,environment,$1,1,actor_id,$2,'draft',questions,rubric,answer_key FROM assessment_definitions WHERE id=$3`,
        [id, i === 20 ? 'Filter target 100%_literal' : 'Filter target ' + i, definition],
      );
      await instance.db.pool.query(
        `INSERT INTO assessment_assignments(id,organisation_id,environment,definition_id,enrolment_id,actor_id,status)
         VALUES($1,$2,'test',$3,$4,$5,'approved')`,
        [randomUUID(), client, id, record, coordinatorUser],
      );
    }
    const filters = { search: '  FILTER TARGET  ', status: 'approved' };
    const first = await assignments.list(member.token, client, 1, filters);
    const second = await assignments.list(member.token, client, 2, filters);
    expect(first.total).toBe(21);
    expect(first.assignments).toHaveLength(20);
    expect(second.assignments).toHaveLength(1);
    expect(new Set([...first.assignments, ...second.assignments].map((row) => row.id)).size).toBe(
      21,
    );
    expect((await assignments.list(member.token, client, 1, { search: '%_literal' })).total).toBe(
      1,
    );
    expect(
      (await assignments.list(member.token, client, 1, { ...filters, status: 'assigned' })).total,
    ).toBe(0);
    expect((await assignments.list(admin.token, client, 1, filters)).total).toBe(0);
    await expect(assignments.list(member.token, other, 1, filters)).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      assignments.list(member.token, client, 1, { status: 'unknown' }),
    ).rejects.toMatchObject({ status: 422 });
    await expect(
      assignments.list(member.token, client, 1, { search: 'a'.repeat(201) }),
    ).rejects.toMatchObject({ status: 422 });
  } finally {
    await instance.db.pool.query(
      'DELETE FROM assessment_assignments WHERE definition_id=ANY($1::uuid[])',
      [ids],
    );
    await instance.db.pool.query('DELETE FROM assessment_definitions WHERE id=ANY($1::uuid[])', [
      ids,
    ]);
  }
});
it('pins team rules, includes future eligible records and does not replace individual assignments', async () => {
  rule = (
    await assignments.create(coordinator.token, coordinator.csrf, client, definition, 'team', team)
  ).id;
  expect((await assignments.choices(coordinator.token, client, definition)).rules[0]).toMatchObject(
    { id: rule, active: true },
  );
  expect(
    (
      await instance.db.pool.query(
        'SELECT team_rule_id FROM assessment_assignments WHERE enrolment_id=$1',
        [record],
      )
    ).rows[0].team_rule_id,
  ).toBeNull();
  const later = await enrol('Later programme');
  await assignments.recover();
  expect(
    (
      await instance.db.pool.query(
        'SELECT definition_id,team_rule_id FROM assessment_assignments WHERE enrolment_id=$1',
        [later.id],
      )
    ).rows[0],
  ).toMatchObject({ definition_id: definition, team_rule_id: rule });
  await assignments.recover();
  expect(
    (await instance.db.pool.query('SELECT count(*)::int total FROM assessment_assignments')).rows[0]
      .total,
  ).toBe(2);
});
it('QA D08 published-copy creation preserves old individual and team pins', async () => {
  const source = await definitions.get(coordinator.token, client, definition);
  const before = (
    await instance.db.pool.query(
      'SELECT id,definition_id,team_rule_id FROM assessment_assignments ORDER BY id',
    )
  ).rows;
  const rules = (
    await instance.db.pool.query('SELECT id,definition_id FROM assessment_team_rules ORDER BY id')
  ).rows;
  const copy = await definitions.save(
    coordinator.token,
    coordinator.csrf,
    client,
    {
      title: 'Synthetic revised assessment',
      questions: source.questions,
      sections: source.sections,
      answer_key: source.answer_key,
      rubric: source.rubric,
    },
    definition,
    source.version,
    randomUUID(),
  );
  expect(copy.id).not.toBe(definition);
  expect(await definitions.get(coordinator.token, client, copy.id)).toMatchObject({
    status: 'draft',
    revision: source.revision + 1,
    family_id: source.family_id,
  });
  expect(await definitions.get(coordinator.token, client, definition)).toEqual(source);
  expect(
    (
      await instance.db.pool.query(
        'SELECT id,definition_id,team_rule_id FROM assessment_assignments ORDER BY id',
      )
    ).rows,
  ).toEqual(before);
  expect(
    (await instance.db.pool.query('SELECT id,definition_id FROM assessment_team_rules ORDER BY id'))
      .rows,
  ).toEqual(rules);
});
it('stops future assignments without deleting work and resumes only explicitly', async () => {
  await assignments.change(coordinator.token, coordinator.csrf, client, rule, 1, 'stop');
  const later = await enrol('Stopped-rule programme');
  await assignments.recover();
  expect(
    (
      await instance.db.pool.query('SELECT id FROM assessment_assignments WHERE enrolment_id=$1', [
        later.id,
      ])
    ).rowCount,
  ).toBe(0);
  await expect(
    assignments.create(coordinator.token, coordinator.csrf, client, definition, 'team', team),
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    assignments.change(coordinator.token, coordinator.csrf, client, rule, 1, 'resume'),
  ).rejects.toMatchObject({ status: 409 });
  await assignments.change(coordinator.token, coordinator.csrf, client, rule, 2, 'resume');
  expect(
    (
      await instance.db.pool.query('SELECT id FROM assessment_assignments WHERE enrolment_id=$1', [
        later.id,
      ])
    ).rowCount,
  ).toBe(1);
});
it('blocks future processing when the rule creator loses current authority', async () => {
  const later = await enrol('Revoked-rule programme');
  await instance.db.pool.query(
    "UPDATE role_assignments SET ends_at=now() WHERE user_id=$1 AND organisation_id=$2 AND role='coordinator'",
    [coordinatorUser, client],
  );
  await assignments.recover();
  expect(
    (
      await instance.db.pool.query('SELECT id FROM assessment_assignments WHERE enrolment_id=$1', [
        later.id,
      ])
    ).rowCount,
  ).toBe(0);
  expect(
    (await instance.db.pool.query('SELECT result FROM assessment_team_rules WHERE id=$1', [rule]))
      .rows[0].result,
  ).toContain('Blocked:');
  expect((await assignments.list(member.token, client)).total).toBe(3);
  expect((await assignments.list(coordinator.token, client)).total).toBe(0);
});
