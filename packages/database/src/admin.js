import pg from 'pg';

const NAME_RE = /^scotbridge_[a-z0-9_]{1,50}$/;

export function assertSafeDbName(name) {
  if (!NAME_RE.test(name)) throw new Error(`Unsafe database name: ${name}`);
  return name;
}

export function adminClient(config, database = 'postgres') {
  return new pg.Client({
    host: config.DATABASE_HOST,
    port: config.DATABASE_PORT,
    user: config.DATABASE_USER,
    password: config.DATABASE_PASSWORD,
    database,
    ssl: config.DATABASE_SSL,
  });
}

async function withAdmin(config, fn) {
  const c = adminClient(config);
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}

export const databaseExists = (config, name) =>
  withAdmin(config, async (c) => {
    const r = await c.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    return r.rowCount > 0;
  });

export const createDatabase = (config, name) =>
  withAdmin(config, async (c) => {
    assertSafeDbName(name);
    const r = await c.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (r.rowCount === 0) await c.query(`CREATE DATABASE "${name}"`);
    return r.rowCount === 0;
  });

export const dropDatabase = (config, name) =>
  withAdmin(config, async (c) => {
    assertSafeDbName(name);
    await c.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  });

export const databaseSize = (config, name) =>
  withAdmin(config, async (c) => {
    const r = await c.query('SELECT pg_database_size($1) AS s', [name]);
    return Number(r.rows[0].s);
  });

export function tenantUrl(config, dbName, creds = {}) {
  const u = encodeURIComponent(creds.user ?? config.TENANT_DATABASE_USER);
  const p = encodeURIComponent(creds.password ?? config.TENANT_DATABASE_PASSWORD);
  return `postgresql://${u}:${p}@${config.TENANT_DATABASE_HOST}:${config.TENANT_DATABASE_PORT}/${dbName}`;
}
