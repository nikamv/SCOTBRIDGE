import { Router } from 'express';
import { z } from 'zod';
import { platform, tenants as tenantPool } from '../../lib/db.js';
import { asyncHandler, validate, paging, paged } from '../../lib/http.js';
import { requirePermission } from '../../middleware/platformAuth.js';
import { audit } from '../../lib/audit.js';
import { listQuery } from '../../lib/schemas.js';

export const dashboard = Router();

dashboard.get(
  '/',
  requirePermission('dashboard.view'),
  asyncHandler(async (_req, res) => {
    const [tenants, dbs, industries, recentAudit] = await Promise.all([
      platform.tenant.findMany({ select: { id: true, status: true, industryId: true } }),
      platform.tenantDatabase.findMany({ select: { status: true, sizeBytes: true } }),
      platform.industry.findMany({ select: { id: true, name: true, code: true, _count: { select: { tenants: true } } } }),
      platform.platformAuditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 15,
        include: { user: { select: { id: true, name: true, email: true } } },
      }),
    ]);

    // Aggregate firms, branches, staff across active tenants (best-effort)
    let totalFirms = 0;
    let totalBranches = 0;
    let totalStaff = 0;
    for (const t of tenants.filter((x) => x.status === 'ACTIVE')) {
      try {
        const db = await tenantPool.forTenant(t.id);
        const [f, b, u] = await Promise.all([db.firm.count(), db.branch.count(), db.user.count()]);
        totalFirms += f;
        totalBranches += b;
        totalStaff += u;
      } catch {
        // skip unreachable tenant DB
      }
    }

    const totalStorageBytes = dbs.reduce((acc, d) => acc + Number(d.sizeBytes ?? 0), 0);
    const healthyDbs = dbs.filter((d) => d.status === 'HEALTHY').length;

    res.json({
      customers: {
        total: tenants.length,
        active: tenants.filter((t) => t.status === 'ACTIVE').length,
        inactive: tenants.filter((t) => t.status === 'INACTIVE').length,
        blocked: tenants.filter((t) => t.status === 'BLOCKED' || t.status === 'SUSPENDED').length,
      },
      totals: {
        firms: totalFirms,
        branches: totalBranches,
        staff: totalStaff,
        databases: dbs.length,
        healthyDatabases: healthyDbs,
        storageBytes: totalStorageBytes,
      },
      byIndustry: industries.map((i) => ({ id: i.id, code: i.code, name: i.name, count: i._count.tenants })),
      recentActivities: recentAudit,
    });
  }),
);

// -------------------------------------------------------------------- reports
export const reports = Router();

reports.get(
  '/:type',
  requirePermission('reports.view'),
  asyncHandler(async (req, res) => {
    const { type } = req.params;
    if (type === 'customers' || type === 'status') {
      const rows = await platform.tenant.findMany({
        include: { industry: { select: { name: true, code: true } }, database: { select: { databaseName: true, status: true, sizeBytes: true } } },
        orderBy: { createdAt: 'desc' },
      });
      return res.json(rows.map((r) => ({ ...r, database: r.database ? { ...r.database, sizeBytes: Number(r.database.sizeBytes ?? 0) } : null })));
    }
    if (type === 'industries') {
      return res.json(await platform.industry.findMany({ include: { _count: { select: { tenants: true, modules: true, features: true } } } }));
    }
    if (type === 'storage' || type === 'databases') {
      const rows = await platform.tenantDatabase.findMany({ include: { tenant: { select: { businessName: true, status: true } } } });
      return res.json(rows.map((r) => ({ ...r, sizeBytes: Number(r.sizeBytes ?? 0) })));
    }
    if (type === 'feature-usage') {
      const rows = await platform.feature.findMany({ include: { _count: { select: { tenants: { where: { enabled: true } } } } } });
      return res.json(rows.map((r) => ({ id: r.id, code: r.code, name: r.name, activeTenants: r._count.tenants })));
    }
    if (type === 'logins') {
      return res.json(await platform.platformLoginLog.findMany({ orderBy: { createdAt: 'desc' }, take: 200 }));
    }
    if (type === 'audit') {
      return res.json(await platform.platformAuditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 200 }));
    }
    res.json([]);
  }),
);

// ----------------------------------------------------------------- audit logs
export const auditLogs = Router();

auditLogs.get(
  '/',
  requirePermission('audit.view'),
  validate({ query: listQuery.extend({ tenantId: z.string().uuid().optional() }) }),
  asyncHandler(async (req, res) => {
    const p = paging(req.query);
    const where = {
      ...(req.query.tenantId ? { tenantId: req.query.tenantId } : {}),
      ...(req.query.search ? { action: { contains: req.query.search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await Promise.all([
      platform.platformAuditLog.findMany({
        where,
        skip: p.skip,
        take: p.take,
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { id: true, name: true, email: true } } },
      }),
      platform.platformAuditLog.count({ where }),
    ]);
    res.json(paged(items, total, p));
  }),
);

// ------------------------------------------------------------ system settings
export const settings = Router();

settings.get(
  '/',
  requirePermission('settings.view', 'settings.manage'),
  asyncHandler(async (_req, res) => {
    const rows = await platform.systemSetting.findMany();
    res.json(Object.fromEntries(rows.map((r) => [r.key, r.value])));
  }),
);

settings.put(
  '/',
  requirePermission('settings.manage'),
  validate({ body: z.record(z.string(), z.any()) }),
  asyncHandler(async (req, res) => {
    for (const [key, value] of Object.entries(req.body)) {
      await platform.systemSetting.upsert({ where: { key }, update: { value }, create: { key, value } });
    }
    await audit(req, 'settings.update', { entity: 'system_settings', meta: { keys: Object.keys(req.body) } });
    res.json({ ok: true });
  }),
);
