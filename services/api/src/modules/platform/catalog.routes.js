import { Router } from 'express';
import { z } from 'zod';
import { AppError, ERROR_CODES } from '@scotbridge/shared';
import { platform } from '../../lib/db.js';
import { asyncHandler, validate, paging, paged } from '../../lib/http.js';
import { requirePermission } from '../../middleware/platformAuth.js';
import { audit } from '../../lib/audit.js';
import { idParam, listQuery } from '../../lib/schemas.js';

const view = requirePermission('industries.view', 'industries.manage');
const manage = requirePermission('industries.manage');
const code = z.string().trim().min(2).max(40).regex(/^[A-Z0-9_]+$/, 'Use UPPER_CASE letters, digits and _');

function orderBy(q, allowed, fallback) {
  return allowed.includes(q.sort) ? { [q.sort]: q.dir ?? 'asc' } : fallback;
}

function notFound(what) {
  return new AppError(404, ERROR_CODES.NOT_FOUND, `${what} not found`);
}

function uniqueGuard(e, msg) {
  if (e.code === 'P2002') throw new AppError(409, ERROR_CODES.CONFLICT, msg);
  throw e;
}

// ----------------------------------------------------------------- industries
export const industries = Router();

industries.get(
  '/',
  view,
  validate({ query: listQuery }),
  asyncHandler(async (req, res) => {
    const p = paging(req.query);
    const where = req.query.search
      ? { OR: [{ name: { contains: req.query.search, mode: 'insensitive' } }, { code: { contains: req.query.search, mode: 'insensitive' } }] }
      : {};
    const [items, total] = await Promise.all([
      platform.industry.findMany({
        where,
        skip: p.skip,
        take: p.take,
        orderBy: orderBy(req.query, ['name', 'code', 'createdAt'], { name: 'asc' }),
        include: { _count: { select: { tenants: true, modules: true, features: true } } },
      }),
      platform.industry.count({ where }),
    ]);
    res.json(paged(items, total, p));
  }),
);

industries.get(
  '/:id',
  view,
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const i = await platform.industry.findUnique({
      where: { id: req.params.id },
      include: { modules: { include: { module: true } }, features: { include: { feature: true } } },
    });
    if (!i) throw notFound('Industry');
    res.json({ ...i, moduleIds: i.modules.map((m) => m.moduleId), featureIds: i.features.map((f) => f.featureId) });
  }),
);

const industryBody = z.object({
  code,
  name: z.string().trim().min(2).max(80),
  logoUrl: z.string().url().max(500).nullable().optional(),
  description: z.string().max(500).nullable().optional(),
  isActive: z.boolean().optional(),
  fieldConfig: z.array(z.object({ key: z.string().min(1), label: z.string().min(1), type: z.enum(['text', 'number', 'date', 'select', 'boolean']), options: z.array(z.string()).optional() })).nullable().optional(),
});

industries.post(
  '/',
  manage,
  validate({ body: industryBody }),
  asyncHandler(async (req, res) => {
    const i = await platform.industry.create({ data: req.body }).catch((e) => uniqueGuard(e, 'Industry code already exists'));
    await audit(req, 'industry.create', { entity: 'industry', entityId: i.id });
    res.status(201).json(i);
  }),
);

industries.put(
  '/:id',
  manage,
  validate({ params: idParam, body: industryBody.partial().omit({ code: true }) }),
  asyncHandler(async (req, res) => {
    const i = await platform.industry.update({ where: { id: req.params.id }, data: req.body }).catch((e) => {
      if (e.code === 'P2025') throw notFound('Industry');
      throw e;
    });
    await audit(req, 'industry.update', { entity: 'industry', entityId: i.id });
    res.json(i);
  }),
);

industries.put(
  '/:id/modules',
  manage,
  validate({ params: idParam, body: z.object({ moduleIds: z.array(z.string().uuid()) }) }),
  asyncHandler(async (req, res) => {
    await platform.$transaction([
      platform.industryModule.deleteMany({ where: { industryId: req.params.id } }),
      platform.industryModule.createMany({ data: req.body.moduleIds.map((moduleId) => ({ industryId: req.params.id, moduleId })) }),
    ]);
    await audit(req, 'industry.map_modules', { entity: 'industry', entityId: req.params.id, meta: req.body });
    res.json({ ok: true });
  }),
);

industries.put(
  '/:id/features',
  manage,
  validate({ params: idParam, body: z.object({ featureIds: z.array(z.string().uuid()) }) }),
  asyncHandler(async (req, res) => {
    await platform.$transaction([
      platform.industryFeature.deleteMany({ where: { industryId: req.params.id } }),
      platform.industryFeature.createMany({ data: req.body.featureIds.map((featureId) => ({ industryId: req.params.id, featureId })) }),
    ]);
    await audit(req, 'industry.map_features', { entity: 'industry', entityId: req.params.id, meta: req.body });
    res.json({ ok: true });
  }),
);

// -------------------------------------------------------------------- modules
export const modules = Router();

const moduleBody = z.object({ code, name: z.string().trim().min(2).max(80), isActive: z.boolean().optional() });

modules.get(
  '/',
  view,
  validate({ query: listQuery }),
  asyncHandler(async (req, res) => {
    const p = paging(req.query);
    const where = req.query.search ? { name: { contains: req.query.search, mode: 'insensitive' } } : {};
    const [items, total] = await Promise.all([
      platform.module.findMany({
        where,
        skip: p.skip,
        take: p.take,
        orderBy: orderBy(req.query, ['name', 'code'], { name: 'asc' }),
        include: { _count: { select: { industries: true, features: true } } },
      }),
      platform.module.count({ where }),
    ]);
    res.json(paged(items, total, p));
  }),
);

modules.post(
  '/',
  manage,
  validate({ body: moduleBody }),
  asyncHandler(async (req, res) => {
    const m = await platform.module.create({ data: req.body }).catch((e) => uniqueGuard(e, 'Module code already exists'));
    await audit(req, 'module.create', { entity: 'module', entityId: m.id });
    res.status(201).json(m);
  }),
);

modules.put(
  '/:id',
  manage,
  validate({ params: idParam, body: moduleBody.partial().omit({ code: true }) }),
  asyncHandler(async (req, res) => {
    const m = await platform.module.update({ where: { id: req.params.id }, data: req.body }).catch((e) => {
      if (e.code === 'P2025') throw notFound('Module');
      throw e;
    });
    await audit(req, 'module.update', { entity: 'module', entityId: m.id });
    res.json(m);
  }),
);

// ------------------------------------------------------------------- features
export const features = Router();

const featureBody = z.object({
  code,
  name: z.string().trim().min(2).max(80),
  moduleId: z.string().uuid().nullable().optional(),
  isActive: z.boolean().optional(),
});

features.get(
  '/',
  view,
  validate({ query: listQuery.extend({ moduleId: z.string().uuid().optional(), industryId: z.string().uuid().optional() }) }),
  asyncHandler(async (req, res) => {
    const p = paging(req.query);
    const where = {
      ...(req.query.moduleId ? { moduleId: req.query.moduleId } : {}),
      ...(req.query.industryId ? { industries: { some: { industryId: req.query.industryId } } } : {}),
      ...(req.query.search ? { name: { contains: req.query.search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await Promise.all([
      platform.feature.findMany({
        where,
        skip: p.skip,
        take: p.take,
        orderBy: orderBy(req.query, ['name', 'code'], { name: 'asc' }),
        include: { module: { select: { id: true, name: true } }, _count: { select: { tenants: { where: { enabled: true } }, industries: true } } },
      }),
      platform.feature.count({ where }),
    ]);
    res.json(paged(items.map((f) => ({ ...f, usage: f._count.tenants })), total, p));
  }),
);

features.post(
  '/',
  manage,
  validate({ body: featureBody }),
  asyncHandler(async (req, res) => {
    const f = await platform.feature.create({ data: req.body }).catch((e) => uniqueGuard(e, 'Feature code already exists'));
    await audit(req, 'feature.create', { entity: 'feature', entityId: f.id });
    res.status(201).json(f);
  }),
);

features.put(
  '/:id',
  manage,
  validate({ params: idParam, body: featureBody.partial().omit({ code: true }) }),
  asyncHandler(async (req, res) => {
    const f = await platform.feature.update({ where: { id: req.params.id }, data: req.body }).catch((e) => {
      if (e.code === 'P2025') throw notFound('Feature');
      throw e;
    });
    await audit(req, 'feature.update', { entity: 'feature', entityId: f.id });
    res.json(f);
  }),
);

features.put(
  '/:id/industries',
  manage,
  validate({ params: idParam, body: z.object({ industryIds: z.array(z.string().uuid()) }) }),
  asyncHandler(async (req, res) => {
    await platform.$transaction([
      platform.industryFeature.deleteMany({ where: { featureId: req.params.id } }),
      platform.industryFeature.createMany({ data: req.body.industryIds.map((industryId) => ({ featureId: req.params.id, industryId })) }),
    ]);
    await audit(req, 'feature.map_industries', { entity: 'feature', entityId: req.params.id, meta: req.body });
    res.json({ ok: true });
  }),
);
