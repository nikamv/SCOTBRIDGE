import pkgPlatform from '../generated/platform/index.js';
import pkgTenant from '../generated/tenant/index.js';
import { decryptSecret } from './crypto.js';
import { tenantUrl } from './admin.js';

const { PrismaClient: PlatformClient } = pkgPlatform;
const { PrismaClient: TenantClient } = pkgTenant;

let platform;
export function getPlatformClient(config) {
  platform ??= new PlatformClient({ datasources: { db: { url: config.PLATFORM_DATABASE_URL } } });
  return platform;
}

/**
 * Tenant connection manager: one pooled Prisma client per tenant database, LRU-capped.
 * Credentials come only from the platform DB record (encrypted) - never from request input.
 */
export class TenantConnectionManager {
  constructor(config, { maxClients = 25 } = {}) {
    this.config = config;
    this.maxClients = maxClients;
    this.clients = new Map();
  }

  async forTenant(tenantId) {
    const hit = this.clients.get(tenantId);
    if (hit) {
      this.clients.delete(tenantId);
      this.clients.set(tenantId, hit);
      return hit;
    }
    const rec = await getPlatformClient(this.config).tenantDatabase.findUnique({ where: { tenantId } });
    if (!rec) throw new Error('Tenant database not provisioned');
    let creds = {};
    if (rec.credentialsEnc) {
      creds = JSON.parse(decryptSecret(rec.credentialsEnc, this.config.ENCRYPTION_KEY));
    }
    const url = tenantUrl(this.config, rec.databaseName, creds);
    const client = new TenantClient({ datasources: { db: { url: `${url}?connection_limit=5` } } });
    this.clients.set(tenantId, client);
    if (this.clients.size > this.maxClients) {
      const oldest = this.clients.keys().next().value;
      await this.clients.get(oldest).$disconnect();
      this.clients.delete(oldest);
    }
    return client;
  }

  async evict(tenantId) {
    const c = this.clients.get(tenantId);
    if (c) await c.$disconnect();
    this.clients.delete(tenantId);
  }

  async closeAll() {
    await Promise.all([...this.clients.values()].map((c) => c.$disconnect()));
    this.clients.clear();
  }
}

export { PlatformClient, TenantClient };
