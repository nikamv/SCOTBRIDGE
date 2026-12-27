import { AppError, ERROR_CODES } from '@scotbridge/shared';
import { verifyAccess } from '../lib/tokens.js';
import { platform, tenants as tenantPool } from '../lib/db.js';
import { asyncHandler } from '../lib/http.js';

/**
 * Resolves tenant ONLY from verified domain mapping in platform DB.
 * Never trusts client-supplied tenantId or databaseName.
 */
export async function resolveTenantByHost(rawHost) {
  if (!rawHost) return null;
  let host = String(rawHost).split(':')[0].trim().toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1') return null;

  const include = {
    tenant: {
      include: {
        industry: true,
        limits: true,
        features: { where: { enabled: true }, include: { feature: true } },
      },
    },
  };

  let domain = await platform.tenantDomain.findUnique({ where: { host }, include });
  // Support local dev subdomain URLs like skiplive.localhost -> skiplive.<mainDomain>
  if (!domain && host.endsWith('.localhost')) {
    const sub = host.slice(0, -'.localhost'.length);
    const main = await platform.systemSetting.findUnique({ where: { key: 'mainDomain' } });
    const base = main?.value?.domain || 'scotbridge.local';
    domain = await platform.tenantDomain.findUnique({ where: { host: `${sub}.${base}` }, include });
  }
  if (!domain || !domain.isActive) return null;
  return domain.tenant;
}

export const requireTenantAuth = asyncHandler(async (req, _res, next) => {
  const h = req.headers.authorization ?? '';
  if (!h.startsWith('Bearer ')) throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Missing token');
  const claims = verifyAccess(h.slice(7));
  if (claims.aud !== 'tenant' || !claims.tid) {
    throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Invalid tenant token');
  }

  const tenant = await platform.tenant.findUnique({
    where: { id: claims.tid },
    include: {
      industry: true,
      package: true,
      limits: true,
      features: { where: { enabled: true }, include: { feature: true } },
    },
  });
  if (!tenant) throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Tenant not found');
  if (tenant.status !== 'ACTIVE') {
    throw new AppError(403, ERROR_CODES.FORBIDDEN, `Account is ${tenant.status.toLowerCase()}`);
  }

  const db = await tenantPool.forTenant(tenant.id);
  if (!claims.impersonatedBy) {
    const session = await db.userSession.findUnique({ where: { id: claims.sid } });
    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Session revoked or expired');
    }
  }

  const user = await db.user.findUnique({
    where: { id: claims.sub },
    include: {
      firms: true,
      branches: true,
      roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } },
    },
  });
  if (!user || !user.isActive) throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'User disabled');

  const perms = new Set();
  for (const ur of user.roles) {
    for (const rp of ur.role.permissions) {
      perms.add(`${rp.permission.module}:${rp.permission.action}`);
    }
  }

  req.tenant = tenant;
  req.db = db;
  req.erpUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    isOwner: user.isOwner,
    sessionId: claims.sid ?? null,
    impersonatedBy: claims.impersonatedBy ?? null,
    firmIds: user.firms.map((f) => f.firmId),
    branchIds: user.branches.map((b) => b.branchId),
    permissions: perms,
  };
  next();
});

const MODULE_GROUP = {
  branches: 'firms',
  warehouses: 'firms',
  roles: 'users',
  categories: 'products',
  brands: 'products',
  stock_tally: 'inventory',
  stock_transfers: 'inventory',
  suppliers: 'customers',
  expenses: 'accounts',
};

const ALWAYS_ENABLED = new Set(['dashboard', 'sales', 'purchases', 'products', 'customers', 'invoice_templates', 'firms', 'settings', 'accounts']);

export const requireErpPerm = (module, action) => (req, _res, next) => {
  const enabled = req.tenant.package?.enabledModules;
  const groupKey = MODULE_GROUP[module] || module;
  if (enabled?.length && !ALWAYS_ENABLED.has(groupKey) && !enabled.includes(groupKey)) {
    return next(new AppError(403, ERROR_CODES.FORBIDDEN, `Module "${groupKey}" is not included in your package`));
  }
  if (req.erpUser.isOwner || req.erpUser.permissions.has(`${module}:${action}`)) return next();
  next(new AppError(403, ERROR_CODES.FORBIDDEN, `Missing permission ${module}:${action}`));
};

export function assertFirmAccess(req, firmId) {
  if (req.erpUser.isOwner) return;
  if (!req.erpUser.firmIds.includes(firmId)) {
    throw new AppError(403, ERROR_CODES.FORBIDDEN, 'No access to this firm');
  }
}

export function firmScope(req, firmId) {
  if (firmId) {
    assertFirmAccess(req, firmId);
    return { firmId };
  }
  return req.erpUser.isOwner ? {} : { firmId: { in: req.erpUser.firmIds } };
}

export function assertBranchAccess(req, branchId) {
  if (!branchId || req.erpUser.isOwner) return;
  if (req.erpUser.branchIds.length && !req.erpUser.branchIds.includes(branchId)) {
    throw new AppError(403, ERROR_CODES.FORBIDDEN, 'No access to this branch');
  }
}

export async function logErpActivity(req, action, entity, entityId, firmId) {
  try {
    await req.db.activityLog.create({
      data: {
        userId: req.erpUser?.id ?? null,
        firmId: firmId ?? null,
        action,
        entity,
        entityId,
      },
    });
  } catch {
    // non-fatal
  }
}
