import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { randomBytes, randomUUID } from 'node:crypto';
import { Auth } from '../packages/domain/src/auth.js';
import { digest } from '../packages/domain/src/crypto.js';
import { testDatabase } from './helpers.js';

describe('development user switching', () => {
  let instance: Awaited<ReturnType<typeof testDatabase>>, auth: Auth;
  let session: { token: string; csrf: string }, adminId: string, targetId: string;
  const password = 'Development switch administrator passphrase';
  beforeAll(async () => {
    instance = await testDatabase();
    auth = new Auth(instance.db, randomBytes(32));
    const guest = await auth.context();
    await auth.setup(guest.token!, guest.csrf, {
      name: 'Switch administrator',
      email: 'switch@example.invalid',
      password,
      demoPassword: 'Separate switch fixture password',
    });
    adminId = (
      await instance.db.pool.query("SELECT id FROM users WHERE email='switch@example.invalid'")
    ).rows[0].id;
    targetId = (
      await instance.db.pool.query("SELECT id FROM users WHERE email='demo.1.3@example.invalid'")
    ).rows[0].id;
  });
  beforeEach(async () => {
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('TRAINING_AUTH_MODE', 'local_password');
    vi.stubEnv('TRAINING_DEV_USER_SWITCH_ENABLED', 'true');
    vi.stubEnv('TRAINING_LOCAL_PRODUCTION', 'false');
    vi.stubEnv('TRAINING_ENVIRONMENT', 'test');
    await instance.db.pool.query('DELETE FROM auth_attempts');
    const guest = await auth.context();
    session = await auth.login(guest.token!, guest.csrf, 'switch@example.invalid', password);
  });
  afterEach(() => vi.unstubAllEnvs());
  afterAll(async () => {
    await instance?.close();
  });

  it('fails closed without explicit opt-in and in all production profiles', async () => {
    for (const [key, value] of [
      ['TRAINING_DEV_USER_SWITCH_ENABLED', 'false'],
      ['NODE_ENV', 'production'],
      ['NODE_ENV', ''],
      ['TRAINING_LOCAL_PRODUCTION', 'true'],
      ['TRAINING_ENVIRONMENT', 'production'],
    ]) {
      const previous = process.env[key];
      process.env[key] = value;
      await expect(auth.devUsers(session.token)).rejects.toMatchObject({ status: 404 });
      await expect(auth.devSwitchUser(session.token, session.csrf, targetId)).rejects.toMatchObject(
        { status: 404 },
      );
      process.env[key] = previous;
    }
  });
  it('requires authentication and CSRF; rejects unknown and current targets without revoking the actor', async () => {
    const guest = await auth.context();
    await expect(auth.devUsers(guest.token!)).rejects.toMatchObject({ status: 401 });
    await expect(auth.devSwitchUser(session.token, 'wrong', targetId)).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      auth.devSwitchUser(session.token, session.csrf, randomUUID()),
    ).rejects.toMatchObject({ status: 409 });
    await expect(auth.devSwitchUser(session.token, session.csrf, adminId)).rejects.toMatchObject({
      status: 409,
    });
    expect((await auth.context(session.token)).user?.id).toBe(adminId);
  });
  it('searches and paginates safe summaries with actual memberships', async () => {
    const first = await auth.devUsers(session.token);
    expect(first.users).toHaveLength(20);
    expect(first.total).toBe(31);
    const next = await auth.devUsers(session.token, '', 2);
    expect(next.users).toHaveLength(11);
    expect(new Set([...first.users, ...next.users].map((u) => u.id)).size).toBe(31);
    const found = await auth.devUsers(session.token, 'demo.1.3@');
    expect(found.users).toHaveLength(1);
    expect(found.users[0].memberships[0].name).toBe('Demo Client 1');
    expect(found.users[0]).not.toHaveProperty('password_hash');
    expect((await auth.devUsers(session.token, 'no-match')).total).toBe(0);
  });
  it('filters actual roles before pagination and combines them with search', async () => {
    expect(
      (await auth.devUsers(session.token, '', 1, 'global_admin')).users.map((u) => u.id),
    ).toEqual([adminId]);
    expect((await auth.devUsers(session.token, '', 1, 'client_admin')).total).toBe(3);
    expect((await auth.devUsers(session.token, '', 1, 'coordinator')).total).toBe(6);
    const learners = await auth.devUsers(session.token, '', 1, 'member');
    expect(learners.total).toBe(21);
    expect(learners.users).toHaveLength(20);
    expect((await auth.devUsers(session.token, '', 2, 'member')).users).toHaveLength(1);
    expect((await auth.devUsers(session.token, 'demo.1.3@', 1, 'member')).users[0].id).toBe(
      targetId,
    );
    expect((await auth.devUsers(session.token, 'demo.1.3@', 1, 'coordinator')).total).toBe(0);
    await instance.db.pool.query(
      "UPDATE role_assignments SET ends_at=now() WHERE user_id=$1 AND role='member'",
      [targetId],
    );
    try {
      expect((await auth.devUsers(session.token, 'demo.1.3@', 1, 'member')).total).toBe(0);
    } finally {
      await instance.db.pool.query(
        "UPDATE role_assignments SET ends_at=NULL WHERE user_id=$1 AND role='member'",
        [targetId],
      );
    }
    const client = (
      await instance.db.pool.query(
        'SELECT organisation_id FROM client_memberships WHERE user_id=$1 LIMIT 1',
        [targetId],
      )
    ).rows[0].organisation_id;
    await instance.db.pool.query(
      "UPDATE platform_client_states SET suspended=true WHERE organisation_id=$1 AND environment='test'",
      [client],
    );
    try {
      expect((await auth.devUsers(session.token, 'demo.1.3@', 1, 'member')).total).toBe(0);
    } finally {
      await instance.db.pool.query(
        "UPDATE platform_client_states SET suspended=false WHERE organisation_id=$1 AND environment='test'",
        [client],
      );
    }
  });
  it('filters active client memberships and requires the chosen role in that same client', async () => {
    const all = await auth.devUsers(session.token);
    expect(all.clients).toHaveLength(3);
    const first = all.clients.find((client) => client.name === 'Demo Client 1')!.id;
    const second = all.clients.find((client) => client.name === 'Demo Client 2')!.id;
    expect((await auth.devUsers(session.token, '', 1, 'all', first)).total).toBe(10);
    expect((await auth.devUsers(session.token, '', 1, 'member', first)).total).toBe(7);
    expect((await auth.devUsers(session.token, 'demo.1.3@', 1, 'member', first)).users[0].id).toBe(
      targetId,
    );
    expect((await auth.devUsers(session.token, '', 1, 'global_admin', first)).total).toBe(0);
    expect((await auth.devUsers(session.token, '', 1, 'all', randomUUID())).total).toBe(0);
    const membership = randomUUID();
    await instance.db.pool.query(
      "INSERT INTO client_memberships(id,organisation_id,environment,user_id) VALUES($1,$2,'test',$3)",
      [membership, second, targetId],
    );
    try {
      expect((await auth.devUsers(session.token, 'demo.1.3@', 1, 'all', second)).total).toBe(1);
      expect((await auth.devUsers(session.token, 'demo.1.3@', 1, 'member', second)).total).toBe(0);
      await instance.db.pool.query(
        "UPDATE client_memberships SET status='ended',ended_at=now() WHERE id=$1",
        [membership],
      );
      expect((await auth.devUsers(session.token, 'demo.1.3@', 1, 'all', second)).total).toBe(0);
    } finally {
      await instance.db.pool.query('DELETE FROM client_memberships WHERE id=$1', [membership]);
    }
    await instance.db.pool.query(
      "UPDATE platform_client_states SET suspended=true WHERE organisation_id=$1 AND environment='test'",
      [first],
    );
    try {
      const filtered = await auth.devUsers(session.token, '', 1, 'all', first);
      expect(filtered.total).toBe(0);
      expect(filtered.clients.some((client) => client.id === first)).toBe(false);
    } finally {
      await instance.db.pool.query(
        "UPDATE platform_client_states SET suspended=false WHERE organisation_id=$1 AND environment='test'",
        [first],
      );
    }
  });
  it('excludes inactive team roles from filtering and labels consistently with session authority', async () => {
    const coordinator = (
      await instance.db.pool.query("SELECT * FROM users WHERE email='demo.1.2@example.invalid'")
    ).rows[0];
    const assignment = (
      await instance.db.pool.query(
        "SELECT * FROM role_assignments WHERE user_id=$1 AND scope_type='team' AND role='coordinator'",
        [coordinator.id],
      )
    ).rows[0];
    const clientId = assignment.organisation_id;
    const login = await auth.newSession(instance.db.pool, coordinator);
    await instance.db.pool.query('UPDATE sessions SET organisation_id=$1 WHERE token_hash=$2', [
      clientId,
      digest(login.token),
    ]);
    await instance.db.pool.query(
      "UPDATE role_assignments SET ends_at=now() WHERE user_id=$1 AND scope_type='client' AND role='coordinator'",
      [coordinator.id],
    );
    try {
      expect((await auth.context(login.token)).canCoordinate).toBe(true);
      expect(
        (await auth.devUsers(session.token, coordinator.email, 1, 'coordinator', clientId)).total,
      ).toBe(1);
      await instance.db.pool.query('UPDATE groups SET active=false WHERE id=$1', [
        assignment.group_id,
      ]);
      expect((await auth.context(login.token)).canCoordinate).toBe(false);
      expect
        .soft((await auth.devUsers(session.token, coordinator.email, 1, 'coordinator')).total)
        .toBe(0);
      expect
        .soft(
          (await auth.devUsers(session.token, coordinator.email, 1, 'coordinator', clientId)).total,
        )
        .toBe(0);
      const unfiltered = await auth.devUsers(session.token, coordinator.email, 1, 'all', clientId);
      expect(unfiltered.total).toBe(1);
      expect.soft(unfiltered.users[0].memberships[0].roles).not.toContain('coordinator');
      // The other coordinator retains a client-wide assignment despite the inactive team.
      const clientScoped = await auth.devUsers(
        session.token,
        'demo.1.1@',
        1,
        'coordinator',
        clientId,
      );
      expect(clientScoped.total).toBe(1);
      expect(clientScoped.users[0].memberships[0].roles).toContain('coordinator');
      await instance.db.pool.query('UPDATE groups SET active=true WHERE id=$1', [
        assignment.group_id,
      ]);
      const restored = await auth.devUsers(
        session.token,
        coordinator.email,
        1,
        'coordinator',
        clientId,
      );
      expect(restored.total).toBe(1);
      expect(restored.users[0].memberships[0].roles).toContain('coordinator');
      expect((await auth.context(login.token)).canCoordinate).toBe(true);
    } finally {
      await instance.db.pool.query('UPDATE groups SET active=true WHERE id=$1', [
        assignment.group_id,
      ]);
      await instance.db.pool.query(
        "UPDATE role_assignments SET ends_at=NULL WHERE user_id=$1 AND scope_type='client' AND role='coordinator'",
        [coordinator.id],
      );
    }
  });
  it('rotates session and CSRF, resets client and permits learner-to-admin switching with audit attribution', async () => {
    await instance.db.pool.query(
      'UPDATE sessions SET organisation_id=(SELECT organisation_id FROM client_memberships WHERE user_id=$1 LIMIT 1) WHERE token_hash=$2',
      [targetId, digest(session.token)],
    );
    // MFA stays configured but the development-only switch does not request its code.
    await instance.db.pool.query('INSERT INTO user_mfa(user_id,enabled) VALUES($1,true)', [
      targetId,
    ]);
    const switched = await auth.devSwitchUser(session.token, session.csrf, targetId);
    expect(switched.token).not.toBe(session.token);
    expect(switched.csrf).not.toBe(session.csrf);
    expect(switched.user?.global_admin).toBe(false);
    expect((await auth.context(switched.token)).client).toBeNull();
    expect((await auth.context(session.token)).user).toBeNull();
    await expect(auth.devSwitchUser(session.token, session.csrf, adminId)).rejects.toMatchObject({
      status: 401,
    });
    const back = await auth.devSwitchUser(switched.token, switched.csrf, adminId);
    expect(back.user?.global_admin).toBe(true);
    const audit = (
      await instance.db.pool.query(
        "SELECT user_id,target_user_id FROM account_audit WHERE action='dev.user_switch' ORDER BY created_at",
      )
    ).rows;
    expect(audit).toContainEqual({ user_id: adminId, target_user_id: targetId });
    expect(audit).toContainEqual({ user_id: targetId, target_user_id: adminId });
  });
  it('rechecks eligibility at submission and rejects production, inactive and password-disabled targets', async () => {
    for (const [column, value, restore] of [
      ['active', false, true],
      ['password_enabled', false, true],
    ] as const) {
      await instance.db.pool.query(`UPDATE users SET ${column}=$1 WHERE id=$2`, [value, targetId]);
      try {
        expect((await auth.devUsers(session.token, 'demo.1.3@')).total).toBe(0);
        await expect(
          auth.devSwitchUser(session.token, session.csrf, targetId),
        ).rejects.toMatchObject({ status: 409 });
      } finally {
        await instance.db.pool.query(`UPDATE users SET ${column}=$1 WHERE id=$2`, [
          restore,
          targetId,
        ]);
      }
    }
    const productionId = randomUUID();
    await instance.db.pool.query(
      "INSERT INTO users(id,email,name,password_hash,environment,is_synthetic) VALUES($1,'production@example.invalid','Production user','unused','production',false)",
      [productionId],
    );
    await expect(
      auth.devSwitchUser(session.token, session.csrf, productionId),
    ).rejects.toMatchObject({ status: 409 });
  });
  it('revokes switched sessions when disabled and retains permission-version invalidation', async () => {
    const switched = await auth.devSwitchUser(session.token, session.csrf, targetId);
    vi.stubEnv('TRAINING_DEV_USER_SWITCH_ENABLED', 'false');
    expect((await auth.context(switched.token)).user).toBeNull();
    vi.stubEnv('TRAINING_DEV_USER_SWITCH_ENABLED', 'true');
    const guest = await auth.context();
    const login = await auth.login(guest.token!, guest.csrf, 'switch@example.invalid', password);
    const again = await auth.devSwitchUser(login.token, login.csrf, targetId);
    await instance.db.pool.query(
      'UPDATE users SET permission_version=permission_version+1 WHERE id=$1',
      [targetId],
    );
    expect((await auth.context(again.token)).user).toBeNull();
  });
  it('retains mock identity gates and never falls back to password mode', async () => {
    const issuer = 'https://identity.example.invalid/mock';
    const identity = randomUUID();
    await instance.db.pool.query(
      'INSERT INTO identities(id,user_id,issuer,subject) VALUES($1,$2::uuid,$3,$4)',
      [identity, targetId, issuer, targetId],
    );
    vi.stubEnv('TRAINING_AUTH_MODE', 'mock');
    vi.stubEnv('MOCK_IDENTITY_ENABLED', 'true');
    const user = (await instance.db.pool.query('SELECT * FROM users WHERE id=$1', [targetId]))
      .rows[0];
    const mockSession = await auth.newSession(instance.db.pool, user, identity);
    expect((await auth.devUsers(mockSession.token)).users.map((u) => u.id)).toEqual([targetId]);
    await expect(
      auth.devSwitchUser(mockSession.token, mockSession.csrf, adminId),
    ).rejects.toMatchObject({ status: 409 });
    const second = (
      await instance.db.pool.query("SELECT * FROM users WHERE email='demo.1.2@example.invalid'")
    ).rows[0];
    await instance.db.pool.query(
      'INSERT INTO identities(id,user_id,issuer,subject) VALUES($1,$2,$3,$4)',
      [randomUUID(), second.id, issuer, second.id],
    );
    await instance.db.pool.query(
      "UPDATE users SET origin='primary_import',permissions_synced_at=now()-interval '10 minutes' WHERE id=$1",
      [second.id],
    );
    await expect(
      auth.devSwitchUser(mockSession.token, mockSession.csrf, second.id),
    ).rejects.toMatchObject({ status: 409 });
    await instance.db.pool.query('UPDATE users SET permissions_synced_at=now() WHERE id=$1', [
      second.id,
    ]);
    const switched = await auth.devSwitchUser(mockSession.token, mockSession.csrf, second.id);
    expect((await auth.context(switched.token)).authMode).toBe('mock');
    expect((await auth.context(switched.token)).user?.id).toBe(second.id);
    vi.stubEnv('MOCK_IDENTITY_ENABLED', 'false');
    await expect(auth.devUsers(mockSession.token)).rejects.toMatchObject({ status: 404 });
  });
});
