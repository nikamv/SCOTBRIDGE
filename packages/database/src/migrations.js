import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import pg from 'pg';
import { tenantUrl, databaseExists } from './admin.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const TENANT_DIR = path.resolve(here, '../tenant');
export const MIGRATIONS_DIR = path.join(TENANT_DIR, 'migrations');
const ROOT = path.resolve(here, '../../..');

/** Migrations shipped in git, sorted. */
export function listShippedMigrations() {
  if (!fs.existsSync(MIGRATIONS_DIR)) return [];
  return fs
    .readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
}

/** versions.json: [{ "version": "1.0.0", "upTo": "<migration folder>" }, ...] ascending. */
export function loadVersionMap() {
  const f = path.join(MIGRATIONS_DIR, 'versions.json');
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : [];
}

export function latestVersion() {
  const m = loadVersionMap();
  return m.length ? m[m.length - 1].version : '0.0.0';
}

export function versionForApplied(applied) {
  const set = new Set(applied);
  let v = '0.0.0';
  for (const e of loadVersionMap()) if (set.has(e.upTo)) v = e.version;
  return v;
}

function client(config, dbName) {
  return new pg.Client({ connectionString: tenantUrl(config, dbName), connectionTimeoutMillis: 5000 });
}

/** Reads Prisma migration history straight from the tenant DB. */
export async function getMigrationStatus(config, dbName) {
  const shipped = listShippedMigrations();
  if (!(await databaseExists(config, dbName))) {
    return { dbName, reachable: false, error: 'database does not exist', shipped, applied: [], pending: shipped, failed: [] };
  }
  const c = client(config, dbName);
  try {
    await c.connect();
    const t = await c.query("SELECT to_regclass('public._prisma_migrations') AS t");
    let applied = [];
    let failed = [];
    if (t.rows[0].t) {
      const r = await c.query(
        'SELECT migration_name, finished_at, rolled_back_at FROM _prisma_migrations ORDER BY migration_name',
      );
      applied = r.rows.filter((x) => x.finished_at && !x.rolled_back_at).map((x) => x.migration_name);
      failed = r.rows.filter((x) => !x.finished_at && !x.rolled_back_at).map((x) => x.migration_name);
    }
    const pending = shipped.filter((m) => !applied.includes(m));
    return {
      dbName,
      reachable: true,
      shipped,
      applied,
      pending,
      failed,
      currentVersion: versionForApplied(applied),
      latestVersion: latestVersion(),
      status: failed.length ? 'FAILED' : pending.length ? 'PENDING' : 'UPDATED',
    };
  } catch (e) {
    return { dbName, reachable: false, error: e.code || e.message, shipped, applied: [], pending: shipped, failed: [] };
  } finally {
    await c.end().catch(() => {});
  }
}

function lockKey(dbName) {
  let h = 0;
  for (const ch of dbName) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return h;
}

function runPrisma(args, env) {
  return new Promise((resolve) => {
    const p = spawn('npx', ['prisma', ...args], { cwd: ROOT, env, shell: true });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => resolve({ code, out }));
  });
}

const EXPECTED_TABLES = ['users', 'firms', 'branches', 'warehouses', 'products', 'sales', 'purchases'];

/**
 * Safe tenant migration: connect -> status -> lock -> migrate deploy -> verify schema + history.
 * Never runs concurrently for the same database (Postgres advisory lock). Never marks failure as success.
 * Returns { ok, before, after, output, error }.
 */
export async function migrateTenant(config, dbName, { onStep = () => {} } = {}) {
  onStep('verify-connection');
  const before = await getMigrationStatus(config, dbName);
  if (!before.reachable && before.error !== undefined && before.error !== 'database does not exist') {
    return { ok: false, before, error: `cannot connect: ${before.error}` };
  }
  if (before.failed?.length) {
    return { ok: false, before, error: `failed migration(s) need resolution first: ${before.failed.join(', ')}` };
  }
  if (before.reachable && before.pending.length === 0) return { ok: true, before, after: before, output: 'already up to date' };

  onStep('acquire-lock');
  const lockClient = client(config, dbName);
  await lockClient.connect();
  try {
    const got = await lockClient.query('SELECT pg_try_advisory_lock($1) AS ok', [lockKey(dbName)]);
    if (!got.rows[0].ok) return { ok: false, before, error: 'migration already running for this database' };

    onStep('execute');
    const env = { ...process.env, TENANT_DATABASE_URL: tenantUrl(config, dbName) };
    const res = await runPrisma(
      ['migrate', 'deploy', '--schema', path.join(TENANT_DIR, 'schema.prisma')],
      env,
    );
    const output = res.out.replaceAll(config.TENANT_DATABASE_PASSWORD, '***');
    if (res.code !== 0) {
      return { ok: false, before, after: await getMigrationStatus(config, dbName), output, error: 'prisma migrate deploy failed' };
    }

    onStep('verify-schema');
    const after = await getMigrationStatus(config, dbName);
    const tc = client(config, dbName);
    await tc.connect();
    let missing = [];
    try {
      const r = await tc.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public'");
      const have = new Set(r.rows.map((x) => x.table_name));
      missing = EXPECTED_TABLES.filter((t) => !have.has(t));
    } finally {
      await tc.end();
    }
    if (missing.length) return { ok: false, before, after, output, error: `missing tables: ${missing.join(', ')}` };
    if (after.pending.length || after.failed.length) {
      return { ok: false, before, after, output, error: 'migration history incomplete after deploy' };
    }
    return { ok: true, before, after, output };
  } finally {
    await lockClient.query('SELECT pg_advisory_unlock($1)', [lockKey(dbName)]).catch(() => {});
    await lockClient.end().catch(() => {});
  }
}
