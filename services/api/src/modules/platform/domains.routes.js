import { Router } from 'express';
import { z } from 'zod';
import { AppError, ERROR_CODES } from '@scotbridge/shared';
import { platform } from '../../lib/db.js';
import { asyncHandler, validate, paging, paged } from '../../lib/http.js';
import { requirePermission, assertTenantAccess } from '../../middleware/platformAuth.js';
import { audit } from '../../lib/audit.js';
import { idParam, listQuery } from '../../lib/schemas.js';

const router = Router();
const view = requirePermission('domains.view', 'domains.manage');
const manage = requirePermission('domains.manage');

router.get(
  '/',
  view,
  validate({ query: listQuery.extend({ tenantId: z.string().uuid().optional() }) }),
  asyncHandler(async (req, res) => {
    const p = paging(req.query);
    const where = {
      ...(req.query.tenantId ? { tenantId: req.query.tenantId } : {}),
      ...(req.query.search ? { host: { contains: req.query.search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await Promise.all([
      platform.tenantDomain.findMany({
        where,
        skip: p.skip,
        take: p.take,
        orderBy: { createdAt: 'desc' },
        include: { tenant: { select: { id: true, businessName: true, status: true } } },
      }),
      platform.tenantDomain.count({ where }),
    ]);
    res.json(paged(items, total, p));
  }),
);

router.post(
  '/',
  manage,
  validate({
    body: z.object({
      tenantId: z.string().uuid(),
      host: z.string().trim().toLowerCase().min(3).max(120),
      isCustom: z.boolean().default(true),
      isPrimary: z.boolean().default(false),
    }),
  }),
  asyncHandler(async (req, res) => {
    assertTenantAccess(req, req.body.tenantId);
    const d = await platform.tenantDomain
      .create({ data: { ...req.body, verified: !req.body.isCustom, sslStatus: req.body.isCustom ? 'PENDING' : 'LOCAL' } })
      .catch((e) => {
        if (e.code === 'P2002') throw new AppError(409, ERROR_CODES.CONFLICT, 'Domain already mapped');
        throw e;
      });
    await audit(req, 'domain.create', { entity: 'tenant_domain', entityId: d.id, tenantId: d.tenantId });
    res.status(201).json(d);
  }),
);

router.put(
  '/:id',
  manage,
  validate({
    params: idParam,
    body: z.object({
      host: z.string().trim().toLowerCase().min(3).max(120).optional(),
      verified: z.boolean().optional(),
      sslStatus: z.enum(['NONE', 'LOCAL', 'PENDING', 'ACTIVE', 'FAILED']).optional(),
      isActive: z.boolean().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const d = await platform.tenantDomain.update({ where: { id: req.params.id }, data: req.body }).catch((e) => {
      if (e.code === 'P2025') throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Domain not found');
      if (e.code === 'P2002') throw new AppError(409, ERROR_CODES.CONFLICT, 'Domain already mapped');
      throw e;
    });
    await audit(req, 'domain.update', { entity: 'tenant_domain', entityId: d.id, tenantId: d.tenantId, meta: req.body });
    res.json(d);
  }),
);

router.delete(
  '/:id',
  manage,
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const d = await platform.tenantDomain.findUnique({ where: { id: req.params.id } });
    if (!d) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Domain not found');
    if (d.isPrimary) throw new AppError(400, ERROR_CODES.VALIDATION, 'Cannot delete primary subdomain');
    await platform.tenantDomain.delete({ where: { id: d.id } });
    await audit(req, 'domain.delete', { entity: 'tenant_domain', entityId: d.id, tenantId: d.tenantId });
    res.json({ ok: true });
  }),
);

export default router;
