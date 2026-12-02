import type { Database } from '../../database/src/database.js';
import { demoClients } from './demo-catalogue.js';
export function seedCoordinatorTasks(db: Database) {
  return db.transaction(async (sql) => {
    await sql.query('SELECT pg_advisory_xact_lock(21002)');
    const rows = await sql.query(
      `SELECT DISTINCT e.id,e.organisation_id FROM enrolments e
      JOIN organisations o ON o.id=e.organisation_id
      JOIN users learner ON learner.id=e.member_id AND learner.is_synthetic
      JOIN users coordinator ON coordinator.id=e.coordinator_id AND coordinator.is_synthetic
      JOIN client_memberships cm ON cm.user_id=coordinator.id AND cm.organisation_id=e.organisation_id AND cm.environment=e.environment
      JOIN coordinator_allocations a ON a.coordinator_membership_id=cm.id AND a.member_membership_id=e.member_membership_id
      AND a.organisation_id=e.organisation_id AND a.environment=e.environment AND a.starts_at<=now() AND (a.ends_at IS NULL OR a.ends_at>now())
      WHERE e.environment='test' AND learner.environment='test' AND coordinator.environment='test'
      AND o.name=ANY($1::text[]) ORDER BY e.id`,
      [demoClients.flatMap((c, i) => [c.name + ' (fictional)', 'Demo Client ' + (i + 1)])],
    );
    if (!rows.rowCount) throw new Error('No eligible existing synthetic allocations.');
    let added = 0;
    for (const [index, row] of rows.rows.entries()) {
      const result = await sql.query(
        `INSERT INTO coordinator_work_items(id,organisation_id,environment,enrolment_id,kind,due_at)
        VALUES(md5('coordinator-demo-task:'||$1::text)::uuid,$2,'test',$1::uuid,$3,now()+$4::int*interval '1 day')
        ON CONFLICT(id) DO NOTHING`,
        [
          row.id,
          row.organisation_id,
          index % 2 ? 'check_evidence' : 'assign_assessment',
          (index % 4) - 1,
        ],
      );
      added += result.rowCount ?? 0;
    }
    return added;
  });
}
