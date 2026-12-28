import { Router } from 'express';
import { z } from 'zod';
import { AppError, ERROR_CODES } from '@scotbridge/shared';
import { platform } from '../../lib/db.js';
import { asyncHandler, validate, paging, paged } from '../../lib/http.js';
import { requirePermission } from '../../middleware/platformAuth.js';
import { audit } from '../../lib/audit.js';
import { idParam, listQuery } from '../../lib/schemas.js';

const router = Router();
const view = requirePermission('leads.view', 'leads.manage');
const manage = requirePermission('leads.manage');

const LEAD_STATUS = ['NEW', 'CONTACTED', 'DEMO_SCHEDULED', 'QUALIFIED', 'CONVERTED', 'LOST'];

router.get(
  '/',
  view,
  validate({ query: listQuery.extend({ status: z.enum(LEAD_STATUS).optional() }) }),
  asyncHandler(async (req, res) => {
    const p = paging(req.query);
    const where = {
      ...(req.query.status ? { status: req.query.status } : {}),
      ...(req.query.search
        ? {
            OR: [
              { name: { contains: req.query.search, mode: 'insensitive' } },
              { email: { contains: req.query.search, mode: 'insensitive' } },
              { phone: { contains: req.query.search, mode: 'insensitive' } },
              { businessName: { contains: req.query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      platform.lead.findMany({ where, skip: p.skip, take: p.take, orderBy: { createdAt: 'desc' } }),
      platform.lead.count({ where }),
    ]);
    res.json(paged(items, total, p));
  }),
);

router.post(
  '/',
  manage,
  validate({
    body: z.object({
      name: z.string().trim().min(2).max(120),
      email: z.string().trim().email().nullable().optional(),
      phone: z.string().trim().max(30).nullable().optional(),
      businessName: z.string().trim().max(160).nullable().optional(),
      industry: z.string().trim().max(80).nullable().optional(),
      message: z.string().max(4000).nullable().optional(),
      source: z.string().max(40).default('MANUAL'),
      status: z.enum(LEAD_STATUS).default('NEW'),
      notes: z.string().max(4000).nullable().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const lead = await platform.lead.create({ data: req.body });
    await audit(req, 'lead.create', { entity: 'lead', entityId: lead.id });
    res.status(201).json(lead);
  }),
);

router.patch(
  '/:id',
  manage,
  validate({
    params: idParam,
    body: z.object({
      status: z.enum(LEAD_STATUS).optional(),
      notes: z.string().max(4000).nullable().optional(),
      assignedToId: z.string().uuid().nullable().optional(),
      convertedTenantId: z.string().uuid().nullable().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const lead = await platform.lead.update({ where: { id: req.params.id }, data: req.body }).catch((e) => {
      if (e.code === 'P2025') throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Lead not found');
      throw e;
    });
    await audit(req, 'lead.update', { entity: 'lead', entityId: lead.id, meta: req.body });
    res.json(lead);
  }),
);

router.delete(
  '/:id',
  manage,
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    await platform.lead.delete({ where: { id: req.params.id } }).catch((e) => {
      if (e.code === 'P2025') throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Lead not found');
      throw e;
    });
    await audit(req, 'lead.delete', { entity: 'lead', entityId: req.params.id });
    res.json({ ok: true });
  }),
);

export default router;
