import { randomUUID } from 'node:crypto';
import type { Sql } from '../packages/database/src/database.js';

// Synthetic records sort ahead of the existing target with the same name.
export async function duplicatePeople(sql: Sql, client: string, name: string) {
  const users: string[] = [];
  for (let i = 1; i <= 25; i++) {
    const user = randomUUID();
    const membership = `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
    await sql.query(
      "INSERT INTO users(id,name,email,password_hash,environment,is_synthetic) VALUES($1,$2,$3,'disabled','test',true)",
      [user, name, `manage-${user}@example.invalid`],
    );
    await sql.query(
      "INSERT INTO client_memberships(id,organisation_id,environment,user_id) VALUES($1,$2,'test',$3)",
      [membership, client, user],
    );
    users.push(user);
  }
  return async () => {
    await sql.query('DELETE FROM client_memberships WHERE user_id=ANY($1::uuid[])', [users]);
    await sql.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [users]);
  };
}
