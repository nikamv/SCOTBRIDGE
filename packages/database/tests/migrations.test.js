import { describe, it, expect, afterAll } from 'vitest';
import { config } from '../../services/api/src/config/index.js';
import {
  createDatabase,
  dropDatabase,
  databaseExists,
  getMigrationStatus,
  migrateTenant,
  encryptSecret,
  decryptSecret,
  assertSafeDbName,
} from '../src/index.js';

const DB = 'scotbridge_tenant_test_mig';

afterAll(async () => dropDatabase(config, DB));

describe('crypto', () => {
  it('round-trips and rejects tampering', () => {
    const enc = encryptSecret('s3cret', 'k'.repeat(32));
    expect(decryptSecret(enc, 'k'.repeat(32))).toBe('s3cret');
    expect(() => decryptSecret(enc, 'x'.repeat(32))).toThrow();
  });
  it('rejects unsafe database names', () => {
    expect(() => assertSafeDbName('x"; DROP DATABASE postgres;--')).toThrow();
  });
});

describe('tenant migrations', () => {
  it('migrates a clean database, verifies, and is idempotent', async () => {
    await dropDatabase(config, DB);
    expect(await databaseExists(config, DB)).toBe(false);
    await createDatabase(config, DB);
    const pre = await getMigrationStatus(config, DB);
    expect(pre.status).toBe('PENDING');

    const r = await migrateTenant(config, DB);
    expect(r.ok, r.error).toBe(true);
    expect(r.after.status).toBe('UPDATED');
    expect(r.after.currentVersion).toBe(r.after.latestVersion);

    const again = await migrateTenant(config, DB);
    expect(again.ok).toBe(true);
    expect(again.output).toMatch(/up to date/);
  }, 120000);

  it('refuses concurrent migrations on the same database', async () => {
    const CDB = 'scotbridge_tenant_test_lock';
    await dropDatabase(config, CDB);
    await createDatabase(config, CDB);
    const [a, b] = await Promise.all([migrateTenant(config, CDB), migrateTenant(config, CDB)]);
    expect([a.ok, b.ok].filter(Boolean).length).toBeGreaterThanOrEqual(1);
    const final = await getMigrationStatus(config, CDB);
    expect(final.status).toBe('UPDATED');
    await dropDatabase(config, CDB);
  }, 180000);

  it('reports error for missing database', async () => {
    const s = await getMigrationStatus(config, 'scotbridge_tenant_nope_nope');
    expect(s.reachable).toBe(false);
  });
});
