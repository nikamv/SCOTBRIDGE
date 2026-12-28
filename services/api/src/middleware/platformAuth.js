import { AppError, ERROR_CODES, PLATFORM_PERMISSIONS } from '@scotbridge/shared';
import { verifyAccess } from '../lib/tokens.js';
import { platform } from '../lib/db.js';
import { asyncHandler } from '../lib/http.js';

/** Authenticates a Super Admin staff member and loads fresh permissions from the DB on every call. */
export const requirePlatformAuth = asyncHandler(async (req, _res, next) => {
  const h = req.headers.authorization ?? '';
  if (!h.startsWith('Bearer ')) throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Missing token');
  const claims = verifyAccess(h.slice(7));
  if (claims.aud !== 'platform') throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Invalid token');
  const session = await platform.saSession.findUnique({ where: { id: claims.sid } });
  if (!session || session.revokedAt || session.expiresAt < new Date()) {
    throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Session revoked or expired');
  }
  const user = await platform.saUser.findUnique({
    where: { id: claims.sub },
    include: { roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } } },
  });
  if (!user || !user.isActive) throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Account disabled');
  const perms = new Set();
  for (const ur of user.roles) {
    if (ur.role.name === 'Super Admin') {
      for (const code of Object.keys(PLATFORM_PERMISSIONS)) perms.add(code);
    }
    for (const rp of ur.role.permissions) perms.add(rp.permission.code);
  }
  req.user = {
    id: user.id,
    email: user.email,
    name: user.name,
    sessionId: session.id,
    permissions: perms,
    restrictedTenantIds: user.restrictedTenantIds,
  };
  next();
});

export const requirePermission =
  (...codes) =>
  (req, _res, next) => {
    if (codes.some((c) => req.user.permissions.has(c))) return next();
    next(new AppError(403, ERROR_CODES.FORBIDDEN, 'You do not have permission for this action'));
  };

/** Staff restricted to specific customers may only touch those tenants. */
export function assertTenantAccess(req, tenantId) {
  const r = req.user.restrictedTenantIds;
  if (r?.length && !r.includes(tenantId)) {
    throw new AppError(403, ERROR_CODES.FORBIDDEN, 'Access to this customer is restricted');
  }
}
