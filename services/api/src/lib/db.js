import { getPlatformClient, TenantConnectionManager } from '@scotbridge/database';
import { config } from '../config/index.js';

export const platform = getPlatformClient(config);
export const tenants = new TenantConnectionManager(config);
