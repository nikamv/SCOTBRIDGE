# SCOTBRIDGE – Development Plan

Phases follow the master prompt; each ends with lint, tests, build, migration check, docs update and a report, then waits for approval.

| Phase | Scope |
|---|---|
| 0 | Inspection, docs |
| 1 | Monorepo, root .env, API skeleton, web apps, Expo, lint/format |
| 2 | Prisma platform + tenant schemas, migrations, connection manager, migration service |
| 3 | Auth (Argon2id, JWT, refresh rotation), tenant resolution, RBAC with firm/branch scope |
| 4 | Super Admin modules |
| 5 | Tenant provisioning pipeline |
| 6 | Database version manager |
| 7 | ERP foundation (users, firms, branches, warehouses) |
| 8 | Products, inventory, stock tally |
| 9 | Sales, purchases, invoice engine |
| 10 | Accounting and reports |
| 11 | Communication (SMS/SMTP/WhatsApp adapters, BullMQ) |
| 12 | Industry modules (7) |
| 13 | Mobile app + offline sync |
| 14 | Final testing, security review, deployment docs |

## Phase 2 notes
- Prisma needs two schemas/clients (platform, tenant) with separate generated output folders.
- Tenant DB creation via `CREATE DATABASE` using the maintenance connection, then `prisma migrate deploy` with a per-tenant URL.
- Needs PostgreSQL credentials with CREATEDB.
