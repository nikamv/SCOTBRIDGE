import { Router } from 'express';
import { z } from 'zod';
import { AppError, ERROR_CODES } from '@scotbridge/shared';
import { platform } from '../../lib/db.js';
import { asyncHandler, validate, paging, paged } from '../../lib/http.js';
import { requirePermission, assertTenantAccess } from '../../middleware/platformAuth.js';
import { audit } from '../../lib/audit.js';
import { idParam, listQuery } from '../../lib/schemas.js';

const router = Router();
const view = requirePermission('support.view', 'support.manage');
const manage = requirePermission('support.manage');

router.get(
  '/',
  view,
  validate({ query: listQuery.extend({ status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional() }) }),
  asyncHandler(async (req, res) => {
    const p = paging(req.query);
    const where = {
      ...(req.query.status ? { status: req.query.status } : {}),
      ...(req.query.search ? { subject: { contains: req.query.search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await Promise.all([
      platform.supportTicket.findMany({
        where,
        skip: p.skip,
        take: p.take,
        orderBy: { createdAt: 'desc' },
        include: {
          tenant: { select: { id: true, businessName: true } },
          assignee: { select: { id: true, name: true, email: true } },
        },
      }),
      platform.supportTicket.count({ where }),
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
      subject: z.string().trim().min(3).max(160),
      body: z.string().trim().min(3).max(5000),
      priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
      assigneeId: z.string().uuid().nullable().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    assertTenantAccess(req, req.body.tenantId);
    const t = await platform.supportTicket.create({ data: req.body });
    await audit(req, 'support.create', { entity: 'support_ticket', entityId: t.id, tenantId: t.tenantId });
    res.status(201).json(t);
  }),
);

router.put(
  '/:id',
  manage,
  validate({
    params: idParam,
    body: z.object({
      subject: z.string().trim().min(3).max(160).optional(),
      body: z.string().trim().min(3).max(5000).optional(),
      status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional(),
      priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
      assigneeId: z.string().uuid().nullable().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const data = { ...req.body };
    if (data.status === 'RESOLVED') data.resolvedAt = new Date();
    const t = await platform.supportTicket
      .update({
        where: { id: req.params.id },
        data,
        include: {
          tenant: { select: { id: true, businessName: true } },
          assignee: { select: { id: true, name: true, email: true } },
        },
      })
      .catch((e) => {
        if (e.code === 'P2025') throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Ticket not found');
        throw e;
      });
    await audit(req, 'support.update', { entity: 'support_ticket', entityId: t.id, tenantId: t.tenantId, meta: data });
    res.json(t);
  }),
);

router.delete(
  '/:id',
  manage,
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const t = await platform.supportTicket.delete({ where: { id: req.params.id } }).catch((e) => {
      if (e.code === 'P2025') throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Ticket not found');
      throw e;
    });
    await audit(req, 'support.delete', { entity: 'support_ticket', entityId: t.id, tenantId: t.tenantId });
    res.json({ ok: true });
  }),
);

router.post(
  '/:id/reply',
  manage,
  validate({ params: idParam, body: z.object({ message: z.string().trim().min(1).max(4000) }) }),
  asyncHandler(async (req, res) => {
    const existing = await platform.supportTicket.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Ticket not found');
    const replies = Array.isArray(existing.replies) ? existing.replies : [];
    replies.push({ authorId: req.user.id, authorName: req.user.name, message: req.body.message, at: new Date().toISOString() });
    const t = await platform.supportTicket.update({
      where: { id: existing.id },
      data: { replies },
      include: {
        tenant: { select: { id: true, businessName: true } },
        assignee: { select: { id: true, name: true, email: true } },
      },
    });
    await audit(req, 'support.reply', { entity: 'support_ticket', entityId: t.id, tenantId: t.tenantId });
    res.json(t);
  }),
);

export default router;
