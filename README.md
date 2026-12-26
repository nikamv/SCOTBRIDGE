# SCOTBRIDGE

Multi-industry, multi-tenant SaaS ERP: Super Admin web, Customer ERP web, Expo mobile app, one Express API.
Stack: Node.js, Express, PostgreSQL, Prisma (from Phase 2), React + Vite + Tailwind, React Native + Expo. JavaScript only.

## Installation
```
npm install                       # root workspaces (api, super-admin, erp-web, packages)
npm install --prefix apps/mobile  # mobile (outside workspaces)
```

## Environment configuration
Only ONE active env file: root `.env` (copy `.env.example`). Validated at startup by Zod; missing values give a clear error. Never commit it.

| Variable | Purpose |
|---|---|
| NODE_ENV, APP_NAME, APP_ENV | Runtime mode / naming |
| APP_PORT, APP_URL | API port / public URL |
| SUPER_ADMIN_URL, ERP_WEB_URL | Web origins (CORS allow-list) |
| DATABASE_HOST/PORT/USER/PASSWORD/SSL | PostgreSQL server (maintenance/provisioning) |
| PLATFORM_DATABASE_URL | Platform DB connection |
| TENANT_DATABASE_HOST/PORT/USER/PASSWORD | Credentials used to reach tenant DBs |
| JWT_ACCESS_SECRET / JWT_REFRESH_SECRET (min 32 chars) | Token signing |
| JWT_ACCESS_EXPIRES_IN / JWT_REFRESH_EXPIRES_IN | Token lifetimes |
| REDIS_URL | BullMQ (later phases) |
| DEFAULT_TIMEZONE / CURRENCY / COUNTRY | Defaults |
| FILE_STORAGE_DRIVER, LOCAL_UPLOAD_PATH | Local file storage |
| SMTP_* | Email provider (mock until set) |
| SMS_* | SMS provider (mock until set) |
| WHATSAPP_* | WhatsApp provider (mock until set) |
| LOG_LEVEL | pino level |

## Database setup / migrations
Phase 2 (not yet implemented). `npm run check:db` verifies PostgreSQL connectivity now.

## Local start
```
npm run dev:api          # http://localhost:5000  (Swagger: /api-docs)
npm run dev:super-admin  # http://localhost:5173
npm run dev:erp          # http://localhost:5174
npm run dev:mobile       # Expo
```
Mobile on a physical device: use your computer's LAN IP, not localhost, for the API base URL.

## Tests / lint / build
```
npm test    npm run lint    npm run build
```

## Structure
`apps/{super-admin,erp-web,mobile}`, `services/api`, `packages/{shared,database}`, `docs`, `scripts`, `storage`.

## Troubleshooting
- "Invalid or missing configuration": fix `.env` per message.
- `/api/v1/health/db` 503: set the real PostgreSQL password in `.env`; ensure service `postgresql-x64-19` is running.
- `psql` not found: add `C:\Program Files\PostgreSQL\19\bin` to PATH.
