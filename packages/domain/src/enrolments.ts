import { randomUUID } from 'node:crypto';
import { outstandingCoordinatorTask } from './assessment-task-context.js';
import { coordinatorTaskDeadline } from './coordinator-task-deadline.js';
import { z } from 'zod';
import { Auth, type AuthUser } from './auth.js';
import { Access } from './access.js';
import { Tenancy, invalidate } from './tenancy.js';
import { requireCondition } from './errors.js';
import type { Sql } from '../../database/src/database.js';
const taskDeadline = coordinatorTaskDeadline();
export type Enrolment = {
  id: string;
  organisation_id: string;
  environment: 'test' | 'production';
  member_id: string;
  member_membership_id: string;
  coordinator_id: string;
  group_id: string | null;
  title: string;
  status: string;
  version: number;
  created_at: Date;
  timezone: string;
  duration_weeks: number;
  daily_minutes: number;
};
const createInput = z.object({
  memberId: z.uuid(),
  coordinatorId: z.uuid(),
  groupId: z.uuid().nullable(),
  title: z.string().trim().min(1).max(160),
  reason: z.string().trim().min(8).max(2000),
});
export class Enrolments {
  readonly access = new Access();
  readonly tenancy: Tenancy;
  constructor(readonly auth: Auth) {
    this.tenancy = new Tenancy(auth);
  }
  async context(sql: Sql, token: string, client: string, csrf?: string) {
    const { user, session } = await this.auth.verified(sql, token, csrf);
    requireCondition(
      session.organisation_id === client &&
        (await this.access.available(sql, client, user!.environment)),
      403,
      'client_required',
      'Select this available client first.',
    );
    return user!;
  }
  async permissions(sql: Sql, actor: AuthUser, row: Enrolment) {
    const view = await this.access.viewTraining(
      sql,
      actor,
      row.member_membership_id,
      row.group_id,
      row.created_at,
    );
    const details = Boolean(
      view &&
      (actor.id === row.member_id ||
        (await this.access.sensitive(sql, actor, row.member_membership_id))),
    );
    const manage = Boolean(
      details &&
      (await this.access.manageTraining(
        sql,
        actor,
        row.member_membership_id,
        row.group_id,
        row.created_at,
      )),
    );
    return { view, details, manage };
  }
  async record(
    sql: Sql,
    actor: AuthUser,
    client: string,
    id: string,
    level: 'view' | 'details' | 'manage' = 'view',
  ) {
    const row = (
      await sql.query<Enrolment>(
        'SELECT * FROM enrolments WHERE id=$1 AND organisation_id=$2 AND environment=$3',
        [id, client, actor.environment],
      )
    ).rows[0];
    requireCondition(
      row && (await this.permissions(sql, actor, row))[level],
      404,
      'enrolment_unavailable',
      'This member record is unavailable.',
    );
    return row;
  }
  async create(token: string, csrf: string, client: string, input: unknown) {
    const data = createInput.parse(input);
    return this.tenancy.mutate(token, csrf, client, data.reason, async (sql, actor) => {
      await this.context(sql, token, client, csrf);
      const member = await this.tenancy.member(sql, client, actor.environment, data.memberId);
      const reviewer = await this.tenancy.member(
        sql,
        client,
        actor.environment,
        data.coordinatorId,
      );
      await sql.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [member.user_id]);
      requireCondition(
        member.user_id !== reviewer.user_id &&
          (await this.access.role(sql, member.user_id, client, actor.environment, 'member')),
        422,
        'invalid_member',
        'Choose a member and a different coordinator.',
      );
      const roles = await sql.query(
        "SELECT id FROM role_assignments r WHERE client_membership_id=$1 AND organisation_id=$2 AND environment=$3 AND role='coordinator' AND starts_at<=now() AND (ends_at IS NULL OR ends_at>now()) AND (scope_type='client' OR EXISTS(SELECT 1 FROM groups g WHERE g.id=r.group_id AND g.organisation_id=r.organisation_id AND g.environment=r.environment AND g.kind='team' AND g.active))",
        [reviewer.id, client, actor.environment],
      );
      requireCondition(roles.rowCount, 422, 'invalid_coordinator', 'Choose a current coordinator.');
      if (data.groupId) {
        requireCondition(
          (await this.access.team(sql, client, actor.environment, data.groupId)) &&
            (await this.access.role(
              sql,
              reviewer.user_id,
              client,
              actor.environment,
              'coordinator',
              data.groupId,
            )),
          422,
          'invalid_team',
          'Choose a team this coordinator currently manages.',
        );
        requireCondition(
          (
            await sql.query(
              'SELECT id FROM client_team_memberships WHERE client_membership_id=$1 AND organisation_id=$2 AND environment=$3 AND group_id=$4 AND starts_at<=now() AND ends_at IS NULL',
              [member.id, client, actor.environment, data.groupId],
            )
          ).rowCount,
          422,
          'invalid_team_member',
          'The member must currently belong to this team.',
        );
      }
      const primary = (
        await sql.query(
          "SELECT coordinator_membership_id FROM coordinator_allocations WHERE member_membership_id=$1 AND organisation_id=$2 AND environment=$3 AND kind='primary' AND ends_at IS NULL",
          [member.id, client, actor.environment],
        )
      ).rows[0];
      if (primary)
        requireCondition(
          primary.coordinator_membership_id === reviewer.id,
          409,
          'primary_conflict',
          'Explicitly replace the primary allocation first.',
        );
      else {
        requireCondition(
          !(
            await sql.query(
              'SELECT id FROM coordinator_allocations WHERE member_membership_id=$1 AND coordinator_membership_id=$2 AND ends_at IS NULL',
              [member.id, reviewer.id],
            )
          ).rowCount,
          409,
          'allocation_conflict',
          'End the existing backup allocation before assigning this coordinator as primary.',
        );
        const allocation = randomUUID();
        await sql.query(
          "INSERT INTO coordinator_allocations(id,organisation_id,environment,member_membership_id,coordinator_membership_id,kind,assigned_by,reason) VALUES($1,$2,$3,$4,$5,'primary',$6,$7)",
          [allocation, client, actor.environment, member.id, reviewer.id, actor.id, data.reason],
        );
        await this.tenancy.audit(
          sql,
          actor,
          client,
          'coordinator.allocated',
          allocation,
          data.reason,
        );
        await invalidate(sql, [member.user_id, reviewer.user_id]);
      }
      const id = randomUUID();
      await sql.query(
        'INSERT INTO enrolments(id,organisation_id,environment,member_id,member_membership_id,coordinator_id,group_id,title) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
        [
          id,
          client,
          actor.environment,
          member.user_id,
          member.id,
          reviewer.user_id,
          data.groupId,
          data.title,
        ],
      );
      await this.tenancy.audit(sql, actor, client, 'enrolment.created', id, data.reason);
      return { id, version: 1, status: 'onboarding' };
    });
  }
  private async coordinatorActor(sql: Sql, token: string, client: string) {
    const actor = await this.context(sql, token, client);
    const member = await this.access.membership(sql, actor.id, client, actor.environment);
    const role = await sql.query(
      `SELECT id FROM role_assignments r WHERE user_id=$1
        AND organisation_id=$2 AND environment=$3 AND client_membership_id=$4 AND role='coordinator'
        AND starts_at<=now() AND (ends_at IS NULL OR ends_at>now()) AND (scope_type='client'
        OR EXISTS(SELECT 1 FROM groups g WHERE g.id=r.group_id AND g.active AND g.kind='team'
        AND g.organisation_id=r.organisation_id AND g.environment=r.environment))`,
      [actor.id, client, actor.environment, member?.id ?? null],
    );
    requireCondition(
      member && role.rowCount,
      403,
      'coordinator_required',
      'Coordinator access is required.',
    );
    return { actor, member };
  }
  private async coordinatorScope(sql: Sql, token: string, client: string) {
    const { actor, member } = await this.coordinatorActor(sql, token, client);
    const allocations = await sql.query(
      `SELECT DISTINCT m.id,m.user_id,u.is_synthetic,u.name FROM coordinator_allocations a
        JOIN client_memberships m ON m.id=a.member_membership_id AND m.organisation_id=a.organisation_id
        AND m.environment=a.environment JOIN users u ON u.id=m.user_id AND u.environment=m.environment WHERE a.organisation_id=$1 AND a.environment=$2
        AND coordinator_membership_id=$3 AND a.starts_at<=now() AND (a.ends_at IS NULL OR a.ends_at>now())`,
      [client, actor.environment, member.id],
    );
    return { actor, allocations };
  }
  async coordinatorLearners(
    token: string,
    client: string,
    filters: { search?: string; stage?: string; team?: string; attention?: string; page?: number },
    id?: string,
  ) {
    return this.auth.db.transaction(async (sql) => {
      const { actor, member } = await this.coordinatorActor(sql, token, client);
      // Current allocations gate the roster; plan visibility also requires historical
      // allocation (teamless) or uninterrupted team membership and coordinator role.
      const result = await sql.query<{
        id: string;
        name: string;
        is_synthetic: boolean;
        plans: Array<{
          id: string;
          title: string;
          status: string;
          team: string | null;
          restricted: boolean;
          task: {
            kind: string;
            due_at: string;
            due_date: string | null;
            timezone: string;
            overdue: boolean;
          } | null;
        }>;
      }>(
        `
        WITH roster AS MATERIALIZED (
          SELECT m.id,u.name,u.is_synthetic,min(a.starts_at) allocated_since,
            bool_or(EXISTS(SELECT 1 FROM client_sensitive_grants grant_row
              WHERE grant_row.allocation_id=a.id AND grant_row.organisation_id=$1 AND grant_row.environment=$2
              AND grant_row.starts_at<=now() AND (grant_row.ends_at IS NULL OR grant_row.ends_at>now()))) sensitive
          FROM coordinator_allocations a JOIN client_memberships m ON m.id=a.member_membership_id
            AND m.organisation_id=a.organisation_id AND m.environment=a.environment
          JOIN users u ON u.id=m.user_id AND u.environment=m.environment
          WHERE a.organisation_id=$1 AND a.environment=$2 AND a.coordinator_membership_id=$3
            AND a.starts_at<=now() AND (a.ends_at IS NULL OR a.ends_at>now())
            AND m.status='active' AND m.joined_at<=now() AND m.ended_at IS NULL
            AND u.active AND NOT (u.environment='production' AND u.is_synthetic)
            AND (u.origin<>'primary_import' OR u.permissions_synced_at>=now()-interval '5 minutes')
            AND EXISTS(SELECT 1 FROM identities i WHERE i.user_id=u.id AND i.active)
            AND strpos(lower(u.name),lower($4))>0 AND ($5::uuid IS NULL OR m.id=$5)
          GROUP BY m.id,u.name,u.is_synthetic
        ), visible_plans AS (
          SELECT e.member_membership_id,e.id,e.title,e.status,
            CASE WHEN r.sensitive THEN g.name END team, NOT r.sensitive restricted,
            (SELECT jsonb_build_object('kind',CASE WHEN t.kind='assign_assessment' AND t.definition_id IS NULL THEN 'review_requirement' ELSE t.kind END,'due_at',${taskDeadline.deadline},'due_date',t.due_date::text,'timezone',e.timezone,'overdue',${taskDeadline.overdue})
             FROM coordinator_work_items t WHERE r.sensitive AND t.organisation_id=$1 AND t.environment=$2
             AND t.enrolment_id=e.id AND ${outstandingCoordinatorTask} ORDER BY ${taskDeadline.deadline},t.id LIMIT 1) task
          FROM roster r JOIN enrolments e ON e.member_membership_id=r.id AND e.organisation_id=$1 AND e.environment=$2
          LEFT JOIN groups g ON g.id=e.group_id AND g.organisation_id=$1 AND g.environment=$2
          WHERE (e.group_id IS NULL AND r.allocated_since<=e.created_at) OR
            (g.active AND g.kind='team' AND EXISTS (
              SELECT 1 FROM client_team_memberships tm WHERE tm.client_membership_id=r.id
              AND tm.organisation_id=$1 AND tm.environment=$2 AND tm.group_id=g.id
              AND tm.starts_at<=e.created_at AND tm.starts_at<=now() AND (tm.ends_at IS NULL OR tm.ends_at>now()))
            AND EXISTS (SELECT 1 FROM role_assignments ra WHERE ra.client_membership_id=$3
              AND ra.user_id=$6 AND ra.organisation_id=$1 AND ra.environment=$2 AND ra.group_id=g.id
              AND ra.role='coordinator' AND ra.scope_type='team' AND ra.starts_at<=e.created_at
              AND ra.starts_at<=now() AND (ra.ends_at IS NULL OR ra.ends_at>now())))
        )
        SELECT r.id,r.name,r.is_synthetic,coalesce(jsonb_agg(to_jsonb(p)-'member_membership_id'
          ORDER BY p.title,p.id) FILTER(WHERE p.id IS NOT NULL),'[]') plans
        FROM roster r LEFT JOIN visible_plans p ON p.member_membership_id=r.id
        GROUP BY r.id,r.name,r.is_synthetic`,
        [client, actor.environment, member.id, filters.search ?? '', id ?? null, actor.id],
      );
      const rows = result.rows.map((r) => ({
        id: r.id,
        name: r.name,
        plans: r.plans,
        overdue: r.plans.some((p) => p.task?.overdue),
        example: actor.environment === 'test' && r.is_synthetic,
      }));
      if (id)
        requireCondition(rows.length === 1, 404, 'learner_unavailable', 'Learner unavailable.');
      const teams = [
        ...new Set(rows.flatMap((r) => r.plans.flatMap((p) => (p.team ? [p.team] : [])))),
      ].sort();
      const visible = rows
        .filter(
          (r) =>
            ((!filters.team && !filters.stage) ||
              r.plans.some(
                (p) =>
                  (!filters.team || p.team === filters.team) &&
                  (!filters.stage || p.status === filters.stage),
              )) &&
            (!filters.attention || r.overdue),
        )
        .sort(
          (a, b) =>
            Number(b.overdue) - Number(a.overdue) ||
            a.name.localeCompare(b.name) ||
            a.id.localeCompare(b.id),
        );
      const start = ((filters.page ?? 1) - 1) * 20;
      return {
        rows: visible.slice(start, start + 20),
        teams,
        stages: [...new Set(rows.flatMap((r) => r.plans.map((p) => p.status)))].sort(),
        example: rows.length > 0 && rows.every((r) => r.example),
        total: visible.length,
      };
    });
  }
  async coordinatorOverview(token: string, client: string) {
    return this.auth.db.transaction(async (sql) => {
      const { actor, allocations } = await this.coordinatorScope(sql, token, client);
      const members: string[] = [];
      for (const m of allocations.rows) {
        if (await this.access.membership(sql, m.user_id, client, actor.environment))
          members.push(m.id);
      }
      const plans = await sql.query<Enrolment>(
        `SELECT * FROM enrolments WHERE organisation_id=$1 AND environment=$2
        AND member_membership_id=ANY($3::uuid[])`,
        [client, actor.environment, members],
      );
      const detailIds: string[] = [];
      let active = 0;
      for (const plan of plans.rows) {
        const permission = await this.permissions(sql, actor, plan);
        if (permission.view && plan.status === 'active') active++;
        if (permission.details) detailIds.push(plan.id);
      }
      const args = [client, actor.environment, detailIds];
      const tasks = (
        await sql.query(
          `SELECT t.id,CASE WHEN t.kind='assign_assessment' AND t.definition_id IS NULL THEN 'review_requirement' ELSE t.kind END kind,${taskDeadline.deadline} due_at,t.due_date::text,e.timezone,u.name,e.id enrolment,e.member_membership_id,
        t.definition_id,d.title assessment_title,d.revision,e.title plan_title,
        CASE WHEN t.kind='check_evidence' THEN 'Evidence review is still open.'
             WHEN t.definition_id IS NULL THEN 'Assessment not specified; existing results cannot be matched to this requirement.'
             ELSE 'No assignment exists for this required assessment revision on this member record.' END reason,
        ${taskDeadline.overdue} overdue,${taskDeadline.soon} soon
        FROM coordinator_work_items t JOIN enrolments e ON e.id=t.enrolment_id JOIN users u ON u.id=e.member_id
        LEFT JOIN assessment_definitions d ON d.id=t.definition_id AND d.organisation_id=t.organisation_id AND d.environment=t.environment
        WHERE t.organisation_id=$1 AND t.environment=$2 AND t.enrolment_id=ANY($3::uuid[])
        AND ${outstandingCoordinatorTask} ORDER BY ${taskDeadline.deadline},t.id`,
          args,
        )
      ).rows;
      const assignments = (
        await sql.query(
          `SELECT a.id,u.name,a.created_at date,count(*) OVER() total
        FROM assessment_assignments a JOIN enrolments e ON e.id=a.enrolment_id JOIN users u ON u.id=e.member_id
        WHERE a.organisation_id=$1 AND a.environment=$2 AND a.enrolment_id=ANY($3::uuid[])
        ORDER BY a.created_at DESC,a.id LIMIT 4`,
          args,
        )
      ).rows;
      const attention = tasks.filter((t) => t.overdue);
      return {
        exampleData:
          actor.environment === 'test' &&
          allocations.rows.length > 0 &&
          allocations.rows.every((row) => row.is_synthetic),
        learners: members.length,
        active,
        waiting: tasks.filter((t) => t.kind === 'assign_assessment').length,
        unresolved: tasks.filter((t) => t.kind === 'review_requirement').length,
        assigned: Number(assignments[0]?.total ?? 0),
        needing: new Set(attention.map((t) => t.member_membership_id)).size,
        due: tasks.filter((t) => t.soon).length,
        attention,
        upcoming: tasks.filter((t) => !t.overdue),
        activity: assignments.map(({ id, name, date }) => ({ id, name, date })),
      };
    });
  }
  async coordinatorPlans(
    token: string,
    client: string,
    search: string,
    stage: string,
    page: number,
  ) {
    return this.auth.db.transaction(async (sql) => {
      const { actor, member } = await this.coordinatorActor(sql, token, client);
      // Mirror membership freshness, historical viewTraining and allocation-sensitive grants in sets.
      const { rows } = await sql.query<{
        total: number;
        stages: string[];
        example: boolean;
        records: {
          id: string;
          title: string;
          status: string;
          memberName: string;
          coordinator: string | null;
          private: boolean;
          synthetic: boolean;
        }[];
      }>(
        `
        WITH members AS (
          SELECT m.id,m.user_id,u.name,u.is_synthetic FROM client_memberships m JOIN users u ON u.id=m.user_id AND u.environment=m.environment
          WHERE m.organisation_id=$1 AND m.environment=$2 AND m.status='active' AND m.ended_at IS NULL AND m.joined_at<=now()
          AND u.active AND NOT(u.environment='production' AND u.is_synthetic)
          AND (u.origin<>'primary_import' OR u.permissions_synced_at>=now()-interval '5 minutes')
          AND EXISTS(SELECT 1 FROM identities i WHERE i.user_id=u.id AND i.active)
        ), roles AS (
          SELECT r.* FROM role_assignments r WHERE r.organisation_id=$1 AND r.environment=$2 AND r.starts_at<=now() AND (r.ends_at IS NULL OR r.ends_at>now())
        ), allocations AS (
          SELECT a.* FROM coordinator_allocations a WHERE a.organisation_id=$1 AND a.environment=$2 AND a.starts_at<=now() AND (a.ends_at IS NULL OR a.ends_at>now())
        ), visible AS (
          SELECT e.*,m.name,m.is_synthetic,(m.id=$3 OR EXISTS(SELECT 1 FROM allocations a JOIN client_sensitive_grants sg ON sg.allocation_id=a.id
            WHERE a.member_membership_id=m.id AND a.coordinator_membership_id=$3 AND sg.organisation_id=$1 AND sg.environment=$2 AND sg.starts_at<=now() AND (sg.ends_at IS NULL OR sg.ends_at>now()))) details
          FROM enrolments e JOIN members m ON m.id=e.member_membership_id LEFT JOIN groups g ON g.id=e.group_id AND g.organisation_id=$1 AND g.environment=$2
          WHERE e.organisation_id=$1 AND e.environment=$2 AND (strpos(lower(e.title),lower($4))>0 OR strpos(lower(m.name),lower($4))>0)
          AND CASE WHEN m.id=$3 AND EXISTS(SELECT 1 FROM roles WHERE client_membership_id=$3 AND role='member' AND scope_type='client')
            THEN e.group_id IS NULL OR g.kind='team'
            WHEN e.group_id IS NULL THEN EXISTS(SELECT 1 FROM allocations a WHERE a.member_membership_id=m.id AND a.coordinator_membership_id=$3 AND a.starts_at<=e.created_at)
            ELSE g.active AND g.kind='team' AND EXISTS(SELECT 1 FROM roles WHERE client_membership_id=$3 AND role='coordinator' AND scope_type='team' AND group_id=g.id AND starts_at<=e.created_at)
            AND EXISTS(SELECT 1 FROM client_team_memberships tm WHERE tm.client_membership_id=m.id AND tm.group_id=g.id AND tm.organisation_id=$1 AND tm.environment=$2 AND tm.starts_at<=least(now(),e.created_at) AND (tm.ends_at IS NULL OR tm.ends_at>now())) END
        ), page_rows AS MATERIALIZED (
          SELECT * FROM visible WHERE $5='' OR status=$5
          ORDER BY created_at DESC,id LIMIT 20 OFFSET $6
        ), summaries AS (
        SELECT v.created_at,v.id,v.title,v.status,v.name "memberName",v.is_synthetic synthetic,NOT v.details private,
        CASE WHEN v.details THEN (SELECT c.name FROM allocations a JOIN members c ON c.id=a.coordinator_membership_id
          WHERE a.member_membership_id=v.member_membership_id AND a.kind='primary' AND EXISTS(SELECT 1 FROM roles r WHERE r.client_membership_id=c.id AND r.role='coordinator'
            AND (r.scope_type='client' OR EXISTS(SELECT 1 FROM groups g WHERE g.id=r.group_id AND g.organisation_id=$1 AND g.environment=$2 AND g.active AND g.kind='team')))
          ORDER BY a.starts_at DESC,a.id LIMIT 1) END coordinator
        FROM page_rows v
        )
        SELECT count(*) FILTER (WHERE $5='' OR status=$5)::int total,
          COALESCE(array_agg(DISTINCT status ORDER BY status), '{}') stages,
          COALESCE(bool_and(is_synthetic),false) example,
          COALESCE((SELECT jsonb_agg(to_jsonb(s)-'created_at' ORDER BY created_at DESC,id) FROM summaries s),'[]') records
        FROM visible`,
        [client, actor.environment, member.id, search, stage, (page - 1) * 20],
      );
      const result = rows[0];
      return { ...result, page, example: actor.environment === 'test' && result.example };
    });
  }
  async list(token: string, client: string, search = '', page = 1, overview = false) {
    requireCondition(
      search.length <= 120 && Number.isInteger(page) && page > 0 && page <= 100000,
      422,
      'invalid_filter',
      'Enter a valid search or page.',
    );
    return this.auth.db.transaction(async (sql) => {
      const actor = await this.context(sql, token, client);
      const candidates = (
        await sql.query<Enrolment & { member_name: string; group_name: string | null }>(
          "SELECT e.*,u.name member_name,g.name group_name FROM enrolments e JOIN users u ON u.id=e.member_id AND u.environment=e.environment LEFT JOIN groups g ON g.id=e.group_id AND g.organisation_id=e.organisation_id AND g.environment=e.environment WHERE e.organisation_id=$1 AND e.environment=$2 AND (e.title ILIKE '%'||$3||'%' OR u.name ILIKE '%'||$3||'%') ORDER BY " +
            (overview ? 'e.title,e.id' : 'e.created_at DESC,e.id'),
          [client, actor.environment, search],
        )
      ).rows;
      const visible = [];
      for (const row of candidates) {
        const permission = await this.permissions(sql, actor, row);
        if (permission.view)
          visible.push({
            id: row.id,
            title: row.title,
            status: row.status,
            version: row.version,
            memberName: row.member_name,
            groupId: row.group_id,
            groupName: row.group_name,
            durationWeeks: row.duration_weeks,
            dailyMinutes: row.daily_minutes,
            createdAt: row.created_at,
            canDetails: permission.details,
            canManage: permission.manage,
          });
      }
      const pageSize = overview ? 12 : 20;
      return {
        records: visible.slice((page - 1) * pageSize, page * pageSize),
        total: visible.length,
        page,
      };
    });
  }
  async detail(token: string, client: string, id: string) {
    return this.auth.db.transaction(async (sql) => {
      const actor = await this.context(sql, token, client);
      const row = await this.record(sql, actor, client, id);
      const permissions = await this.permissions(sql, actor, row);
      const summary = {
        id: row.id,
        title: row.title,
        status: row.status,
        canDetails: permissions.details,
      };
      if (!permissions.details) return summary;
      const member = (
        await sql.query('SELECT name,sync_policy FROM users WHERE id=$1 AND environment=$2', [
          row.member_id,
          actor.environment,
        ])
      ).rows[0];
      const group = row.group_id
        ? (
            await sql.query(
              'SELECT name FROM groups WHERE id=$1 AND organisation_id=$2 AND environment=$3',
              [row.group_id, client, actor.environment],
            )
          ).rows[0]
        : null;
      const primary = (
        await sql.query<AuthUser>(
          "SELECT u.* FROM coordinator_allocations a JOIN client_memberships cm ON cm.id=a.coordinator_membership_id AND cm.organisation_id=a.organisation_id AND cm.environment=a.environment JOIN users u ON u.id=cm.user_id AND u.environment=cm.environment WHERE a.member_membership_id=$1 AND a.organisation_id=$2 AND a.environment=$3 AND a.kind='primary' AND a.starts_at<=now() AND (a.ends_at IS NULL OR a.ends_at>now()) AND cm.status='active' AND cm.ended_at IS NULL",
          [row.member_membership_id, client, actor.environment],
        )
      ).rows[0];
      const membership = await this.access.membership(
        sql,
        row.member_id,
        client,
        actor.environment,
      );
      const coordinator =
        primary &&
        membership &&
        (await this.access.active(sql, primary.id, actor.environment)) &&
        (await this.access.allocated(sql, primary, membership, true))
          ? primary.name
          : null;
      return {
        ...summary,
        version: row.version,
        memberName: member.name,
        coordinatorName: coordinator,
        groupName: group?.name ?? null,
        durationWeeks: row.duration_weeks,
        dailyMinutes: row.daily_minutes,
        timezone: row.timezone,
        syncPolicy: member.sync_policy,
        canManage: permissions.manage,
        canUpload: actor.id === row.member_id || permissions.manage,
        hasCurriculum: Boolean(
          (
            await sql.query(
              'SELECT id FROM programme_versions WHERE enrolment_id=$1 AND organisation_id=$2 AND environment=$3 LIMIT 1',
              [id, client, actor.environment],
            )
          ).rowCount,
        ),
      };
    });
  }
  async choices(token: string, client: string) {
    return this.auth.db.transaction(async (sql) => {
      const actor = await this.context(sql, token, client);
      requireCondition(
        await this.access.administer(sql, actor, client),
        403,
        'admin_required',
        'Client administration permission is required.',
      );
      const rows = (
        await sql.query<{ id: string; user_id: string; name: string }>(
          "SELECT cm.id,cm.user_id,u.name FROM client_memberships cm JOIN users u ON u.id=cm.user_id AND u.environment=cm.environment WHERE cm.organisation_id=$1 AND cm.environment=$2 AND cm.status='active' AND cm.ended_at IS NULL ORDER BY u.name,cm.id",
          [client, actor.environment],
        )
      ).rows;
      const members = [],
        coordinators = [];
      for (const row of rows) {
        if (!(await this.access.membership(sql, row.user_id, client, actor.environment))) continue;
        if (await this.access.role(sql, row.user_id, client, actor.environment, 'member'))
          members.push(row);
        if (
          (
            await sql.query(
              "SELECT id FROM role_assignments r WHERE client_membership_id=$1 AND role='coordinator' AND starts_at<=now() AND (ends_at IS NULL OR ends_at>now()) AND (scope_type='client' OR EXISTS(SELECT 1 FROM groups g WHERE g.id=r.group_id AND g.active AND g.kind='team'))",
              [row.id],
            )
          ).rowCount
        )
          coordinators.push(row);
      }
      const teams = (
        await sql.query(
          "SELECT id,name FROM groups WHERE organisation_id=$1 AND environment=$2 AND active AND kind='team' ORDER BY name,id",
          [client, actor.environment],
        )
      ).rows;
      return { members, coordinators, teams };
    });
  }
}
