import { platform } from './db.js';
import { logger } from '../logger.js';

/** Writes a platform audit log entry. Never throws into the request path. */
export async function audit(req, action, { entity, entityId, tenantId, meta } = {}) {
  try {
    await platform.platformAuditLog.create({
      data: {
        userId: req?.user?.id ?? null,
        tenantId: tenantId ?? null,
        action,
        entity,
        entityId,
        meta,
        ip: req?.ip,
      },
    });
  } catch (e) {
    logger.error({ err: e }, 'audit log failed');
  }
}
