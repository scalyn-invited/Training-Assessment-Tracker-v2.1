import path from 'node:path';
import { existsSync } from 'node:fs';
import { writeFile, rm } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

// Ask our isolated runner to drain its children before Playwright tears
// down the shell. Only this run's UUID can select a directory.
export default async function teardown() {
  const id = process.env.TRACKER_QA_SNAPSHOT_ID;
  if (!id || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))
    throw new Error('Missing assessment QA identifier');
  const web = path.resolve('apps', '.qa-web-' + id);
  const storage = path.resolve('.runtime', 'overview-browser', id);
  if (existsSync(web)) await writeFile(path.join(web, '.stop'), '');
  const deadline = Date.now() + 25000;
  while (existsSync(web) || existsSync(path.join(storage, 'private', 'pglite.lock'))) {
    if (Date.now() > deadline)
      throw new Error('Isolated assessment server did not finish shutdown');
    await delay(200);
  }
  await rm(storage, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
