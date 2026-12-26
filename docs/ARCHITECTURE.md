# SCOTBRIDGE – Architecture

## Overview
Modular-monolith Express API (`services/api`) shared by three clients: Super Admin web, Customer ERP web, Expo mobile app.

```
apps/super-admin  ─┐
apps/erp-web      ─┼─►  services/api (Express, /api/v1) ─► platform DB (scotbridge_platform)
apps/mobile       ─┘            │                      └► tenant DB per customer (scotbridge_tenant_*)
packages/shared   (constants, Zod schemas, errors, business rules – used by all)
packages/database (Prisma platform + tenant schemas, connection manager, migration service)
```

## Key rules
- Customer → 1 industry, 1 database, 1 owner, 1 subdomain; many firms (same industry); firms have branches and warehouses.
- Tenant resolved only from verified domain mapping + authenticated session; never from client-supplied IDs/DB names.
- Single root `.env`, validated by Zod in `services/api/src/config/env.js`. Frontends use Vite proxy (`/api` → backend) and never see secrets.
- Money/quantities: PostgreSQL NUMERIC + decimal arithmetic (no JS floats).
- No TypeScript; JavaScript (ES modules) everywhere.

## Implemented in Phase 1
- Express app factory (`app.js`), helmet, CORS allow-list, pino logging with redaction, central error handler, `/api/v1/health`, `/api/v1/health/db`, Swagger at `/api-docs`.
- Two Vite+React+Tailwind apps with TanStack Query, proxying `/api`.
- Expo mobile project scaffold.
- Placeholder `packages/database` (Phase 2).
