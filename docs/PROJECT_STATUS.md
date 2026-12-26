# SCOTBRIDGE – Project Status

_Last updated: Phase 1 (foundation)._

## Phase 0 – Inspection (2026-12-26)
| Item | Result |
|---|---|
| Workspace `c:\SCOTBRIDGE` | Empty; no pre-existing code (nothing overwritten) |
| Node.js | v26.13.1 |
| npm | 11.20.0 |
| Git | 2.56.1 (repo initialised; remote `origin` = https://github.com/nikamv/SCOTBRIDGE.git) |
| PostgreSQL | Windows service `postgresql-x64-19` running, port 5432 reachable. `psql` is not on PATH (`C:\Program Files\PostgreSQL\19\bin`) |
| Redis | Not running on 6379 (not needed until background jobs, Phase 11) |
| Docker | Not installed (optional) |

## Phase status
| Phase | Status |
|---|---|
| 0 Inspection | Done |
| 1 Foundation | Done pending approval (see report in chat) |
| 2–14 | Not started |

## Known issues / decisions
- Mobile app (`apps/mobile`) is kept outside npm workspaces so Metro/Expo resolve their own dependency tree.
- PostgreSQL password must be set in root `.env` (`DATABASE_PASSWORD`, `PLATFORM_DATABASE_URL`, `TENANT_DATABASE_PASSWORD`).



