import { config } from '../services/api/src/config/index.js';
import { checkPostgres } from '../services/api/src/db-check.js';

const r = await checkPostgres(config);
console.log(r.ok ? `PostgreSQL OK (version ${r.version})` : `PostgreSQL FAILED: ${r.error}`);
process.exit(r.ok ? 0 : 1);
