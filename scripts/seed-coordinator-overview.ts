import 'dotenv/config';
import { Database } from '../packages/database/src/database.js';
import { databaseUrl } from '../packages/database/src/config.js';
import { assertLocalFixtures } from '../packages/domain/src/demo-client.js';
import { seedCoordinatorTasks } from '../packages/domain/src/demo-coordinator-tasks.js';

assertLocalFixtures();
if (!['127.0.0.1', 'localhost', '[::1]'].includes(new URL(databaseUrl()).hostname)) {
  throw new Error('Select a local synthetic workspace.');
}
const db = new Database();
try {
  const count = await seedCoordinatorTasks(db);
  console.log('Synthetic Coordinator tasks added:', count);
} finally {
  await db.close();
}
