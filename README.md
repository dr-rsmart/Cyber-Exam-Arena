# Cyber-Exam Arena — The Quadratic City (Mathematics)

A full-stack 3D competitive exam platform (**Cyber-Exam Arena**), launching with its Mathematics arena (**The Quadratic City**) built on **React 19, TypeScript, Three.js, Vite 8**, and a **Node.js 24 REST API + PostgreSQL (`pg`)** backend (with built-in SQLite fallback for offline/unit tests). Future subjects (e.g. Physical Sciences, Accounting, Life Sciences) plug in as dedicated arenas alongside Mathematics.

> **Practice vs Ranked Competition:** **Classic Arena** is an unranked practice test run to help new scholars learn the platform and does **not** count toward the Exam Mark or Fastest Fingers leaderboards. Only official exam packs (`NSC 2025 P1`, `NSC 2025 P2`) are ranked.

## Architecture Overview

- **Frontend (`src/`)**: Pure deterministic game state (`src/game/gameState.ts`), custom Math AST + Canvas/SVG renderers (`src/game/mathAst.ts`, `src/components/MathText.tsx`), Three.js 3D Arena (`src/game/ArenaScene.ts`), procedural Web Audio (`src/game/audioEngine.ts`), offline-first typed API client (`src/game/apiClient.ts`), and versioned per-profile `localStorage` fallback (`src/game/storage.ts`).
- **Backend & REST API (`server/`)**: Versioned `/api/v1/*` HTTP server (`server/app.ts`, `server/index.ts`) with email/password authentication (`scrypt` + `HttpOnly` sessions), server-side anti-tamper score validation (`server/validation.ts`), sliding-window IP rate limiting, strict CSP & security headers (`server/security.ts`), structured JSON logging, static `dist/` SPA serving, and graceful shutdown.
- **Database (`server/db.ts`, `server/repository.ts`)**: Native **PostgreSQL** via `pg.Pool` when `DATABASE_URL` is configured (with automatic `node:sqlite` fallback when omitted), featuring transactional schema migrations (`schema_migrations`), foreign keys, partial unique email indexing, composite leaderboard ranking indices, monotonic mastery protection, and idempotent benchmark seeding.
- **Rust + Bevy Rebuild (`cyber-exams-bevy/`)**: 6-crate hexagonal ECS workspace targeting Native Desktop and WebAssembly (`wasm32-unknown-unknown`). See [`cyber-exams-bevy/README.md`](./cyber-exams-bevy/README.md).

## Quick Start

**Prerequisites:** Node.js 22.5+ (Node 24 recommended) and PostgreSQL 16+ (optional — falls back to local SQLite if `DATABASE_URL` is not set).

```bash
# 1. Install dependencies
npm install

# 2. Configure local PostgreSQL (copy .env.example to .env and set DATABASE_URL)
npm run db:check

# 3. Run strict type-check, 119-puzzle Math QA, API/DB integration tests & production build
npm run check

# 4a. Development mode (run API server + Vite dev server with /api proxy)
npm run dev:server
npm run dev

# 4b. Production full-stack mode (serves built dist/ + /api/v1/* + PostgreSQL)
npm run build
npm run start
```

## REST API (`/api/v1`)

| Method & Endpoint | Description |
|---|---|
| `GET /api/v1/health` | Liveness probe + service uptime |
| `GET /api/v1/ready` | Database connectivity (`postgresql` or `sqlite`) + schema migration version readiness probe |
| `POST /api/v1/auth/register` | Sign up with email, `scrypt`-hashed password & scholar profile (sets `HttpOnly` session cookie) |
| `POST /api/v1/auth/login` | Sign in with email & password (returns persistent session cookie & `mustChangePassword` flag) |
| `GET /api/v1/auth/me` | Restores active persistent login session |
| `POST /api/v1/auth/logout` | Signs out and invalidates the active session cookie |
| `POST /api/v1/auth/forgot-password` | Resets account password to temporary `Password123` and requires a new password |
| `POST /api/v1/auth/change-password` | Updates password from `Password123` (or current password) to a new personal password |
| `GET /api/v1/campaigns` | Registered campaign packs & verified mark totals |
| `GET /api/v1/profiles` | Paginated player profiles |
| `POST /api/v1/profiles` / `PUT /api/v1/profiles/:id` | Create or update a scholar profile |
| `GET /api/v1/profiles/:id/progress` | Retrieve per-campaign progress & mastery |
| `PUT /api/v1/profiles/:id/progress/:campaignId` | Monotonic best-score & sector-unlock sync |
| `PUT /api/v1/profiles/:id/mastery/:campaignId` | Monotonic puzzle mastery sync (validates canonical puzzle IDs) |
| `POST /api/v1/runs` | Anti-tamper validated run submission returning Exam Mark & Fastest Fingers ranks |
| `GET /api/v1/leaderboards` | Paginated dual leaderboards for official ranked packs (`?board=exam_mark|fastest_fingers&campaign=all|nsc-2025-p1|nsc-2025-p2&limit=50&offset=0`; `classic` test run excluded) |

