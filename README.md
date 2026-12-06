# Mukwano

Mukwano ("friend" in Luganda) is a governance-first platform for diaspora communities to pool money toward projects in their home countries.

[![CI](https://github.com/LevronC/mukwano/actions/workflows/ci.yml/badge.svg)](https://github.com/LevronC/mukwano/actions/workflows/ci.yml)

**Live demo:** https://mukwano-web.vercel.app

<!-- TODO: add docs/screenshots/dashboard.png -->

## What it does

Members form **Circles**, submit contributions, raise proposals and vote on them, and then carry out the projects that get funded. Every balance change, vote count and permission check runs in the API, never in the browser, so no single user can get around the governance rules from the UI. The MVP runs on simulated funds (`DEMO_MODE=true`), but the ledger and governance logic is the same code that would run in production.

## Engineering highlights

- **Governance enforced on the server:** each service method checks circle membership and role (`ensureMember` / `ensureAdmin`) before acting. Votes are unique per user through a database constraint, and proposals are closed server-side against the circle's quorum and approval thresholds.
- **Per-circle treasury locking:** every ledger write (contribution verification and project funding) first takes a row lock on its circle (`SELECT … FOR UPDATE`) inside the same transaction. Concurrent fundings therefore can't overdraw the treasury or fund one project twice, and contributions and fundings on a circle are serialized. Concurrency tests cover this with parallel requests.
- **Append-only ledger enforced by the database:** `ledger_entries` stores signed amounts with a running balance per circle. A Prisma migration installs a trigger that rejects any `UPDATE` or `DELETE`, and an integration test checks that Postgres refuses both.
- **Idempotent writes:** contribution submission honours an `Idempotency-Key` header and replays the stored response for 24 hours, keyed per user.
- **JWT sessions with refresh-token rotation:** 15-minute access tokens and 30-day refresh tokens (HS256). If a revoked refresh token is reused, the whole token family is revoked.
- **TOTP step-up for account-security actions:** optional authenticator-app 2FA (`otplib`). Once it is enabled, a password change or account deletion requires a TOTP check from the last 5 minutes. Financial actions are not behind step-up.
- **Rate limiting:** a global limit of 100 requests per minute, plus tighter per-route presets for login, signup, password reset, step-up and financial mutations.
- **Adapters behind `DEMO_MODE`:** payments, escrow, storage (local disk or Azure Blob) and notifications sit behind interfaces, and the implementation is chosen at startup. In demo mode, money enters a circle through recorded contributions that an admin verifies. The demo payment adapter turns card checkout off, and the demo escrow adapter only logs.
- **Error monitoring:** Sentry runs in both the API (`@sentry/node`) and the web app (`@sentry/react`).
- **Tests:** Vitest unit tests (API and web), API integration tests that use Fastify `inject` against a real Postgres, and Playwright E2E. CI runs typecheck, then `npm run test:ci` (the full API suite plus web unit tests, against a Postgres service), then Playwright. Last local run: 149 API tests (13 unit + 136 integration), 38 web unit tests, 6 Playwright tests, all passing.

## Architecture

```mermaid
flowchart LR
  B[Browser] --> W["React SPA<br/>(Vite, packages/web)"]
  W -- "/api/v1/*" --> API
  subgraph API["Fastify API (packages/api)"]
    direction LR
    M["middleware/<br/>auth · roles · step-up · idempotency · rate limits"] --> R[routes/] --> S["services/<br/>business rules + transactions"]
  end
  S --> P[Prisma ORM] --> DB[(PostgreSQL 16)]
  S -.-> ST[Stripe]
  S -.-> AZ[Azure Blob]
  S -.-> RE[Resend email]
  API -.-> SE[Sentry]
  W -.-> SE
```

Request path: `routes/` (schema validation and guards) → `services/` (rules and `$transaction` boundaries) → Prisma → PostgreSQL. External services are reached through adapters in `integrations/`, which are replaced by demo implementations when `DEMO_MODE=true`. Layers, API inventory and data model are in [`ARCHITECTURE.md`](ARCHITECTURE.md).

## Tech stack

| Layer | Technology |
|---|---|
| API | Node.js + Fastify 5 + TypeScript |
| Database | PostgreSQL 16 + Prisma ORM |
| Frontend | React 19 + Vite + TypeScript |
| Auth | JWT (HS256), 15-min access + 30-day refresh tokens |
| Testing | Vitest, Playwright |
| Observability | Sentry |
| Payments | Payment adapter interface: demo adapter + Stripe Checkout adapter (API-only) |
| Monorepo | npm workspaces |

## Scope & known limitations

- **Simulated funds only.** No real money moves. With `DEMO_MODE=true` the escrow adapter only logs and Stripe calls are disabled.
- **Stripe and live escrow are not wired to the product.** The Stripe adapter creates Checkout sessions and verifies signed webhooks, but no UI calls it and it is off in demo mode. The live escrow adapter is an empty placeholder.
- **Open: browser proof upload to Azure in non-demo mode.** This needs a Blob CORS rule and an `x-ms-blob-type` header in the upload request.
- **Open: no custom 404 page.** Unknown URLs fall through to React Router's default error screen.

## Repository structure

```
packages/
├── web/                         FRONTEND — React + Vite (port 5173)
│   └── src/
│       ├── router/index.tsx     every URL → page (lazy-loaded per route)
│       ├── features/<feature>/  auth, onboarding, dashboard, circles, contributions,
│       │                        proposals, projects, portfolio, explore, profile,
│       │                        admin, notifications, landing, legal
│       ├── components/          shared layout, theme, and UI primitives
│       ├── api/client.ts        the single HTTP client (token refresh + retry)
│       └── hooks/ lib/ styles/
├── api/                         BACKEND — Fastify + Prisma (port 4000)
│   ├── prisma/                  DATABASE schema.prisma + migrations/
│   └── src/
│       ├── app.ts               plugin + route registration
│       ├── routes/              HTTP endpoints
│       ├── middleware/          auth, roles, step-up, idempotency, rate limits
│       ├── services/            business logic (one class per domain)
│       ├── integrations/        Stripe, Azure Blob, Resend, demo adapters
│       └── db/                  Prisma connection
└── e2e/                         Playwright end-to-end tests
scripts/                         dev helper scripts
```

| Looking for… | Go to |
|---|---|
| Login page | `packages/web/src/features/auth/LoginPage.tsx` |
| Auth logic | `packages/api/src/services/auth.service.ts` |
| Contributions & ledger | `packages/api/src/services/contribution.service.ts` |
| Stripe | `packages/api/src/integrations/payments/stripe.payment.ts` |
| Database models | `packages/api/prisma/schema.prisma` |

---

## Prerequisites

Install these before anything else:

| Tool | Version | Check |
|---|---|---|
| **Node.js** | 22.x (see `.nvmrc`) | `node --version` |
| **npm** | 10.x (ships with Node 22) | `npm --version` |
| **Docker** (for PostgreSQL) | any recent | `docker --version` |

> If you prefer to run PostgreSQL without Docker, install PostgreSQL 16 locally and create a database named `mukwano` with user `mukwano` / password `mukwano`, then skip the Docker step below.

---

## Local Setup (step by step)

### 1. Clone and install dependencies

```bash
git clone https://github.com/LevronC/mukwano.git
cd mukwano
npm install
```

### 2. Create the API environment file

The repo ships a ready-to-use example. Copy it:

```bash
cp .env.example packages/api/.env
```

The default values in `.env.example` match the Docker Compose database below — you do **not** need to edit anything to run locally.

<details>
<summary>What each variable does</summary>

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Signs 15-minute access tokens (any string ≥ 32 chars) |
| `REFRESH_TOKEN_SECRET` | Signs 30-day refresh tokens (must differ from JWT_SECRET) |
| `DEMO_MODE` | `true` = simulated bank rails, real governance logic |
| `PORT` | API port (default 4000) |
| `CORS_ORIGIN` | Allowed browser origin (default http://localhost:5173) |
| `RESEND_API_KEY` | Optional — email delivery. Omit locally; verification links print to the API log instead |

</details>

### 3. Start PostgreSQL

```bash
docker compose up -d
```

This starts a PostgreSQL 16 container on port 5432 with user `mukwano`, password `mukwano`, database `mukwano` — matching the `DATABASE_URL` in `.env.example`.

Verify it is healthy:

```bash
docker compose ps
```

### 4. Generate the Prisma client and run migrations

```bash
npm -w packages/api run prisma:generate
npm -w packages/api run prisma:migrate:deploy
```

`prisma:generate` builds the TypeScript client from the schema.  
`prisma:migrate:deploy` creates all database tables from the committed migration history (17 migrations).

> **Do not skip this step.** Without it the database has no tables and every API request returns a 500 error.

### 5. Start the development servers

From the repository root:

```bash
npm run dev
```

This starts both servers in one terminal:

| Server | URL |
|---|---|
| API (Fastify) | http://localhost:4000 |
| Web app (Vite) | http://localhost:5173 |

The web app proxies `/api` to the API, so you only need to open **http://localhost:5173** in your browser.

> **Port conflict?** Run `npm run dev:kill` then `npm run dev` again.

---

## Running individual servers

```bash
npm run dev:api   # API only
npm run dev:web   # Web only
```

---

## Running tests

Tests never use your dev database. Vitest and Playwright both run against a separate test database: `TEST_DATABASE_URL` if set, otherwise `DATABASE_URL` with `_test` appended to the database name (`mukwano_test` with the default setup). It is created in the same Postgres and migrated automatically before each run (`packages/api/scripts/test-db.mjs`). As a safety check, a database whose name doesn't end in `_test` is refused.

### Unit tests

```bash
npm run test:unit
```

Runs Vitest unit tests for the API and frontend. The API `/healthz` test needs Postgres, and it also uses the test database.

### End-to-end tests (Playwright)

The E2E suite spins up the built API + Vite dev server automatically. You need to build the API first:

```bash
npm run build:api
npm run test:e2e
```

First run: install the Chromium browser for Playwright:

```bash
npm -w @mukwano/e2e exec playwright install chromium
```

> E2E tests create a throwaway user via the API in the test database. No manual seeding is needed. If an API is already running on port 4000 locally, Playwright reuses it, and that server uses whatever database it was started with, so stop `npm run dev` first.

### Full suite, as CI runs it (needs PostgreSQL)

```bash
docker compose up -d
npm run test:ci
```

Runs every API test (unit + integration against the test database) and the web unit tests.

### Type checking

```bash
npm run typecheck
```

---

## Useful scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start API + web together |
| `npm run dev:api` | API only |
| `npm run dev:web` | Web only |
| `npm run dev:kill` | Free ports 4000 and 5173 |
| `npm run build:api` | Compile API to `packages/api/dist/` |
| `npm run build:web` | Bundle frontend |
| `npm run test:unit` | Vitest unit tests |
| `npm run test:ci` | Full API suite (needs Postgres) + web unit tests, as run in CI |
| `npm run test:e2e` | Playwright E2E tests |
| `npm run typecheck` | TypeScript type check (no emit) |

---

## Product scope (MVP)

- Email-verified account signup with JWT auth
- Circle creation, membership, and role-based governance
- Contribution submission with pending → verified lifecycle
- Append-only treasury ledger
- Proposal creation with one-vote-per-user enforcement
- Project lifecycle tracking (approved → executing → complete, or cancelled)
- Portfolio and dashboard views
- Admin controls for moderation and platform oversight
- Public explore page (no login required)

---

## DEMO_MODE

When `DEMO_MODE=true` (the default for local dev), real bank transfer rails are replaced with simulated ones. All governance logic — vote counting, balance checks, ledger entries, permissions — runs identically to production. This lets you test the full flow without connecting real payment infrastructure.

---

## Docs

| File | Contents |
|---|---|
| `ARCHITECTURE.md` | Directory responsibilities, API inventory, database, integrations, testing |
| `SYSTEM_DESIGN.md` | System architecture and domain design |
| `packages/e2e/README.md` | E2E test guide (local + CI) |
