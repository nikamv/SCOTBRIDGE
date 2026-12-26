import pg from 'pg';

/** Checks PostgreSQL server connectivity using a maintenance connection. Never returns credentials. */
export async function checkPostgres(config) {
  const client = new pg.Client({
    host: config.DATABASE_HOST,
    port: config.DATABASE_PORT,
    user: config.DATABASE_USER,
    password: config.DATABASE_PASSWORD,
    database: 'postgres',
    ssl: config.DATABASE_SSL,
    connectionTimeoutMillis: 3000,
  });
  try {
    await client.connect();
    const r = await client.query('SHOW server_version');
    return { ok: true, version: r.rows[0].server_version };
  } catch (e) {
    return { ok: false, error: e.code || e.message.replace(config.DATABASE_PASSWORD, '***') };
  } finally {
    await client.end().catch(() => {});
  }
}
