import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import { AppError, ERROR_CODES } from '@scotbridge/shared';
import {
  databaseExists,
  databaseSize,
  getMigrationStatus,
  migrateTenant,
  tenantUrl,
  adminClient,
} from '@scotbridge/database';
import pg from 'pg';
import { config } from '../../config/index.js';
import { platform } from '../../lib/db.js';
import { asyncHandler, validate } from '../../lib/http.js';
import { requirePermission, assertTenantAccess } from '../../middleware/platformAuth.js';
import { audit } from '../../lib/audit.js';
import { provisionTenant } from '../../services/provisioning.service.js';

const view = requirePermission('databases.view', 'databases.manage');
const manage = requirePermission('databases.manage');

export const databases = Router();

databases.get(
  '/',
  view,
  asyncHandler(async (req, res) => {
    const restricted = req.user.restrictedTenantIds;
    const rows = await platform.tenantDatabase.findMany({
      where: restricted?.length ? { tenantId: { in: restricted } } : {},
      include: { tenant: { select: { id: true, businessName: true, status: true } } },
      orderBy: { createdAt: 'desc' },
    });
    const enriched = await Promise.all(
      rows.map(async (r) => {
        const mig = await getMigrationStatus(config, r.databaseName);
        return {
          id: r.id,
          tenantId: r.tenantId,
          customer: r.tenant.businessName,
          tenantStatus: r.tenant.status,
          databaseName: r.databaseName,
          host: r.host,
          port: r.port,
          status: mig.reachable ? 'HEALTHY' : 'UNREACHABLE',
          sizeBytes: r.sizeBytes ? Number(r.sizeBytes) : 0,
          currentVersion: mig.currentVersion ?? '0.0.0',
          latestVersion: mig.latestVersion ?? '0.0.0',
          migrationStatus: mig.status ?? 'UNKNOWN',
          lastHealthAt: r.lastHealthAt,
        };
      }),
    );
    res.json(enriched);
  }),
);

databases.post(
  '/:tenantId/health',
  view,
  validate({ params: z.object({ tenantId: z.string().uuid() }) }),
  asyncHandler(async (req, res) => {
    assertTenantAccess(req, req.params.tenantId);
    const rec = await platform.tenantDatabase.findUnique({ where: { tenantId: req.params.tenantId } });
    if (!rec) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Tenant database not found');
    const ok = await databaseExists(config, rec.databaseName);
    const size = ok ? await databaseSize(config, rec.databaseName) : 0;
    await platform.tenantDatabase.update({
      where: { id: rec.id },
      data: { status: ok ? 'HEALTHY' : 'UNREACHABLE', sizeBytes: BigInt(size), lastHealthAt: new Date() },
    });
    res.json({ ok, databaseName: rec.databaseName, sizeBytes: size, checkedAt: new Date().toISOString() });
  }),
);

// ----------------------------------------------------------------- migrations
export const migrations = Router();

migrations.get(
  '/',
  view,
  asyncHandler(async (req, res) => {
    const restricted = req.user.restrictedTenantIds;
    const dbs = await platform.tenantDatabase.findMany({
      where: restricted?.length ? { tenantId: { in: restricted } } : {},
      include: { tenant: { select: { id: true, businessName: true, status: true } } },
    });
    const list = await Promise.all(
      dbs.map(async (d) => {
        const s = await getMigrationStatus(config, d.databaseName);
        return {
          tenantId: d.tenantId,
          customer: d.tenant.businessName,
          database: d.databaseName,
          currentVersion: s.currentVersion ?? '0.0.0',
          latestVersion: s.latestVersion ?? '0.0.0',
          pendingCount: s.pending?.length ?? 0,
          failedCount: s.failed?.length ?? 0,
          status: s.status ?? 'UNREACHABLE',
          error: s.error,
        };
      }),
    );
    res.json(list);
  }),
);

migrations.get(
  '/:tenantId/history',
  view,
  validate({ params: z.object({ tenantId: z.string().uuid() }) }),
  asyncHandler(async (req, res) => {
    assertTenantAccess(req, req.params.tenantId);
    const [logs, db] = await Promise.all([
      platform.tenantMigrationLog.findMany({ where: { tenantId: req.params.tenantId }, orderBy: { startedAt: 'desc' }, take: 50 }),
      platform.tenantDatabase.findUnique({ where: { tenantId: req.params.tenantId } }),
    ]);
    const live = db ? await getMigrationStatus(config, db.databaseName) : null;
    res.json({ logs, live });
  }),
);

async function runForTenant(req, tenantId) {
  assertTenantAccess(req, tenantId);
  const rec = await platform.tenantDatabase.findUnique({ where: { tenantId } });
  if (!rec) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Tenant database not found');
  const logRow = await platform.tenantMigrationLog.create({
    data: { tenantId, migration: 'pending-deploy', status: 'RUNNING' },
  });
  const res = await migrateTenant(config, rec.databaseName);
  await platform.tenantMigrationLog.update({
    where: { id: logRow.id },
    data: {
      migration: res.after?.applied?.at(-1) ?? 'none',
      status: res.ok ? 'SUCCEEDED' : 'FAILED',
      error: res.ok ? null : res.error || res.output?.slice(0, 500),
      finishedAt: new Date(),
    },
  });
  if (res.after) {
    await platform.tenantDatabaseVersion.create({
      data: {
        tenantId,
        version: res.after.currentVersion ?? '0.0.0',
        lastMigration: res.after.applied?.at(-1) ?? null,
        status: res.ok ? res.after.status : 'FAILED',
      },
    });
  }
  await audit(req, res.ok ? 'migration.succeeded' : 'migration.failed', {
    entity: 'tenant_database',
    entityId: rec.id,
    tenantId,
    meta: { error: res.error },
  });
  return { tenantId, database: rec.databaseName, ...res };
}

migrations.post(
  '/:tenantId/run',
  manage,
  validate({ params: z.object({ tenantId: z.string().uuid() }) }),
  asyncHandler(async (req, res) => {
    const r = await runForTenant(req, req.params.tenantId);
    res.status(r.ok ? 200 : 422).json(r);
  }),
);

migrations.post(
  '/:tenantId/retry',
  manage,
  validate({ params: z.object({ tenantId: z.string().uuid() }) }),
  asyncHandler(async (req, res) => {
    const r = await runForTenant(req, req.params.tenantId);
    res.status(r.ok ? 200 : 422).json(r);
  }),
);

migrations.post(
  '/run-batch',
  manage,
  validate({ body: z.object({ tenantIds: z.array(z.string().uuid()).optional() }) }),
  asyncHandler(async (req, res) => {
    let ids = req.body.tenantIds;
    if (!ids?.length) {
      const all = await platform.tenantDatabase.findMany({ select: { tenantId: true } });
      ids = all.map((d) => d.tenantId);
    }
    const results = [];
    for (const tid of ids) {
      results.push(await runForTenant(req, tid));
    }
    res.json({ results });
  }),
);

// -------------------------------------------------------------------- backups
export const backups = Router();

const BACKUP_DIR = path.resolve(process.cwd(), 'storage/backups');

backups.get(
  '/',
  view,
  asyncHandler(async (req, res) => {
    const restricted = req.user.restrictedTenantIds;
    const rows = await platform.databaseBackup.findMany({
      where: restricted?.length ? { tenantId: { in: restricted } } : {},
      include: { tenant: { select: { id: true, businessName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json(rows.map((b) => ({ ...b, sizeBytes: b.sizeBytes ? Number(b.sizeBytes) : 0 })));
  }),
);

backups.post(
  '/:tenantId',
  manage,
  validate({ params: z.object({ tenantId: z.string().uuid() }) }),
  asyncHandler(async (req, res) => {
    assertTenantAccess(req, req.params.tenantId);
    const rec = await platform.tenantDatabase.findUnique({ where: { tenantId: req.params.tenantId } });
    if (!rec) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Tenant database not found');
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const file = path.join(BACKUP_DIR, `${rec.databaseName}_${Date.now()}.json`);
    const c = new pg.Client({ connectionString: tenantUrl(config, rec.databaseName) });
    await c.connect();
    const dump = { database: rec.databaseName, createdAt: new Date().toISOString(), tables: {} };
    try {
      const t = await c.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename");
      for (const row of t.rows) {
        const data = await c.query(`SELECT * FROM "${row.tablename}"`);
        dump.tables[row.tablename] = data.rows;
      }
    } finally {
      await c.end();
    }
    fs.writeFileSync(file, JSON.stringify(dump));
    const stat = fs.statSync(file);
    const b = await platform.databaseBackup.create({
      data: { tenantId: req.params.tenantId, filePath: file, sizeBytes: BigInt(stat.size), status: 'COMPLETED' },
    });
    await audit(req, 'backup.create', { entity: 'database_backup', entityId: b.id, tenantId: req.params.tenantId });
    res.status(201).json({ ...b, sizeBytes: Number(b.sizeBytes) });
  }),
);

backups.post(
  '/:id/restore',
  manage,
  validate({ params: z.object({ id: z.string().uuid() }) }),
  asyncHandler(async (req, res) => {
    const b = await platform.databaseBackup.findUnique({ where: { id: req.params.id } });
    if (!b) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Backup not found');
    assertTenantAccess(req, b.tenantId);
    if (!fs.existsSync(b.filePath)) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Backup file missing on disk');
    const dump = JSON.parse(fs.readFileSync(b.filePath, 'utf8'));
    const rec = await platform.tenantDatabase.findUnique({ where: { tenantId: b.tenantId } });
    const c = adminClient(config, rec.databaseName);
    await c.connect();
    try {
      await c.query('BEGIN');
      await c.query("SET session_replication_role = 'replica'");
      for (const [table, rows] of Object.entries(dump.tables)) {
        if (table === '_prisma_migrations') continue;
        await c.query(`TRUNCATE TABLE "${table}" CASCADE`);
        for (const r of rows) {
          const cols = Object.keys(r);
          if (!cols.length) continue;
          const placeholders = cols.map((_, i) => `$${i + 1}`).join(',');
          await c.query(
            `INSERT INTO "${table}" (${cols.map((x) => `"${x}"`).join(',')}) VALUES (${placeholders})`,
            cols.map((k) => r[k]),
          );
        }
      }
      await c.query("SET session_replication_role = 'origin'");
      await c.query('COMMIT');
    } catch (e) {
      await c.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      await c.end();
    }
    await audit(req, 'backup.restore', { entity: 'database_backup', entityId: b.id, tenantId: b.tenantId });
    res.json({ ok: true, restoredTables: Object.keys(dump.tables).length });
  }),
);

// --------------------------------------------------------------- provisioning
export const provisioning = Router();

provisioning.get(
  '/',
  view,
  asyncHandler(async (_req, res) => {
    const jobs = await platform.provisioningJob.findMany({
      include: { tenant: { select: { id: true, businessName: true, status: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json(jobs);
  }),
);

provisioning.post(
  '/:tenantId/retry',
  manage,
  validate({ params: z.object({ tenantId: z.string().uuid() }) }),
  asyncHandler(async (req, res) => {
    assertTenantAccess(req, req.params.tenantId);
    const result = await provisionTenant(req.params.tenantId);
    await audit(req, 'provisioning.retry', { entity: 'tenant', entityId: req.params.tenantId, tenantId: req.params.tenantId, meta: result });
    res.status(result.ok ? 200 : 422).json(result);
  }),
);
