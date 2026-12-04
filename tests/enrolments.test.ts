import { beforeAll, afterAll, it, expect, vi } from 'vitest';
import { randomBytes, randomUUID } from 'node:crypto';
import { testDatabase } from './helpers.js';
import { Auth } from '../packages/domain/src/auth.js';
import { Tenancy } from '../packages/domain/src/tenancy.js';
import { Enrolments } from '../packages/domain/src/enrolments.js';
let instance: Awaited<ReturnType<typeof testDatabase>>,
  auth: Auth,
  tenancy: Tenancy,
  enrolments: Enrolments;
let admin: { token: string; csrf: string },
  coordinator: { token: string; csrf: string },
  member: { token: string; csrf: string };
let client: string,
  other: string,
  memberId: string,
  reviewerId: string,
  backupId: string,
  team: string,
  record: string;
const reason = 'Create a scoped training record';
beforeAll(async () => {
  instance = await testDatabase({ port: 55489 });
  auth = new Auth(instance.db, randomBytes(32));
  tenancy = new Tenancy(auth);
  enrolments = new Enrolments(auth);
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
      'SELECT cm.id,u.email FROM client_memberships cm JOIN users u ON u.id=cm.user_id WHERE cm.organisation_id=$1',
      [client],
    )
  ).rows;
  memberId = rows.find((r) => r.email === 'demo.1.3@example.invalid').id;
  reviewerId = rows.find((r) => r.email === 'demo.1.2@example.invalid').id;
  backupId = rows.find((r) => r.email === 'demo.1.1@example.invalid').id;
  team = (await instance.db.pool.query('SELECT id FROM groups WHERE organisation_id=$1', [client]))
    .rows[0].id;
});
afterAll(async () => {
  await instance?.close();
});
const input = () => ({
  memberId,
  coordinatorId: reviewerId,
  groupId: team,
  title: 'Safe operating practice',
  reason,
});
it('requires selected-client administration and valid member/team authority', async () => {
  await expect(
    enrolments.create(coordinator.token, coordinator.csrf, client, input()),
  ).rejects.toMatchObject({ status: 403 });
  await expect(enrolments.create(admin.token, admin.csrf, other, input())).rejects.toMatchObject({
    status: 403,
  });
  await expect(
    enrolments.create(admin.token, admin.csrf, client, { ...input(), coordinatorId: memberId }),
  ).rejects.toMatchObject({ status: 422 });
  await expect(
    enrolments.create(admin.token, admin.csrf, client, { ...input(), groupId: randomUUID() }),
  ).rejects.toMatchObject({ status: 422 });
  expect(
    (await enrolments.choices(admin.token, client)).members.some((m) => m.id === memberId),
  ).toBe(true);
  await expect(enrolments.choices(member.token, client)).rejects.toMatchObject({ status: 403 });
});
it('creates onboarding records without granting sensitive access or training access to administrators', async () => {
  const saved = await enrolments.create(admin.token, admin.csrf, client, input());
  record = saved.id;
  expect(saved.status).toBe('onboarding');
  expect((await enrolments.list(admin.token, client)).total).toBe(0);
  const own = await enrolments.list(member.token, client);
  expect(own.records[0]).toMatchObject({ id: record, canDetails: true, canManage: false });
  const review = await enrolments.list(coordinator.token, client);
  expect(review.records[0]).toMatchObject({ id: record, canDetails: false, canManage: false });
  expect((await enrolments.list(member.token, client, 'missing')).total).toBe(0);
  expect((await enrolments.list(member.token, client, '', 99)).total).toBe(1);
  expect((await enrolments.list(member.token, client, '', 99)).records).toEqual([]);
});
it('requires explicit replacement of a different primary allocation', async () => {
  await expect(
    enrolments.create(admin.token, admin.csrf, client, { ...input(), coordinatorId: backupId }),
  ).rejects.toMatchObject({ status: 409 });
  expect(
    (await instance.db.pool.query('SELECT count(*)::int total FROM enrolments')).rows[0].total,
  ).toBe(1);
});
it('combines sensitive grants with primary and historical team authority for management', async () => {
  const allocation = (
    await instance.db.pool.query(
      "SELECT id FROM coordinator_allocations WHERE member_membership_id=$1 AND kind='primary' AND ends_at IS NULL",
      [memberId],
    )
  ).rows[0].id;
  await instance.db.pool.query(
    `INSERT INTO coordinator_work_items (id,organisation_id,environment,enrolment_id,kind,due_at)
     VALUES ($1,$2,'test',$3,'assign_assessment',now()-interval '1 day'),
            ($4,$2,'test',$3,'check_evidence',now()+interval '1 day')`,
    [randomUUID(), client, record, randomUUID()],
  );
  expect(await enrolments.coordinatorOverview(coordinator.token, client)).toMatchObject({
    waiting: 0,
    needing: 0,
    due: 0,
    attention: [],
    upcoming: [],
  });
  expect(
    (await enrolments.coordinatorPlans(coordinator.token, client, '', '', 1)).records.find(
      (r) => r.id === record,
    ),
  ).toMatchObject({ private: true, coordinator: null });
  const beforeGrant = await enrolments.coordinatorLearners(coordinator.token, client, {}, memberId);
  expect(beforeGrant.rows[0].plans.find((p) => p.id === record)).toMatchObject({
    restricted: true,
    team: null,
    task: null,
  });
  const actor = (await auth.context(admin.token)).user!;
  await instance.db.pool.query(
    "INSERT INTO client_sensitive_grants(id,organisation_id,environment,allocation_id,granted_by,reason) VALUES($1,$2,'test',$3,$4,$5)",
    [randomUUID(), client, allocation, actor.id, reason],
  );
  expect(await enrolments.coordinatorOverview(coordinator.token, client)).toMatchObject({
    waiting: 0,
    unresolved: 1,
    needing: 1,
    due: 1,
    attention: [{ enrolment: record }],
    upcoming: [{ enrolment: record }],
  });
  expect((await enrolments.list(coordinator.token, client)).records[0]).toMatchObject({
    canDetails: true,
    canManage: true,
  });
  await instance.db.pool.query(
    'UPDATE client_team_memberships SET ends_at=now() WHERE client_membership_id=$1 AND group_id=$2 AND ends_at IS NULL',
    [memberId, team],
  );
  expect((await enrolments.list(coordinator.token, client)).total).toBe(0);
  await instance.db.pool.query(
    "INSERT INTO client_team_memberships(id,organisation_id,environment,client_membership_id,group_id) VALUES($1,$2,'test',$3,$4)",
    [randomUUID(), client, memberId, team],
  );
  expect((await enrolments.list(coordinator.token, client)).total).toBe(0);
  expect(
    (
      await enrolments.coordinatorLearners(coordinator.token, client, {}, memberId)
    ).rows[0].plans.map((p) => p.id),
  ).not.toContain(record);
  expect(
    (await enrolments.coordinatorPlans(coordinator.token, client, '', '', 1)).records.map(
      (r) => r.id,
    ),
  ).not.toContain(record);
  expect((await enrolments.list(member.token, client)).total).toBe(1);
});

it('does not restore historical teamless records through a replacement allocation', async () => {
  const created = await enrolments.create(admin.token, admin.csrf, client, {
    ...input(),
    groupId: null,
    title: 'Historical teamless record',
  });
  expect(
    (await enrolments.list(coordinator.token, client)).records.some((r) => r.id === created.id),
  ).toBe(true);
  const old = (
    await instance.db.pool.query(
      "UPDATE coordinator_allocations SET ends_at=now() WHERE member_membership_id=$1 AND kind='primary' AND ends_at IS NULL RETURNING *",
      [memberId],
    )
  ).rows[0];
  await instance.db.pool.query(
    "INSERT INTO coordinator_allocations(id,organisation_id,environment,member_membership_id,coordinator_membership_id,kind,assigned_by,reason) VALUES($1,$2,'test',$3,$4,'primary',$5,$6)",
    [randomUUID(), client, memberId, reviewerId, old.assigned_by, reason],
  );
  expect(
    (await enrolments.list(coordinator.token, client)).records.some((r) => r.id === created.id),
  ).toBe(false);
  expect(
    (await enrolments.list(member.token, client)).records.some((r) => r.id === created.id),
  ).toBe(true);
});
it('limits coordinator overview to the authenticated selected workspace', async () => {
  expect(await enrolments.coordinatorOverview(coordinator.token, client)).toMatchObject({
    learners: 7,
    active: 0,
    assigned: 0,
    due: 0,
  });
  await expect(enrolments.coordinatorOverview(member.token, client)).rejects.toMatchObject({
    status: 403,
  });
  await expect(enrolments.coordinatorOverview(coordinator.token, other)).rejects.toMatchObject({
    status: 403,
  });
  await expect(enrolments.coordinatorOverview('', client)).rejects.toThrow();
});

it('scopes learner list, search and detail to current coordinator allocations', async () => {
  const list = await enrolments.coordinatorLearners(coordinator.token, client, {});
  expect(list.total).toBe(7);
  const first = list.rows[0];
  expect(
    (await enrolments.coordinatorLearners(coordinator.token, client, {}, first.id)).rows,
  ).toEqual([first]);
  expect(
    (await enrolments.coordinatorLearners(coordinator.token, client, { search: 'no such learner' }))
      .total,
  ).toBe(0);
  await expect(enrolments.coordinatorLearners(member.token, client, {})).rejects.toMatchObject({
    status: 403,
  });
  await expect(enrolments.coordinatorLearners(coordinator.token, other, {})).rejects.toMatchObject({
    status: 403,
  });
});

it('requires team and stage on one visible plan and batches the roster read', async () => {
  const db = instance.db;
  const secondTeam = randomUUID();
  await db.pool.query(
    "INSERT INTO groups(id,organisation_id,environment,name,kind) VALUES($1,$2,'test','Regression Team B','team')",
    [secondTeam, client],
  );
  await db.pool.query(
    "INSERT INTO client_team_memberships(id,organisation_id,environment,group_id,client_membership_id) VALUES(gen_random_uuid(),$1,'test',$2,$3)",
    [client, secondTeam, memberId],
  );
  await db.pool.query(
    `INSERT INTO role_assignments(id,user_id,role,organisation_id,environment,client_membership_id,group_id,scope_type,scope_key,granted_by,reason)
    SELECT gen_random_uuid(),user_id,'coordinator',$1,'test',id,$2,'team','team:'||$2::uuid::text,user_id,'Regression fixture' FROM client_memberships WHERE id=$3`,
    [client, secondTeam, reviewerId],
  );
  await db.pool.query(
    `INSERT INTO client_sensitive_grants(id,organisation_id,environment,allocation_id,granted_by,reason)
    SELECT gen_random_uuid(),organisation_id,environment,id,assigned_by,'Regression fixture' FROM coordinator_allocations WHERE member_membership_id=$1 AND coordinator_membership_id=$2 AND ends_at IS NULL`,
    [memberId, reviewerId],
  );
  for (const [group, status] of [
    [team, 'onboarding'],
    [secondTeam, 'active'],
  ]) {
    await db.pool.query(
      `INSERT INTO enrolments(id,organisation_id,environment,member_id,member_membership_id,coordinator_id,group_id,title,status)
      SELECT gen_random_uuid(),organisation_id,environment,member_id,member_membership_id,coordinator_id,$2,'Filter regression',$3 FROM enrolments WHERE id=$1`,
      [record, group, status],
    );
  }
  const teamA = (await db.pool.query('SELECT name FROM groups WHERE id=$1', [team])).rows[0].name;
  const list = (filters: Parameters<Enrolments['coordinatorLearners']>[2]) =>
    enrolments.coordinatorLearners(coordinator.token, client, filters);
  expect((await list({ team: teamA, stage: 'active' })).rows.map((r) => r.id)).not.toContain(
    memberId,
  );
  expect(
    (await list({ team: 'Regression Team B', stage: 'active' })).rows.map((r) => r.id),
  ).toContain(memberId);
  const original = db.transaction.bind(db);
  let statements = 0;
  const instrumentation = vi.spyOn(db, 'transaction').mockImplementation((work) =>
    original((sql) =>
      work({
        query: (text, values) => {
          statements++;
          return sql.query(text, values);
        },
      }),
    ),
  );
  try {
    const one = await list({ search: 'Demo Member 1.3' });
    expect(one.total).toBe(1);
    const singleCount = statements;
    statements = 0;
    const all = await list({});
    expect(all.total).toBeGreaterThan(one.total);
    expect(statements).toBe(singleCount);
    expect(statements).toBeLessThanOrEqual(12);
    statements = 0;
    const active = await enrolments.coordinatorPlans(coordinator.token, client, '', 'active', 1);
    expect(active.records.some((r) => r.status === 'active' && r.coordinator)).toBe(true);
    const filteredCount = statements;
    statements = 0;
    const plans = await enrolments.coordinatorPlans(coordinator.token, client, '', '', 1);
    expect(plans.total).toBeGreaterThan(active.total);
    expect(statements).toBe(filteredCount);
    expect(statements).toBeLessThanOrEqual(12);
  } finally {
    instrumentation.mockRestore();
  }
});

it('includes personal plans for a dual-role coordinator and paginates after stage filtering', async () => {
  const db = instance.db;
  await db.pool.query(
    `INSERT INTO role_assignments(id,user_id,role,organisation_id,environment,client_membership_id,scope_type,scope_key,granted_by,reason)
 SELECT gen_random_uuid(),user_id,'coordinator',organisation_id,environment,id,'client','client:'||organisation_id::text,user_id,'Dual role fixture' FROM client_memberships WHERE id=$1`,
    [memberId],
  );
  await db.pool.query(
    `INSERT INTO enrolments(id,organisation_id,environment,member_id,member_membership_id,coordinator_id,title,status)
 SELECT gen_random_uuid(),organisation_id,environment,member_id,member_membership_id,coordinator_id,'Page fixture '||n,'active'
 FROM enrolments CROSS JOIN generate_series(1,21) AS n WHERE id=$1`,
    [record],
  );
  const page = await enrolments.coordinatorPlans(member.token, client, 'Page fixture', 'active', 2);
  expect(page.total).toBe(21);
  expect(page.records).toHaveLength(1);
  expect(page.records[0].private).toBe(false);
  const beyond = await enrolments.coordinatorPlans(
    member.token,
    client,
    'Page fixture',
    'active',
    3,
  );
  expect(beyond).toMatchObject({ total: 21, records: [], stages: ['active'] });
  await expect(enrolments.coordinatorPlans(member.token, other, '', '', 1)).rejects.toMatchObject({
    status: 403,
  });
});
