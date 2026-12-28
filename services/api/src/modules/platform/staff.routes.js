import { Router } from 'express';
import { z } from 'zod';
import { AppError, ERROR_CODES, PLATFORM_PERMISSIONS } from '@scotbridge/shared';
import { platform } from '../../lib/db.js';
import { asyncHandler, validate, paging, paged } from '../../lib/http.js';
import { requirePermission } from '../../middleware/platformAuth.js';
import { audit } from '../../lib/audit.js';
import { idParam, listQuery, passwordSchema, mobileSchema } from '../../lib/schemas.js';
import { hashPassword } from '../../lib/password.js';

const view = requirePermission('staff.view', 'staff.manage');
const manage = requirePermission('staff.manage');

export const staff = Router();

const shape = (u) => ({
  id: u.id,
  email: u.email,
  name: u.name,
  mobile: u.mobile,
  isActive: u.isActive,
  mfaEnabled: u.mfaEnabled,
  restrictedTenantIds: u.restrictedTenantIds,
  createdAt: u.createdAt,
  roles: u.roles?.map((r) => ({ id: r.role.id, name: r.role.name })) ?? [],
});

staff.get(
  '/',
  view,
  validate({ query: listQuery }),
  asyncHandler(async (req, res) => {
    const p = paging(req.query);
    const where = req.query.search
      ? { OR: [{ name: { contains: req.query.search, mode: 'insensitive' } }, { email: { contains: req.query.search, mode: 'insensitive' } }] }
      : {};
    const [items, total] = await Promise.all([
      platform.saUser.findMany({ where, skip: p.skip, take: p.take, orderBy: { createdAt: 'desc' }, include: { roles: { include: { role: true } } } }),
      platform.saUser.count({ where }),
    ]);
    res.json(paged(items.map(shape), total, p));
  }),
);

const createBody = z.object({
  email: z.string().email(),
  name: z.string().trim().min(2).max(80),
  mobile: mobileSchema.optional(),
  password: passwordSchema,
  roleIds: z.array(z.string().uuid()).default([]),
  restrictedTenantIds: z.array(z.string().uuid()).default([]),
});

staff.post(
  '/',
  manage,
  validate({ body: createBody }),
  asyncHandler(async (req, res) => {
    const { password, roleIds, ...rest } = req.body;
    const u = await platform.saUser
      .create({
        data: {
          ...rest,
          email: rest.email.toLowerCase(),
          passwordHash: await hashPassword(password),
          roles: { create: roleIds.map((roleId) => ({ roleId })) },
        },
        include: { roles: { include: { role: true } } },
      })
      .catch((e) => {
        if (e.code === 'P2002') throw new AppError(409, ERROR_CODES.CONFLICT, 'Email already in use');
        throw e;
      });
    await audit(req, 'staff.create', { entity: 'sa_user', entityId: u.id });
    res.status(201).json(shape(u));
  }),
);

staff.put(
  '/:id',
  manage,
  validate({
    params: idParam,
    body: z.object({
      name: z.string().trim().min(2).max(80).optional(),
      email: z.string().email().optional(),
      mobile: mobileSchema.nullable().optional(),
      isActive: z.boolean().optional(),
      roleIds: z.array(z.string().uuid()).optional(),
      restrictedTenantIds: z.array(z.string().uuid()).optional(),
      password: passwordSchema.optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { roleIds, password, email, ...rest } = req.body;
    if (req.params.id === req.user.id && rest.isActive === false) {
      throw new AppError(400, ERROR_CODES.VALIDATION, 'You cannot deactivate your own account');
    }
    if (rest.isActive === false) {
      const target = await platform.saUser.findUnique({ where: { id: req.params.id }, include: { roles: { include: { role: true } } } });
      if (target?.roles?.some((r) => r.role.name === 'Super Admin')) {
        throw new AppError(400, ERROR_CODES.VALIDATION, 'Super Admin accounts cannot be deactivated');
      }
    }
    const data = { ...rest, ...(email ? { email: email.toLowerCase() } : {}) };
    if (password) data.passwordHash = await hashPassword(password);
    const ops = [];
    if (roleIds) {
      ops.push(platform.saUserRole.deleteMany({ where: { userId: req.params.id } }));
      ops.push(platform.saUserRole.createMany({ data: roleIds.map((roleId) => ({ userId: req.params.id, roleId })) }));
    }
    ops.push(platform.saUser.update({ where: { id: req.params.id }, data, include: { roles: { include: { role: true } } } }));
    const results = await platform.$transaction(ops).catch((e) => {
      if (e.code === 'P2025') throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Staff not found');
      throw e;
    });
    if (rest.isActive === false || password) {
      await platform.saSession.updateMany({ where: { userId: req.params.id, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    await audit(req, 'staff.update', { entity: 'sa_user', entityId: req.params.id, meta: { ...req.body, password: undefined } });
    const fresh = await platform.saUser.findUnique({ where: { id: req.params.id }, include: { roles: { include: { role: true } } } });
    res.json(shape(fresh ?? results.at(-1)));
  }),
);

staff.delete(
  '/:id',
  manage,
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    if (req.params.id === req.user.id) {
      throw new AppError(400, ERROR_CODES.VALIDATION, 'You cannot delete your own account');
    }
    const target = await platform.saUser.findUnique({ where: { id: req.params.id }, include: { roles: { include: { role: true } } } });
    if (!target) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Staff not found');
    if (target.roles.some((r) => r.role.name === 'Super Admin')) {
      throw new AppError(400, ERROR_CODES.VALIDATION, 'Super Admin accounts cannot be deleted');
    }
    await platform.saSession.deleteMany({ where: { userId: req.params.id } });
    await platform.saUserRole.deleteMany({ where: { userId: req.params.id } });
    await platform.saUser.delete({ where: { id: req.params.id } });
    await audit(req, 'staff.delete', { entity: 'sa_user', entityId: req.params.id });
    res.json({ ok: true });
  }),
);

staff.get(
  '/:id/login-history',
  view,
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    res.json(await platform.platformLoginLog.findMany({ where: { userId: req.params.id }, orderBy: { createdAt: 'desc' }, take: 100 }));
  }),
);

staff.get(
  '/:id/activity',
  view,
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    res.json(await platform.platformAuditLog.findMany({ where: { userId: req.params.id }, orderBy: { createdAt: 'desc' }, take: 100 }));
  }),
);

// ---------------------------------------------------------------------- roles
export const roles = Router();

roles.get(
  '/permissions',
  view,
  asyncHandler(async (_req, res) => {
    res.json(Object.entries(PLATFORM_PERMISSIONS).map(([code, label]) => ({ code, label })));
  }),
);

roles.get(
  '/',
  view,
  asyncHandler(async (_req, res) => {
    const rows = await platform.saRole.findMany({
      orderBy: { name: 'asc' },
      include: { permissions: { include: { permission: true } }, _count: { select: { users: true } } },
    });
    res.json(rows.map((r) => ({ id: r.id, name: r.name, description: r.description, users: r._count.users, permissions: r.permissions.map((p) => p.permission.code) })));
  }),
);

const roleBody = z.object({
  name: z.string().trim().min(2).max(50),
  description: z.string().max(200).nullable().optional(),
  permissions: z.array(z.string()).refine((a) => a.every((c) => c in PLATFORM_PERMISSIONS), 'Unknown permission'),
});

async function syncPerms(roleId, codes) {
  for (const code of codes) {
    await platform.saPermission.upsert({
      where: { code },
      update: {},
      create: { code, label: PLATFORM_PERMISSIONS[code] || code },
    });
  }
  const perms = await platform.saPermission.findMany({ where: { code: { in: codes } } });
  await platform.$transaction([
    platform.saRolePermission.deleteMany({ where: { roleId } }),
    platform.saRolePermission.createMany({ data: perms.map((p) => ({ roleId, permissionId: p.id })) }),
  ]);
}

roles.post(
  '/',
  manage,
  validate({ body: roleBody }),
  asyncHandler(async (req, res) => {
    const { permissions, ...data } = req.body;
    const r = await platform.saRole.create({ data }).catch((e) => {
      if (e.code === 'P2002') throw new AppError(409, ERROR_CODES.CONFLICT, 'Role name already exists');
      throw e;
    });
    await syncPerms(r.id, permissions);
    await audit(req, 'role.create', { entity: 'sa_role', entityId: r.id, meta: { permissions } });
    res.status(201).json(r);
  }),
);

roles.put(
  '/:id',
  manage,
  validate({ params: idParam, body: roleBody }),
  asyncHandler(async (req, res) => {
    const existing = await platform.saRole.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Role not found');
    if (existing.name === 'Super Admin') throw new AppError(400, ERROR_CODES.VALIDATION, 'The Super Admin role cannot be modified');
    const { permissions, ...data } = req.body;
    await platform.saRole.update({ where: { id: existing.id }, data });
    await syncPerms(existing.id, permissions);
    await audit(req, 'role.update', { entity: 'sa_role', entityId: existing.id, meta: { permissions } });
    res.json({ ok: true });
  }),
);

roles.delete(
  '/:id',
  manage,
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const r = await platform.saRole.findUnique({ where: { id: req.params.id }, include: { _count: { select: { users: true } } } });
    if (!r) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Role not found');
    if (r.name === 'Super Admin') throw new AppError(400, ERROR_CODES.VALIDATION, 'The Super Admin role cannot be deleted');
    if (r._count.users) throw new AppError(409, ERROR_CODES.CONFLICT, 'Role is assigned to staff; unassign first');
    await platform.saRole.delete({ where: { id: r.id } });
    await audit(req, 'role.delete', { entity: 'sa_role', entityId: r.id });
    res.json({ ok: true });
  }),
);
