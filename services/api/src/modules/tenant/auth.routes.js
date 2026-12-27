import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { AppError, ERROR_CODES } from '@scotbridge/shared';
import { platform, tenants as tenantPool } from '../../lib/db.js';
import { asyncHandler, validate } from '../../lib/http.js';
import { hashPassword, verifyPassword, sha256, randomToken } from '../../lib/password.js';
import { signAccess, ttlMs } from '../../lib/tokens.js';
import { config } from '../../config/index.js';
import { resolveTenantByHost, requireTenantAuth, logErpActivity } from '../../middleware/tenantAuth.js';
import { passwordSchema } from '../../lib/schemas.js';

const router = Router();

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.NODE_ENV === 'test' ? 1000 : 30,
  standardHeaders: true,
  legacyHeaders: false,
});

async function issueTenantSession(db, tenantId, user, req, familyId = randomToken(12)) {
  const refreshToken = randomToken();
  const session = await db.userSession.create({
    data: {
      userId: user.id,
      refreshTokenHash: sha256(refreshToken),
      familyId,
      ip: req.ip,
      device: req.headers['user-agent']?.slice(0, 180),
      expiresAt: new Date(Date.now() + ttlMs(config.JWT_REFRESH_EXPIRES_IN)),
    },
  });
  const accessToken = signAccess({ sub: user.id, tid: tenantId, sid: session.id, aud: 'tenant' });
  return { accessToken, refreshToken };
}

router.get(
  '/workspace',
  asyncHandler(async (req, res) => {
    const rawHost = req.headers['x-tenant-host'] || req.headers.host;
    const host = String(rawHost || '').split(':')[0].trim().toLowerCase();
    if (!host || host === 'localhost' || host === '127.0.0.1') {
      return res.json({ mode: 'generic', exists: true });
    }
    const tenant = await resolveTenantByHost(host);
    if (!tenant) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, `Workspace "${host}" does not exist or has been removed`);
    }
    if (tenant.status !== 'ACTIVE') {
      throw new AppError(403, ERROR_CODES.FORBIDDEN, `Workspace "${tenant.businessName}" is ${tenant.status.toLowerCase()}`);
    }
    res.json({ mode: 'subdomain', exists: true, businessName: tenant.businessName, industry: tenant.industry.name });
  }),
);

router.post(
  '/login',
  limiter,
  validate({
    body: z.object({
      domain: z.string().trim().min(2).optional(),
      email: z.string().email(),
      password: z.string().min(1),
      nonGstPassword: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const rawHost = req.body.domain || req.headers['x-tenant-host'] || req.headers.host;
    let tenant = await resolveTenantByHost(rawHost);
    // Allow shorthand subdomain like "skiplive" against mainDomain
    if (!tenant && req.body.domain && !req.body.domain.includes('.')) {
      const main = await platform.systemSetting.findUnique({ where: { key: 'mainDomain' } });
      const base = main?.value?.domain || 'scotbridge.local';
      tenant = await resolveTenantByHost(`${req.body.domain}.${base}`);
    }

    const emailLower = req.body.email.toLowerCase();
    // On plain localhost (no subdomain in URL), resolve active tenant securely on backend by user email
    if (!tenant && !req.body.domain) {
      const activeTenants = await platform.tenant.findMany({
        where: { status: 'ACTIVE' },
        include: {
          industry: true,
          limits: true,
          features: { where: { enabled: true }, include: { feature: true } },
          domains: { where: { isPrimary: true }, take: 1 },
        },
      });
      const matches = [];
      for (const t of activeTenants) {
        try {
          const tdb = await tenantPool.forTenant(t.id);
          const u = await tdb.user.findUnique({ where: { email: emailLower }, select: { id: true } });
          if (u) matches.push(t);
        } catch {
          // skip unreachable DB
        }
      }
      if (matches.length === 1) tenant = matches[0];
      else if (matches.length > 1) {
        throw new AppError(400, ERROR_CODES.VALIDATION, 'Multiple workspaces use this email; open your <subdomain>.localhost:5174 URL');
      }
    }

    if (!tenant) throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Invalid email or password');
    if (tenant.status !== 'ACTIVE') {
      throw new AppError(403, ERROR_CODES.FORBIDDEN, `Account is ${tenant.status.toLowerCase()}`);
    }

    const db = await tenantPool.forTenant(tenant.id);
    const user = await db.user.findUnique({ where: { email: emailLower } });
    const ok = user ? await verifyPassword(user.passwordHash, req.body.password) : false;
    if (!user || !ok || !user.isActive) {
      throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Invalid email or password');
    }

    if (req.body.nonGstPassword !== undefined) {
      const ngSetting = await platform.systemSetting.findUnique({ where: { key: `non_gst_pw_${tenant.id}` } });
      if (ngSetting?.value?.hash) {
        const ngOk = await verifyPassword(ngSetting.value.hash, req.body.nonGstPassword);
        if (!ngOk) throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Invalid Non-GST passcode');
      }
    }

    const primaryDomain = await platform.tenantDomain.findFirst({ where: { tenantId: tenant.id, isPrimary: true } });
    const tokens = await issueTenantSession(db, tenant.id, user, req);
    await db.activityLog.create({ data: { userId: user.id, action: 'auth.login', entity: 'user', entityId: user.id } });
    res.json({
      ...tokens,
      domain: primaryDomain?.host || rawHost,
      tenant: {
        id: tenant.id,
        businessName: tenant.businessName,
        industry: tenant.industry.code,
        industryName: tenant.industry.name,
      },
      user: { id: user.id, email: user.email, name: user.name, isOwner: user.isOwner },
    });
  }),
);

router.post(
  '/refresh',
  limiter,
  validate({ body: z.object({ refreshToken: z.string().min(10), domain: z.string().min(2) }) }),
  asyncHandler(async (req, res) => {
    let tenant = await resolveTenantByHost(req.body.domain);
    if (!tenant && !req.body.domain.includes('.')) {
      const main = await platform.systemSetting.findUnique({ where: { key: 'mainDomain' } });
      tenant = await resolveTenantByHost(`${req.body.domain}.${main?.value?.domain || 'scotbridge.local'}`);
    }
    if (!tenant || tenant.status !== 'ACTIVE') throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Invalid tenant');
    const db = await tenantPool.forTenant(tenant.id);
    const old = await db.userSession.findFirst({ where: { refreshTokenHash: sha256(req.body.refreshToken) } });
    if (!old) throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Invalid refresh token');
    if (old.revokedAt) {
      await db.userSession.updateMany({ where: { familyId: old.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
      throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Refresh token reuse detected');
    }
    if (old.expiresAt < new Date()) throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Refresh token expired');
    const user = await db.user.findUnique({ where: { id: old.userId } });
    if (!user?.isActive) throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'User disabled');
    await db.userSession.update({ where: { id: old.id }, data: { revokedAt: new Date() } });
    const tokens = await issueTenantSession(db, tenant.id, user, req, old.familyId);
    res.json(tokens);
  }),
);

router.post(
  '/logout',
  requireTenantAuth,
  asyncHandler(async (req, res) => {
    if (req.erpUser.sessionId) {
      await req.db.userSession.update({ where: { id: req.erpUser.sessionId }, data: { revokedAt: new Date() } });
    }
    res.json({ ok: true });
  }),
);

router.get(
  '/me',
  requireTenantAuth,
  asyncHandler(async (req, res) => {
    const firms = await req.db.firm.findMany({
      where: req.erpUser.isOwner ? { isActive: true } : { id: { in: req.erpUser.firmIds }, isActive: true },
      include: { branches: { where: { isActive: true } }, warehouses: { where: { isActive: true } } },
      orderBy: { createdAt: 'asc' },
    });
    res.json({
      user: {
        id: req.erpUser.id,
        email: req.erpUser.email,
        name: req.erpUser.name,
        isOwner: req.erpUser.isOwner,
        impersonatedBy: req.erpUser.impersonatedBy,
        permissions: [...req.erpUser.permissions],
        branchIds: req.erpUser.branchIds,
      },
      tenant: {
        id: req.tenant.id,
        businessName: req.tenant.businessName,
        industry: req.tenant.industry.code,
        industryName: req.tenant.industry.name,
        limits: req.tenant.limits,
        enabledModules: req.tenant.package?.enabledModules ?? null,
        features: req.tenant.features.map((f) => f.feature.code),
      },
      firms,
    });
  }),
);

router.post(
  '/change-password',
  requireTenantAuth,
  validate({ body: z.object({ currentPassword: z.string(), newPassword: passwordSchema }) }),
  asyncHandler(async (req, res) => {
    const u = await req.db.user.findUnique({ where: { id: req.erpUser.id } });
    if (!(await verifyPassword(u.passwordHash, req.body.currentPassword))) {
      throw new AppError(400, ERROR_CODES.VALIDATION, 'Current password is incorrect');
    }
    await req.db.user.update({ where: { id: u.id }, data: { passwordHash: await hashPassword(req.body.newPassword) } });
    await logErpActivity(req, 'auth.password_changed', 'user', u.id);
    res.json({ ok: true });
  }),
);

export default router;
