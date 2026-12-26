// Creates the platform + demo tenant databases if missing (local dev).
import { config } from '../services/api/src/config/index.js';
import { createDatabase } from '../packages/database/src/admin.js';

for (const db of ['scotbridge_platform', 'scotbridge_tenant_demo']) {
  const created = await createDatabase(config, db);
  console.log(`${db}: ${created ? 'created' : 'already exists'}`);
}
