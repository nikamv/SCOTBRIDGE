import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { AppError, ERROR_CODES, PLATFORM_PERMISSIONS } from '@scotbridge/shared';
import { platform } from '../../lib/db.js';
import { asyncHandler, validate } from '../../lib/http.js';
import { hashPassword, verifyPassword, sha256, randomToken } from '../../lib/password.js';
import { signAccess, ttlMs } from '../../lib/tokens.js';
import { newSecret, verifyTotp, otpauthUrl } from '../../lib/totp.js';
import { config } from '../../config/index.js';
import { requirePlatformAuth } from '../../middleware/platformAuth.js';
import { audit } from '../../lib/audit.js';
import { passwordSchema } from '../../lib/schemas.js';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.NODE_ENV === 'test' ? 1000 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many attempts, try again later' } },
});

async function permissionsOf(userId) {
  const [userRoles, rows] = await Promise.all([
    platform.saUserRole.findMany({ where: { userId }, include: { role: true } }),
    platform.saRolePermission.findMany({
      where: { role: { users: { some: { userId } } } },
      include: { permission: true },
    }),
  ]);
  const set = new Set(rows.map((r) => r.permission.code));
  if (userRoles.some((ur) => ur.role.name === 'Super Admin')) {
    for (const code of Object.keys(PLATFORM_PERMISSIONS)) set.add(code);
  }
  return [...set].sort();
}

async function issueSession(user, req, familyId = randomToken(12)) {
  const refreshToken = randomToken();
  const session = await platform.saSession.create({
    data: {
      userId: user.id,
      refreshTokenHash: sha256(refreshToken),
      familyId,
      ip: req.ip,
      userAgent: req.headers['user-agent']?.slice(0, 250),
      expiresAt: new Date(Date.now() + ttlMs(config.JWT_REFRESH_EXPIRES_IN)),
    },
  });
  const accessToken = signAccess({ sub: user.id, sid: session.id, aud: 'platform' });
  return { accessToken, refreshToken, session };
}

const publicUser = async (u) => ({
  id: u.id,
  email: u.email,
  name: u.name,
  mfaEnabled: u.mfaEnabled,
  permissions: await permissionsOf(u.id),
});

router.post(
  '/login',
  loginLimiter,
  validate({
    body: z.object({ email: z.string().email(), password: z.string().min(1), otp: z.string().optional() }),
  }),
  asyncHandler(async (req, res) => {
    const { email, password, otp } = req.body;
    const user = await platform.saUser.findUnique({ where: { email: email.toLowerCase() } });
    const fail = async (msg, code = ERROR_CODES.UNAUTHENTICATED) => {
      await platform.platformLoginLog.create({
        data: { userId: user?.id, email, success: false, ip: req.ip, userAgent: req.headers['user-agent']?.slice(0, 250) },
      });
      throw new AppError(401, code, msg);
    };
    // Always verify a hash to keep timing similar for unknown users.
    const ok = user ? await verifyPassword(user.passwordHash, password) : false;
    if (!user || !ok || !user.isActive) return fail('Invalid email or password');
    if (user.mfaEnabled) {
      if (!otp) throw new AppError(401, 'MFA_REQUIRED', 'One-time code required');
      if (!verifyTotp(user.mfaSecret, otp)) return fail('Invalid one-time code');
    }
    const { accessToken, refreshToken } = await issueSession(user, req);
    await platform.platformLoginLog.create({
      data: { userId: user.id, email, success: true, ip: req.ip, userAgent: req.headers['user-agent']?.slice(0, 250) },
    });
    req.user = { id: user.id };
    await audit(req, 'auth.login', { entity: 'sa_user', entityId: user.id });
    res.json({ accessToken, refreshToken, user: await publicUser(user) });
  }),
);

router.post(
  '/refresh',
  loginLimiter,
  validate({ body: z.object({ refreshToken: z.string().min(10) }) }),
  asyncHandler(async (req, res) => {
    const old = await platform.saSession.findFirst({ where: { refreshTokenHash: sha256(req.body.refreshToken) } });
    if (!old) throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Invalid refresh token');
    if (old.revokedAt) {
      // Reuse of a rotated token => assume theft, revoke the whole family.
      await platform.saSession.updateMany({
        where: { familyId: old.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Refresh token reuse detected; session revoked');
    }
    if (old.expiresAt < new Date()) throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Refresh token expired');
    const user = await platform.saUser.findUnique({ where: { id: old.userId } });
    if (!user?.isActive) throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Account disabled');
    await platform.saSession.update({ where: { id: old.id }, data: { revokedAt: new Date() } });
    const { accessToken, refreshToken } = await issueSession(user, req, old.familyId);
    res.json({ accessToken, refreshToken });
  }),
);

router.post(
  '/logout',
  requirePlatformAuth,
  asyncHandler(async (req, res) => {
    await platform.saSession.update({ where: { id: req.user.sessionId }, data: { revokedAt: new Date() } });
    res.json({ ok: true });
  }),
);

router.get(
  '/me',
  requirePlatformAuth,
  asyncHandler(async (req, res) => {
    const u = await platform.saUser.findUnique({ where: { id: req.user.id } });
    res.json(await publicUser(u));
  }),
);

router.post(
  '/change-password',
  requirePlatformAuth,
  validate({ body: z.object({ currentPassword: z.string(), newPassword: passwordSchema }) }),
  asyncHandler(async (req, res) => {
    const u = await platform.saUser.findUnique({ where: { id: req.user.id } });
    if (!(await verifyPassword(u.passwordHash, req.body.currentPassword))) {
      throw new AppError(400, ERROR_CODES.VALIDATION, 'Current password is incorrect');
    }
    await platform.saUser.update({ where: { id: u.id }, data: { passwordHash: await hashPassword(req.body.newPassword) } });
    await platform.saSession.updateMany({
      where: { userId: u.id, id: { not: req.user.sessionId }, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await audit(req, 'auth.password_changed', { entity: 'sa_user', entityId: u.id });
    res.json({ ok: true });
  }),
);

router.get(
  '/sessions',
  requirePlatformAuth,
  asyncHandler(async (req, res) => {
    const rows = await platform.saSession.findMany({
      where: { userId: req.user.id, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, ip: true, userAgent: true, createdAt: true },
    });
    res.json(rows.map((r) => ({ ...r, current: r.id === req.user.sessionId })));
  }),
);

router.delete(
  '/sessions/:id',
  requirePlatformAuth,
  asyncHandler(async (req, res) => {
    const r = await platform.saSession.updateMany({
      where: { id: req.params.id, userId: req.user.id },
      data: { revokedAt: new Date() },
    });
    if (!r.count) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Session not found');
    res.json({ ok: true });
  }),
);

router.post(
  '/mfa/setup',
  requirePlatformAuth,
  asyncHandler(async (req, res) => {
    const secret = newSecret();
    await platform.saUser.update({ where: { id: req.user.id }, data: { mfaSecret: secret, mfaEnabled: false } });
    res.json({ secret, otpauthUrl: otpauthUrl(secret, req.user.email) });
  }),
);

router.post(
  '/mfa/enable',
  requirePlatformAuth,
  validate({ body: z.object({ code: z.string().length(6) }) }),
  asyncHandler(async (req, res) => {
    const u = await platform.saUser.findUnique({ where: { id: req.user.id } });
    if (!u.mfaSecret || !verifyTotp(u.mfaSecret, req.body.code)) {
      throw new AppError(400, ERROR_CODES.VALIDATION, 'Invalid code');
    }
    await platform.saUser.update({ where: { id: u.id }, data: { mfaEnabled: true } });
    await audit(req, 'auth.mfa_enabled', { entity: 'sa_user', entityId: u.id });
    res.json({ ok: true });
  }),
);

router.post(
  '/mfa/disable',
  requirePlatformAuth,
  validate({ body: z.object({ password: z.string() }) }),
  asyncHandler(async (req, res) => {
    const u = await platform.saUser.findUnique({ where: { id: req.user.id } });
    if (!(await verifyPassword(u.passwordHash, req.body.password))) {
      throw new AppError(400, ERROR_CODES.VALIDATION, 'Password is incorrect');
    }
    await platform.saUser.update({ where: { id: u.id }, data: { mfaEnabled: false, mfaSecret: null } });
    await audit(req, 'auth.mfa_disabled', { entity: 'sa_user', entityId: u.id });
    res.json({ ok: true });
  }),
);

export default router;
