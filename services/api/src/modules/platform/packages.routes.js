import { Router } from 'express';
import { z } from 'zod';
import { AppError, ERROR_CODES, ERP_MODULE_CATALOG } from '@scotbridge/shared';
import { platform } from '../../lib/db.js';
import { asyncHandler, validate } from '../../lib/http.js';
import { requirePermission } from '../../middleware/platformAuth.js';
import { audit } from '../../lib/audit.js';
import { idParam } from '../../lib/schemas.js';

const router = Router();
const view = requirePermission('features.manage', 'industries.view', 'tenants.view');
const manage = requirePermission('features.manage', 'industries.manage');

const VALID_KEYS = new Set(ERP_MODULE_CATALOG.map((m) => m.key));

const packageBody = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().max(400).nullable().optional(),
  price: z.coerce.number().min(0).default(0),
  enabledModules: z.array(z.string()).refine((a) => a.every((k) => VALID_KEYS.has(k)), 'Invalid module key'),
  limits: z.object({
    maxFirms: z.coerce.number().int().min(1).default(1),
    maxBranches: z.coerce.number().int().min(1).default(2),
    maxStaff: z.coerce.number().int().min(1).default(10),
    maxProducts: z.coerce.number().int().min(1).default(1000),
    maxWarehouses: z.coerce.number().int().min(1).default(1),
    maxStorageMb: z.coerce.number().int().min(100).default(1024),
    maxDevices: z.coerce.number().int().min(1).default(5),
  }),
  mobileAppAccess: z.boolean().default(true),
  isActive: z.boolean().default(true),
});

router.get('/catalog', view, (_req, res) => {
  res.json(ERP_MODULE_CATALOG);
});

router.get(
  '/',
  view,
  asyncHandler(async (_req, res) => {
    const rows = await platform.featurePackage.findMany({
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { tenants: true } } },
    });
    res.json(rows.map((r) => ({ ...r, price: Number(r.price) })));
  }),
);

router.post(
  '/',
  manage,
  validate({ body: packageBody }),
  asyncHandler(async (req, res) => {
    const pkg = await platform.featurePackage.create({ data: req.body }).catch((e) => {
      if (e.code === 'P2002') throw new AppError(409, ERROR_CODES.CONFLICT, 'Package name already exists');
      throw e;
    });
    await audit(req, 'package.create', { entity: 'feature_package', entityId: pkg.id });
    res.status(201).json({ ...pkg, price: Number(pkg.price) });
  }),
);

router.put(
  '/:id',
  manage,
  validate({ params: idParam, body: packageBody.partial() }),
  asyncHandler(async (req, res) => {
    const pkg = await platform.featurePackage.update({ where: { id: req.params.id }, data: req.body }).catch((e) => {
      if (e.code === 'P2025') throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Package not found');
      throw e;
    });
    await audit(req, 'package.update', { entity: 'feature_package', entityId: pkg.id });
    res.json({ ...pkg, price: Number(pkg.price) });
  }),
);

router.delete(
  '/:id',
  manage,
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    await platform.tenant.updateMany({ where: { packageId: req.params.id }, data: { packageId: null } });
    await platform.featurePackage.delete({ where: { id: req.params.id } });
    await audit(req, 'package.delete', { entity: 'feature_package', entityId: req.params.id });
    res.json({ ok: true });
  }),
);

router.post(
  '/:id/apply/:tenantId',
  manage,
  validate({ params: z.object({ id: z.string().uuid(), tenantId: z.string().uuid() }) }),
  asyncHandler(async (req, res) => {
    const pkg = await platform.featurePackage.findUnique({ where: { id: req.params.id } });
    if (!pkg) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Package not found');
    const lim = pkg.limits || {};
    await platform.$transaction([
      platform.tenant.update({
        where: { id: req.params.tenantId },
        data: { packageId: pkg.id, mobileAppAccess: pkg.mobileAppAccess },
      }),
      platform.tenantLimit.upsert({
        where: { tenantId: req.params.tenantId },
        update: lim,
        create: { tenantId: req.params.tenantId, ...lim },
      }),
    ]);
    await audit(req, 'package.apply', { entity: 'tenant', entityId: req.params.tenantId, tenantId: req.params.tenantId, meta: { packageId: pkg.id, packageName: pkg.name } });
    res.json({ ok: true });
  }),
);

export default router;
