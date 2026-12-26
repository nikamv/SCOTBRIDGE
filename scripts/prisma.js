// Runs the Prisma CLI with the ROOT .env loaded (single env file policy).
// Usage: node scripts/prisma.js <platform|tenant> <prisma args...>
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(root, '.env') });

const [target, ...args] = process.argv.slice(2);
if (!['platform', 'tenant'].includes(target)) {
  console.error('first argument must be platform or tenant');
  process.exit(2);
}
const env = { ...process.env };
if (target === 'tenant' && !env.TENANT_DATABASE_URL) {
  // Dev default: migrate against the demo tenant DB.
  const u = encodeURIComponent(env.TENANT_DATABASE_USER);
  const p = encodeURIComponent(env.TENANT_DATABASE_PASSWORD);
  env.TENANT_DATABASE_URL = `postgresql://${u}:${p}@${env.TENANT_DATABASE_HOST}:${env.TENANT_DATABASE_PORT}/scotbridge_tenant_demo`;
}
const schema = path.join(root, 'packages/database', target, 'schema.prisma');
const r = spawnSync('npx', ['prisma', ...args, '--schema', schema], {
  stdio: 'inherit',
  env,
  shell: true,
  cwd: root,
});
process.exit(r.status ?? 1);
