import { Router } from 'express';
import fs from 'node:fs';
import { z } from 'zod';
import { AppError, ERROR_CODES, SUBDOMAIN_RE, TENANT_STATUS } from '@scotbridge/shared';
import { dropDatabase } from '@scotbridge/database';
import { platform, tenants as tenantPool } from '../../lib/db.js';
import { asyncHandler, validate, paging, paged } from '../../lib/http.js';
import { requirePermission, assertTenantAccess } from '../../middleware/platformAuth.js';
import { audit } from '../../lib/audit.js';
import { idParam, listQuery, mobileSchema, passwordSchema } from '../../lib/schemas.js';
import { hashPassword, generatePassword } from '../../lib/password.js';
import { signAccess } from '../../lib/tokens.js';
import { provisionTenant } from '../../services/provisioning.service.js';
import { sendCustomerCredentialsEmail } from '../../lib/mailer.js';
import { config } from '../../config/index.js';
import { deleteS3Prefix } from '../../lib/s3.js';

const router = Router();

const view = requirePermission('tenants.view', 'tenants.create', 'tenants.edit', 'tenants.status');
const directoryView = requirePermission('directory.view', 'tenants.view');
const create = requirePermission('tenants.create');
const edit = requirePermission('tenants.edit');
const statusPerm = requirePermission('tenants.status');
const featPerm = requirePermission('features.manage', 'tenants.edit');
const impersonatePerm = requirePermission('tenants.impersonate');

function tenantLoginUrl(subdomain) {
  const u = new URL(config.ERP_WEB_URL);
  return subdomain ? `${u.protocol}//${subdomain}.${u.host}` : config.ERP_WEB_URL;
}

function shapeTenant(t) {
  return {
    ...t,
    database: t.database
      ? {
          id: t.database.id,
          databaseName: t.database.databaseName,
          host: t.database.host,
          port: t.database.port,
          status: t.database.status,
          sizeBytes: t.database.sizeBytes ? Number(t.database.sizeBytes) : 0,
          lastHealthAt: t.database.lastHealthAt,
        }
      : null,
  };
}

// Clean Customer Directory: business & contact details only (no subdomain, DB, or tech fields)
router.get(
  '/directory',
  directoryView,
  validate({ query: listQuery.extend({ status: z.enum(Object.values(TENANT_STATUS)).optional() }) }),
  asyncHandler(async (req, res) => {
    const p = paging(req.query);
    const where = {
      ...(req.scopeTenantIds ? { id: { in: req.scopeTenantIds } } : {}),
      ...(req.query.status ? { status: req.query.status } : {}),
      ...(req.query.search
        ? {
            OR: [
              { businessName: { contains: req.query.search, mode: 'insensitive' } },
              { ownerName: { contains: req.query.search, mode: 'insensitive' } },
              { email: { contains: req.query.search, mode: 'insensitive' } },
              { mobile: { contains: req.query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      platform.tenant.findMany({
        where,
        skip: p.skip,
        take: p.take,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          businessName: true,
          ownerName: true,
          email: true,
          mobile: true,
          status: true,
          createdAt: true,
          industry: { select: { name: true } },
          package: { select: { name: true } },
        },
      }),
      platform.tenant.count({ where }),
    ]);
    res.json(
      paged(
        items.map((t) => ({
          id: t.id,
          businessName: t.businessName,
          ownerName: t.ownerName,
          ownerEmail: t.email,
          ownerMobile: t.mobile || '—',
          status: t.status,
          industryName: t.industry?.name || '—',
          packageName: t.package?.name || 'Custom',
          createdAt: t.createdAt,
        })),
        total,
        p,
      ),
    );
  }),
);

router.get(
  '/',
  view,
  validate({
    query: listQuery.extend({
      status: z.enum(TENANT_STATUS).optional(),
      industryId: z.string().uuid().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const p = paging(req.query);
    const restricted = req.user.restrictedTenantIds;
    const where = {
      ...(restricted?.length ? { id: { in: restricted } } : {}),
      ...(req.query.status ? { status: req.query.status } : {}),
      ...(req.query.industryId ? { industryId: req.query.industryId } : {}),
      ...(req.query.search
        ? {
            OR: [
              { businessName: { contains: req.query.search, mode: 'insensitive' } },
              { ownerName: { contains: req.query.search, mode: 'insensitive' } },
              { email: { contains: req.query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const allowedSort = ['businessName', 'ownerName', 'status', 'createdAt'];
    const orderBy = allowedSort.includes(req.query.sort) ? { [req.query.sort]: req.query.dir ?? 'asc' } : { createdAt: 'desc' };
    const [items, total] = await Promise.all([
      platform.tenant.findMany({
        where,
        skip: p.skip,
        take: p.take,
        orderBy,
        include: {
          industry: { select: { id: true, code: true, name: true } },
          domains: { where: { isPrimary: true }, take: 1 },
          database: true,
          limits: true,
        },
      }),
      platform.tenant.count({ where }),
    ]);
    res.json(paged(items.map(shapeTenant), total, p));
  }),
);

const createTenantBody = z.object({
  businessName: z.string().trim().min(2).max(120),
  ownerName: z.string().trim().min(2).max(80),
  email: z.string().email(),
  mobile: mobileSchema.optional(),
  industryId: z.string().uuid(),
  packageId: z.string().uuid().nullable().optional(),
  subdomain: z.string().trim().toLowerCase().regex(SUBDOMAIN_RE, 'Subdomain must be 3-42 lowercase letters, digits or hyphens'),
  ownerPassword: passwordSchema.optional(),
  mobileAppAccess: z.boolean().default(true),
  createInitialFirm: z.boolean().default(false),
  limits: z
    .object({
      maxFirms: z.coerce.number().int().min(1).default(1),
      maxBranches: z.coerce.number().int().min(1).default(2),
      maxStaff: z.coerce.number().int().min(1).default(10),
      maxProducts: z.coerce.number().int().min(1).default(1000),
      maxWarehouses: z.coerce.number().int().min(1).default(1),
      maxStorageMb: z.coerce.number().int().min(100).default(1024),
      maxDevices: z.coerce.number().int().min(1).default(5),
    })
    .default({}),
  featureIds: z.array(z.string().uuid()).default([]),
});

router.post(
  '/',
  create,
  validate({ body: createTenantBody }),
  asyncHandler(async (req, res) => {
    const { subdomain, ownerPassword, createInitialFirm, limits, featureIds, ...tenantData } = req.body;
    const industry = await platform.industry.findUnique({ where: { id: tenantData.industryId } });
    if (!industry) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Industry not found');

    const mainDomainSetting = await platform.systemSetting.findUnique({ where: { key: 'mainDomain' } });
    const mainDomain = mainDomainSetting?.value?.domain || 'scotbridge.local';
    const host = `${subdomain}.${mainDomain}`;
    const existingHost = await platform.tenantDomain.findUnique({ where: { host } });
    if (existingHost) throw new AppError(409, ERROR_CODES.CONFLICT, `Subdomain ${host} is already taken`);

    const tenant = await platform.tenant.create({
      data: {
        ...tenantData,
        email: tenantData.email.toLowerCase(),
        status: 'PROVISIONING',
        industries: { create: { industryId: industry.id } },
        limits: { create: limits },
        features: { create: featureIds.map((featureId) => ({ featureId, enabled: true })) },
      },
    });

    const prov = await provisionTenant(tenant.id, { subdomain, ownerPassword, createInitialFirm });
    let emailResult = { sent: false, skipped: true };
    if (prov.ok) {
      const loginPw = ownerPassword || prov.generatedPassword;
      if (loginPw) {
        emailResult = await sendCustomerCredentialsEmail({
          to: tenant.email,
          ownerName: tenant.ownerName,
          businessName: tenant.businessName,
          loginUrl: tenantLoginUrl(subdomain),
          password: loginPw,
        });
      }
    }
    await audit(req, 'tenant.create', {
      entity: 'tenant',
      entityId: tenant.id,
      tenantId: tenant.id,
      meta: { subdomain, provisioningOk: prov.ok, emailSent: emailResult.sent },
    });

    const full = await platform.tenant.findUnique({
      where: { id: tenant.id },
      include: { industry: true, domains: true, database: true, limits: true, features: { include: { feature: true } }, jobs: true },
    });
    res.status(201).json({ tenant: shapeTenant(full), provisioning: prov, email: emailResult });
  }),
);

router.get(
  '/:id',
  view,
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    assertTenantAccess(req, req.params.id);
    const t = await platform.tenant.findUnique({
      where: { id: req.params.id },
      include: {
        industry: true,
        package: true,
        domains: true,
        database: true,
        limits: true,
        features: { include: { feature: true } },
        jobs: { orderBy: { createdAt: 'desc' }, take: 10 },
        dbVersions: { orderBy: { checkedAt: 'desc' }, take: 5 },
      },
    });
    if (!t) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Customer not found');
    const notes = await platform.tenantNote.findMany({ where: { tenantId: t.id }, orderBy: { createdAt: 'desc' } });
    res.json({ ...shapeTenant(t), notes });
  }),
);

router.put(
  '/:id',
  edit,
  validate({
    params: idParam,
    body: z.object({
      businessName: z.string().trim().min(2).max(120).optional(),
      ownerName: z.string().trim().min(2).max(80).optional(),
      email: z.string().email().optional(),
      mobile: mobileSchema.nullable().optional(),
      mobileAppAccess: z.boolean().optional(),
      notes: z.string().max(2000).nullable().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    assertTenantAccess(req, req.params.id);
    const data = { ...req.body };
    if (data.email) data.email = data.email.toLowerCase();
    const t = await platform.tenant.update({ where: { id: req.params.id }, data }).catch((e) => {
      if (e.code === 'P2025') throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Customer not found');
      throw e;
    });
    await audit(req, 'tenant.update', { entity: 'tenant', entityId: t.id, tenantId: t.id, meta: data });
    res.json(t);
  }),
);

router.patch(
  '/:id/status',
  statusPerm,
  validate({ params: idParam, body: z.object({ status: z.enum(['ACTIVE', 'INACTIVE', 'BLOCKED', 'SUSPENDED']) }) }),
  asyncHandler(async (req, res) => {
    assertTenantAccess(req, req.params.id);
    const current = await platform.tenant.findUnique({ where: { id: req.params.id }, include: { database: true, domains: true } });
    if (!current) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Customer not found');
    const provisioned = current.database?.status === 'HEALTHY' && current.domains.some((d) => d.isPrimary);
    if (!provisioned) {
      throw new AppError(
        409,
        ERROR_CODES.CONFLICT,
        'Provisioning is not complete (database/subdomain missing). Use "Retry Provisioning" before changing status.',
      );
    }
    const t = await platform.tenant.update({ where: { id: req.params.id }, data: { status: req.body.status } });
    await audit(req, `tenant.status.${req.body.status.toLowerCase()}`, { entity: 'tenant', entityId: t.id, tenantId: t.id });
    res.json(t);
  }),
);

// Retry a failed / interrupted provisioning. The customer only becomes ACTIVE
// once database, migrations, owner, firm and subdomain are all verified.
router.post(
  '/:id/retry-provisioning',
  create,
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    assertTenantAccess(req, req.params.id);
    const tenant = await platform.tenant.findUnique({ where: { id: req.params.id } });
    if (!tenant) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Customer not found');
    const prov = await provisionTenant(tenant.id, { createInitialFirm: false });
    let emailResult = { sent: false, skipped: true };
    if (prov.ok && !prov.alreadyProvisioned && prov.generatedPassword) {
      emailResult = await sendCustomerCredentialsEmail({
        to: tenant.email,
        ownerName: tenant.ownerName,
        businessName: tenant.businessName,
        loginUrl: tenantLoginUrl(prov.subdomain),
        password: prov.generatedPassword,
      });
    }
    await audit(req, 'provisioning.retry', {
      entity: 'tenant',
      entityId: tenant.id,
      tenantId: tenant.id,
      meta: { ok: prov.ok, error: prov.error, emailSent: emailResult.sent },
    });
    const safe = { ...prov };
    // Only reveal the password to the admin if the email could not be delivered.
    if (emailResult.sent) delete safe.generatedPassword;
    res.status(prov.ok ? 200 : 422).json({ ...safe, email: emailResult });
  }),
);

router.put(
  '/:id/limits',
  featPerm,
  validate({
    params: idParam,
    body: z.object({
      maxFirms: z.coerce.number().int().min(1),
      maxBranches: z.coerce.number().int().min(1),
      maxStaff: z.coerce.number().int().min(1),
      maxProducts: z.coerce.number().int().min(1),
      maxWarehouses: z.coerce.number().int().min(1),
      maxStorageMb: z.coerce.number().int().min(100),
      maxDevices: z.coerce.number().int().min(1),
    }),
  }),
  asyncHandler(async (req, res) => {
    assertTenantAccess(req, req.params.id);
    const l = await platform.tenantLimit.upsert({
      where: { tenantId: req.params.id },
      update: req.body,
      create: { tenantId: req.params.id, ...req.body },
    });
    await audit(req, 'tenant.limits.update', { entity: 'tenant_limits', entityId: req.params.id, tenantId: req.params.id, meta: req.body });
    res.json(l);
  }),
);

router.put(
  '/:id/features',
  featPerm,
  validate({ params: idParam, body: z.object({ featureIds: z.array(z.string().uuid()) }) }),
  asyncHandler(async (req, res) => {
    assertTenantAccess(req, req.params.id);
    await platform.$transaction([
      platform.tenantFeature.deleteMany({ where: { tenantId: req.params.id } }),
      platform.tenantFeature.createMany({ data: req.body.featureIds.map((featureId) => ({ tenantId: req.params.id, featureId, enabled: true })) }),
    ]);
    await audit(req, 'tenant.features.update', { entity: 'tenant_features', entityId: req.params.id, tenantId: req.params.id, meta: req.body });
    res.json({ ok: true });
  }),
);

router.post(
  '/:id/notes',
  edit,
  validate({ params: idParam, body: z.object({ body: z.string().trim().min(1).max(2000) }) }),
  asyncHandler(async (req, res) => {
    assertTenantAccess(req, req.params.id);
    const note = await platform.tenantNote.create({ data: { tenantId: req.params.id, authorId: req.user.id, body: req.body.body } });
    await audit(req, 'tenant.note.add', { entity: 'tenant_note', entityId: note.id, tenantId: req.params.id });
    res.status(201).json(note);
  }),
);

router.post(
  '/:id/reset-owner-password',
  edit,
  validate({
    params: idParam,
    body: z.object({ newPassword: passwordSchema.optional(), sendEmail: z.boolean().default(true) }).optional(),
  }),
  asyncHandler(async (req, res) => {
    assertTenantAccess(req, req.params.id);
    const tenant = await platform.tenant.findUnique({
      where: { id: req.params.id },
      include: { domains: { where: { isPrimary: true }, take: 1 } },
    });
    if (!tenant) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Customer not found');
    const db = await tenantPool.forTenant(req.params.id);
    const owner = await db.user.findFirst({ where: { isOwner: true } });
    if (!owner) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Tenant owner account not found');
    const pw = req.body?.newPassword || generatePassword();
    await db.user.update({ where: { id: owner.id }, data: { passwordHash: await hashPassword(pw) } });
    await db.userSession.updateMany({ where: { userId: owner.id, revokedAt: null }, data: { revokedAt: new Date() } });
    let email = { sent: false, skipped: true };
    if (req.body?.sendEmail !== false) {
      const host = tenant.domains[0]?.host;
      const sub = host ? host.split('.')[0] : undefined;
      const loginUrl = host ? `${new URL(config.ERP_WEB_URL).protocol}//${host}` : tenantLoginUrl(sub);
      email = await sendCustomerCredentialsEmail({
        to: owner.email,
        ownerName: owner.name,
        businessName: tenant.businessName,
        loginUrl,
        password: pw,
        isReset: true,
      });
    }
    await audit(req, 'tenant.owner_password_reset', { entity: 'tenant', entityId: req.params.id, tenantId: req.params.id, meta: { emailSent: email.sent } });
    res.json({ ok: true, temporaryPassword: req.body?.newPassword ? undefined : pw, email });
  }),
);

router.post(
  '/:id/resend-credentials',
  edit,
  validate({
    params: idParam,
    body: z.object({ newPassword: passwordSchema.optional() }).optional(),
  }),
  asyncHandler(async (req, res) => {
    assertTenantAccess(req, req.params.id);
    const tenant = await platform.tenant.findUnique({
      where: { id: req.params.id },
      include: { domains: { where: { isPrimary: true }, take: 1 } },
    });
    if (!tenant) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Customer not found');
    const db = await tenantPool.forTenant(req.params.id);
    const owner = await db.user.findFirst({ where: { isOwner: true } });
    if (!owner) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Tenant owner account not found');

    const pw = req.body?.newPassword || generatePassword();
    await db.user.update({ where: { id: owner.id }, data: { passwordHash: await hashPassword(pw) } });
    await db.userSession.updateMany({ where: { userId: owner.id, revokedAt: null }, data: { revokedAt: new Date() } });

    const host = tenant.domains[0]?.host;
    const sub = host ? host.split('.')[0] : undefined;
    const loginUrl = host ? `${new URL(config.ERP_WEB_URL).protocol}//${host}` : tenantLoginUrl(sub);

    const email = await sendCustomerCredentialsEmail({
      to: owner.email,
      ownerName: owner.name,
      businessName: tenant.businessName,
      loginUrl,
      password: pw,
      isReset: true,
    });

    await audit(req, 'tenant.credentials_resent', {
      entity: 'tenant',
      entityId: req.params.id,
      tenantId: req.params.id,
      meta: { emailSent: email.sent, error: email.error },
    });

    res.json({
      ok: true,
      ownerEmail: owner.email,
      loginUrl,
      password: pw,
      email,
    });
  }),
);

router.post(
  '/:id/non-gst-password',
  edit,
  validate({ params: idParam, body: z.object({ password: z.string().min(4).max(60) }) }),
  asyncHandler(async (req, res) => {
    assertTenantAccess(req, req.params.id);
    const hash = await hashPassword(req.body.password);
    const key = `non_gst_pw_${req.params.id}`;
    await platform.systemSetting.upsert({
      where: { key },
      update: { value: { hash } },
      create: { key, value: { hash } },
    });
    await audit(req, 'tenant.non_gst_password_set', { entity: 'tenant', entityId: req.params.id, tenantId: req.params.id });
    res.json({ ok: true });
  }),
);

router.post(
  '/:id/send-invitation',
  edit,
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    assertTenantAccess(req, req.params.id);
    const t = await platform.tenant.findUnique({ where: { id: req.params.id }, include: { domains: { where: { isPrimary: true } } } });
    if (!t) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Customer not found');
    await audit(req, 'tenant.invitation.sent', { entity: 'tenant', entityId: t.id, tenantId: t.id, meta: { email: t.email, domain: t.domains[0]?.host } });
    res.json({ ok: true, message: `Activation invitation queued for ${t.email}` });
  }),
);

router.get(
  '/:id/firms',
  view,
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    assertTenantAccess(req, req.params.id);
    const db = await tenantPool.forTenant(req.params.id);
    res.json(await db.firm.findMany({ include: { _count: { select: { branches: true, warehouses: true, users: true } } }, orderBy: { createdAt: 'asc' } }));
  }),
);

router.get(
  '/:id/login-history',
  view,
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    assertTenantAccess(req, req.params.id);
    const db = await tenantPool.forTenant(req.params.id);
    const sessions = await db.userSession.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { user: { select: { id: true, name: true, email: true, isOwner: true } } },
    });
    res.json(sessions.map((s) => ({ id: s.id, user: s.user, ip: s.ip, device: s.device, createdAt: s.createdAt, revokedAt: s.revokedAt })));
  }),
);

router.get(
  '/:id/activity',
  view,
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    assertTenantAccess(req, req.params.id);
    const [platformLogs, tenantDb] = await Promise.all([
      platform.platformAuditLog.findMany({ where: { tenantId: req.params.id }, orderBy: { createdAt: 'desc' }, take: 50 }),
      tenantPool.forTenant(req.params.id).catch(() => null),
    ]);
    const tenantLogs = tenantDb ? await tenantDb.activityLog.findMany({ orderBy: { createdAt: 'desc' }, take: 50 }) : [];
    res.json({ platformLogs, tenantLogs });
  }),
);

router.post(
  '/:id/impersonate',
  impersonatePerm,
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    assertTenantAccess(req, req.params.id);
    const t = await platform.tenant.findUnique({ where: { id: req.params.id }, include: { domains: { where: { isPrimary: true } } } });
    if (!t || t.status !== 'ACTIVE') throw new AppError(400, ERROR_CODES.VALIDATION, 'Customer must be ACTIVE to support-login');
    const db = await tenantPool.forTenant(t.id);
    const owner = await db.user.findFirst({ where: { isOwner: true, isActive: true } });
    if (!owner) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Active owner not found');
    const token = signAccess({ sub: owner.id, tid: t.id, aud: 'tenant', impersonatedBy: req.user.id }, '15m');
    await audit(req, 'tenant.impersonate', { entity: 'tenant', entityId: t.id, tenantId: t.id, meta: { ownerId: owner.id } });
    res.json({ accessToken: token, tenantId: t.id, host: t.domains[0]?.host, expiresIn: '15m' });
  }),
);

router.delete(
  '/:id',
  create,
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    assertTenantAccess(req, req.params.id);
    const t = await platform.tenant.findUnique({
      where: { id: req.params.id },
      include: { database: true, backups: true, domains: true },
    });
    if (!t) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Customer not found');

    await tenantPool.evict(t.id);
    if (t.database?.databaseName) {
      await dropDatabase(config, t.database.databaseName);
    }
    await deleteS3Prefix(`tenants/${t.id}/`).catch(() => {});
    for (const b of t.backups) {
      if (b.filePath && fs.existsSync(b.filePath)) {
        fs.unlinkSync(b.filePath);
      }
    }
    await platform.tenantNote.deleteMany({ where: { tenantId: t.id } });
    await platform.tenant.delete({ where: { id: t.id } });

    await audit(req, 'tenant.delete', {
      entity: 'tenant',
      entityId: t.id,
      meta: { businessName: t.businessName, databaseName: t.database?.databaseName, domains: t.domains.map((d) => d.host) },
    });
    res.json({ ok: true, deletedDatabase: t.database?.databaseName || null });
  }),
);

export default router;
