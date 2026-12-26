# Database Architecture

- **Platform DB** `scotbridge_platform` – schema `packages/database/platform/schema.prisma` (27 tables, no subscription tables).
- **Tenant DB** `scotbridge_tenant_<name>` – schema `packages/database/tenant/schema.prisma` (common + industry tables). One database per customer.
- Prisma clients are generated to `packages/database/generated/{platform,tenant}` (git-ignored; run `npm run db:generate`).
- Money `Decimal(18,2)`, quantities `Decimal(18,3)`, rates `Decimal(9,4)`. Firm-owned rows carry `firm_id`; branch-specific rows `branch_id`.
- Some low-traffic tables hold `firm_id`/ids as plain indexed columns instead of Prisma relations; FK constraints for them are to be added in later migrations as each module is built.

## Services (`packages/database/src`)
| File | Purpose |
|---|---|
| `admin.js` | create/drop/size databases (names must match `scotbridge_[a-z0-9_]+`), tenant URL builder |
| `crypto.js` | AES-256-GCM for stored credentials (`ENCRYPTION_KEY`) |
| `clients.js` | platform client; `TenantConnectionManager` – LRU pool of per-tenant clients, credentials read only from platform DB |
| `migrations.js` | status, version mapping (`tenant/migrations/versions.json`), `migrateTenant` (connect → status → advisory lock → `migrate deploy` → verify tables + history) |

## Commands
```
npm run db:create-dev     # create platform + demo tenant DBs
npm run db:platform:dev -- --name <n>   # new platform migration
npm run db:tenant:dev -- --name <n>     # new tenant migration (against demo tenant DB)
npm run db:generate
```
Production uses `migrate deploy` only; never `db push`.

## Migration rules
New tenant migration → add entry to `versions.json` when releasing a version. Failed migrations are never marked successful; retry re-runs `migrate deploy`.
