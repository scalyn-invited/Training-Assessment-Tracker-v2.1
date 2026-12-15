import { config as loadEnvironment, parse } from 'dotenv';
const externalEnvironment = { ...process.env };
loadEnvironment();
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import { existsSync, cpSync, mkdirSync, mkdtempSync } from 'node:fs';
import { rm, mkdir, open, unlink, readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { InstallationState } from '../packages/domain/src/installation-state.js';
import { encryptionKey } from '../packages/domain/src/crypto.js';
import { Database } from '../packages/database/src/database.js';
import { migrate } from '../packages/database/src/migrate.js';
import { port, privatePath } from '../packages/database/src/config.js';
if (process.env.NODE_ENV === 'production')
  throw new Error('Use separate production process commands.');
if (!process.env.DATABASE_URL && process.env.MIGRATION_DATABASE_URL)
  throw new Error(
    'Set DATABASE_URL alongside MIGRATION_DATABASE_URL; local and configured databases cannot be mixed.',
  );
const appsRoot = path.resolve('apps');
let qaWebRoot: string | undefined;
const children: ChildProcess[] = [];
let pglite: PGlite | undefined, server: PGLiteSocketServer | undefined;
let lock: Awaited<ReturnType<typeof open>> | undefined,
  lockPath: string | undefined,
  closing = false;
const intentionalStops = new WeakSet<ChildProcess>();
async function stop(code = 0) {
  if (closing) return;
  closing = true;
  for (const child of children) {
    if (child.exitCode !== null || child.signalCode !== null) continue;
    // Next dev owns a separate server process. Windows SIGTERM alone
    // stops only the CLI and can leave the listening child behind.
    if (
      qaWebRoot &&
      process.env.TRACKER_QA_ORDERLY_STOP === '1' &&
      process.platform === 'win32' &&
      child.pid
    ) {
      try {
        execFileSync('taskkill.exe', ['/pid', String(child.pid), '/T', '/F'], {
          windowsHide: true,
          stdio: 'ignore',
          timeout: 5000,
        });
        continue;
      } catch {
        /* Child may already have exited. */
      }
    }
    child.kill('SIGTERM');
  }
  await Promise.all(
    children.map(
      (child) =>
        new Promise<void>((resolve) => {
          if (child.exitCode !== null || child.signalCode !== null) return resolve();
          child.once('close', () => resolve());
          setTimeout(() => {
            child.kill('SIGKILL');
          }, 5000).unref();
        }),
    ),
  );
  if (
    qaWebRoot &&
    path.dirname(qaWebRoot) === appsRoot &&
    path.basename(qaWebRoot).startsWith('.qa-web-')
  ) {
    try {
      await rm(qaWebRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch (error) {
      console.error('Could not remove QA web directory:', error);
      code = 1;
    }
  }
  await server?.stop();
  await pglite?.close();
  await lock?.close();
  if (lockPath && lock) await unlink(lockPath).catch(() => {});
  process.exitCode = code;
}
process.once('SIGINT', () => void stop());
process.once('SIGTERM', () => void stop());
function run(args: string[], cwd = process.cwd(), environment = process.env) {
  const child = spawn(process.execPath, args, {
    cwd,
    stdio: 'inherit',
    env: {
      ...environment,
      NEXT_TELEMETRY_DISABLED: '1',
      APP_ORIGIN: environment.APP_ORIGIN ?? 'http://localhost:' + port('WEB_PORT', 3100),
      API_INTERNAL_ORIGIN: 'http://127.0.0.1:' + port('API_PORT', 3101),
    },
  });
  children.push(child);
  child.once('error', () => void stop(1));
  child.once('exit', (code) => {
    if (!closing && !intentionalStops.has(child)) void stop(code ?? 1);
  });
  return child;
}
async function halt(child: ChildProcess) {
  intentionalStops.add(child);
  if (child.exitCode !== null || child.signalCode !== null) return;
  await new Promise<void>((resolve) => {
    child.once('exit', resolve);
    child.kill('SIGTERM');
    setTimeout(() => child.kill('SIGKILL'), 5000).unref();
  });
}
try {
  const root = path.resolve(process.env.SETUP_APP_ROOT ?? process.cwd());
  const store = new InstallationState(root);
  let installation = process.env.TRACKER_EPHEMERAL_TEST_DB === '1' ? null : await store.read();
  const environmentFile = path.join(root, '.env');
  const oldEnvironment = await readFile(environmentFile, 'utf8').catch((error) => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
  const privateEntries = await readdir(
    process.env.PRIVATE_STORAGE_PATH ?? path.join(root, '.runtime/private'),
  ).catch((error) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const legacy =
    !installation &&
    (privateEntries.length > 0 ||
      !!process.env.APP_ENCRYPTION_KEY ||
      (!!oldEnvironment && parse(oldEnvironment).TRAINING_INSTALL_STATE !== 'pending') ||
      (!!process.env.DATABASE_URL && parse(oldEnvironment).TRAINING_INSTALL_STATE !== 'pending'));
  if (installation) process.env.APP_ORIGIN = installation.origin;
  if (!installation && !legacy && process.env.TRACKER_EPHEMERAL_TEST_DB !== '1')
    installation = await store.initialize(
      process.env.APP_ORIGIN ?? 'http://localhost:' + port('WEB_PORT', 3100),
      externalEnvironment,
      'local',
    );
  if (installation?.mode === 'hosted')
    throw new Error('Use the hosted setup and runtime commands for this installation.');
  const pending = !!installation && installation.status !== 'installed';
  if (installation?.status === 'installed') {
    const configured = parse(await readFile(environmentFile, 'utf8'));
    Object.assign(process.env, configured, externalEnvironment);
  }
  const localSetupDatabase = pending && !installation?.upgrade;
  if (localSetupDatabase || (!pending && !process.env.DATABASE_URL)) {
    const directory = localSetupDatabase
      ? path.join(root, '.runtime/installations', installation!.id, 'private/pglite')
      : path.join(privatePath(), 'pglite');
    await mkdir(directory, { recursive: true });
    lockPath = directory + '.lock';
    lock = await open(lockPath, 'wx');
    await lock.writeFile(String(process.pid));
    console.log('Starting local database…');
    pglite = await PGlite.create(
      process.env.TRACKER_EPHEMERAL_TEST_DB === '1' ? 'memory://' : directory,
    );
    server = new PGLiteSocketServer({
      db: pglite,
      host: '127.0.0.1',
      maxConnections: 16,
      port: port('PGLITE_PORT', 55431),
    });
    await server.start();
  }
  async function runtime() {
    const db = new Database(process.env.MIGRATION_DATABASE_URL || undefined);
    try {
      console.log('Verifying SQL migrations...');
      await migrate(db);
    } finally {
      await db.close();
    }
    // Finish creating the local key before either child can read a partially written file.
    await encryptionKey();
    run(['--import', 'tsx', 'apps/api/src/main.ts']);
    run(['--import', 'tsx', 'apps/worker/src/main.ts']);
  }
  let setup: ChildProcess | undefined;
  if (pending) {
    setup = run(['--import', 'tsx', 'apps/api/src/setup.ts'], process.cwd(), {
      ...externalEnvironment,
      NODE_ENV: 'development',
      DOTENV_CONFIG_PATH: environmentFile,
      SETUP_APP_ROOT: root,
      SETUP_LOCAL_DATABASE: localSetupDatabase ? 'true' : 'false',
      SETUP_TRUSTED_PROXY: '127.0.0.1',
      API_PORT: String(port('API_PORT', 3101)),
      PGLITE_PORT: String(port('PGLITE_PORT', 55431)),
      APP_ORIGIN: installation!.origin,
    });
  } else await runtime();
  let webRoot = path.resolve('apps/web');
  if (closing) throw new Error('Startup interrupted');
  if (process.env.TRACKER_QA_WEB_SNAPSHOT === '1') {
    // Preserve relative imports while isolating Next-generated configuration for each QA run.
    const id = process.env.TRACKER_QA_SNAPSHOT_ID;
    if (id) {
      if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))
        throw new Error('Invalid QA snapshot identifier');
      const directory = path.join(appsRoot, '.qa-web-' + id);
      mkdirSync(directory);
      qaWebRoot = directory;
    } else {
      qaWebRoot = mkdtempSync(path.join(appsRoot, '.qa-web-'));
    }
    for (const entry of [
      'app',
      'public',
      'proxy.ts',
      'next.config.ts',
      'tsconfig.json',
      'next-env.d.ts',
    ]) {
      cpSync(path.join(webRoot, entry), path.join(qaWebRoot, entry), { recursive: true });
    }
    webRoot = qaWebRoot;
    if (process.env.TRACKER_QA_ORDERLY_STOP === '1') {
      const marker = path.join(qaWebRoot, '.stop');
      const watcher = setInterval(() => {
        if (existsSync(marker)) {
          clearInterval(watcher);
          void stop();
        }
      }, 200);
      watcher.unref();
    }
  }
  run(
    [
      path.resolve('node_modules/next/dist/bin/next'),
      'dev',
      '--hostname',
      '127.0.0.1',
      '--port',
      String(port('WEB_PORT', 3100)),
    ],
    webRoot,
  );
  console.log(
    'V2.1: ' +
      (installation?.origin ??
        process.env.APP_ORIGIN ??
        'http://localhost:' + port('WEB_PORT', 3100)),
  );
  if (setup) {
    while (!closing && (await store.read())?.status !== 'installed')
      await new Promise((resolve) => setTimeout(resolve, 1000));
    if (!closing) {
      // Let the final setup response flush before replacing the API process.
      await new Promise((resolve) => setTimeout(resolve, 1000));
      await halt(setup);
      const configured = parse(await readFile(environmentFile, 'utf8'));
      Object.assign(process.env, configured, externalEnvironment);
      if (process.env.DATABASE_URL && server) {
        await server.stop();
        server = undefined;
        await pglite?.close();
        pglite = undefined;
      }
      await runtime();
    }
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Startup failed');
  await stop(1);
}
