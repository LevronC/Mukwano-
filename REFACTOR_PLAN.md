# Mukwano — Interview-Ready Refactor Plan (Phase 1: Audit)

> Status: **PHASES 1–3 COMPLETE (2026-11-22)** on branch `refactor/interview-ready-structure` (from `e0a00dd`). See §16 for the execution record.
> Approved decisions: keep `packages/*` (no workspace rename — Batch A dropped); reporting split (D1, D2); circle-service split conditional on test coverage (D3); frontend features (E1–E12); CircleDetail tab extraction (E14); dead-code removal (E13) after final reference check; `tmp/presentations/` untouched.
> Audit date: 2026-11-22 · Starting commit: `e0a00dd` (main) · Uncommitted: `cookbook/` (untracked, not ours — will not be touched)

**Goal:** an interviewer says "show me X" and the answer is one or two clicks from the repo root.
**Constraint:** structural only — zero behavior, contract, schema, or env-var changes.

---

## 1. Repository overview

| Item | Actual |
|---|---|
| Monorepo | npm workspaces, `packages/*` → `@mukwano/api`, `@mukwano/web`, `@mukwano/e2e` |
| Frontend | React 19 + Vite 8 + React Router 7 + TanStack Query + Tailwind 4 (`packages/web`) |
| Backend | Fastify 5 + TypeScript (ESM, `.js` import suffixes) (`packages/api`) |
| Database | PostgreSQL 16 via Prisma 7 (`@prisma/adapter-pg`), 18 models, 16 migrations |
| Integrations | Stripe (payments), Azure Blob (storage), Resend (email), fawazahmed0 currency API (FX), Sentry (both apps) |
| Deploy | API → Vercel serverless (`packages/api/api/index.ts`, Root Directory = `packages/api`) and Railway (`node packages/api/dist/server.js`); Web → Vercel (root `vercel.json`, output `packages/web/dist`) |
| CI | `.github/workflows/e2e.yml` (uses `working-directory: packages/api|web|e2e`) |

**Not Next.js.** The pasted target layout assumes Next.js `src/app/` routing. Mukwano has no framework-mandated routing folders, so there are no `page.tsx`/`route.ts` entry-point constraints. The only framework-required locations are:
- Web: `index.html` → `src/main.tsx` (Vite), `vite.config.ts`, `tsconfig*.json`, `components.json` (shadcn aliases `@/components`, `@/lib/utils`).
- API: `src/server.ts` (local/Railway), `api/index.ts` (Vercel function), `prisma/schema.prisma` + `prisma/migrations/` (referenced by both `prisma.config.ts` files and Vercel `includeFiles`).

### Entry points
| Purpose | File |
|---|---|
| Web bootstrap | `packages/web/src/main.tsx` |
| Web route table | `packages/web/src/router/index.tsx` |
| API app composition (plugins + route registration + error handler) | `packages/api/src/app.ts` |
| API local server | `packages/api/src/server.ts` |
| API Vercel handler | `packages/api/api/index.ts` |

### Build & test commands
`npm run dev` · `npm run typecheck` · `npm run build:api` · `npm run build:web` · `npm run test:unit` · `npm -w @mukwano/api run test:all` (needs Postgres) · `npm run test:e2e` (needs Postgres + both servers)

---

## 2. Existing architecture

```
packages/
├── api/
│   ├── api/index.ts            Vercel serverless entry
│   ├── prisma/                 schema.prisma + migrations/
│   ├── scripts/                deploy-triggers.mjs (ledger immutability triggers), vercel-migrate, vercel-prisma-bundle
│   ├── src/
│   │   ├── app.ts / server.ts
│   │   ├── routes/             HTTP endpoints (auth/ split per endpoint; others one file per resource)
│   │   ├── services/           12 *.service.ts — business logic AND all Prisma queries
│   │   ├── adapters/           azure-blob.storage.ts, stripe.payment.ts
│   │   ├── plugins/            Fastify plugins: env, prisma (DB connection!), jwt, cors, helmet, rate-limit,
│   │   │                       demo-mode (hides 6 adapter classes), email, notifications, sanitize-input, deadline-cron
│   │   ├── hooks/              auth-guard, require-*, idempotency (= middleware)
│   │   ├── guards/             circle-permission.guard.ts (= middleware, unused)
│   │   ├── lib/ constants/ errors/ types/
│   │   └── http-rate-limit-presets.ts  (loose file at src root)
│   └── test/                   vitest (integration tests need Postgres; test/unit does not, except healthz)
├── web/src/
│   ├── pages/                  route-level screens (some foldered, some loose at pages/ root)
│   ├── components/             mix of shared (ui, layout, theme) AND feature (circles, dashboard, explore, landing, admin, auth, notifications)
│   ├── contexts/AuthContext.tsx
│   ├── api/client.ts, types.ts
│   ├── hooks/ lib/ data/ observability/ router/ test/ assets/
│   └── main.tsx, App.tsx (dead), index.css
└── e2e/                        Playwright
```

**Layering already present (good):** route → service → Prisma. Routes are thin (JSON-schema validation + call service + reply). That is the controller role already; adding a separate `controllers/` layer would be a redundant pass-through and is **not** proposed.

**Layering absent:** there is no repository layer — services call `this.fastify.prisma.*` directly (≈250 call sites across 12 services + 6 non-service files). Creating repositories would change code in every service and is **out of scope** (behavior risk, not a move). Interview answer: "services own their queries; the Prisma client is injected via a Fastify plugin."

---

## 3. Navigation problems

| # | Problem | Evidence | Interview impact |
|---|---|---|---|
| N1 | Top level says `packages/api` / `packages/web`, not frontend/backend | root listing | "Where is your backend?" needs explanation before a click |
| N2 | DB connection lives in `plugins/` next to cors/helmet | `src/plugins/prisma.ts` | "Show me how you connect to the DB" → hunt through 11 plugins |
| N3 | Ledger immutability (a headline feature) is in a deploy script | `packages/api/scripts/deploy-triggers.mjs` | Hard to show the "append-only ledger" claim |
| N4 | Middleware split across `hooks/`, `guards/`, plus `http-rate-limit-presets.ts` at `src/` root | 3 locations | "Show me your auth middleware" is ambiguous |
| N5 | Integrations hidden inside a plugin | `plugins/demo-mode.ts` defines Demo/Live Escrow, Local/Remote Storage, Console/Provider Notification adapters; real adapters in `adapters/`; Resend in `services/email.service.ts`; FX HTTP client in `services/exchange.service.ts` | "Show me your external integrations" → 4 places |
| N6 | `routes/reporting.ts` + `services/reporting.service.ts` contain the whole **admin** API and the **dashboard/portfolio** API | 22 endpoints, `/admin/*`, `/dashboard`, `/portfolio` | "Show me the admin API" → nobody guesses "reporting" |
| N7 | Frontend features scattered: a feature's page is in `pages/x/`, its components in `components/x/`, its data in `data/`, its logic in `lib/` | e.g. Explore: `pages/ExplorePage.tsx` + `components/explore/*` + `data/exploreEditorialData.ts`; Onboarding: `pages/onboarding/*` + `lib/onboarding-*.ts` | Feature walkthrough needs 3–4 directories |
| N8 | Inconsistent page placement | `DashboardPage`, `PortfolioPage`, `ProfilePage`, `ExplorePage`, `SplashPage` loose in `pages/`; others foldered | Can't predict where a page lives |
| N9 | Login flow spans 4 unrelated folders | `pages/auth/LoginPage.tsx`, `contexts/AuthContext.tsx`, `api/client.ts`, `components/auth/VerifyEmailBanner.tsx` | "Show me how login works" (frontend half) |
| N10 | Dead/stub files add noise | `App.tsx`, 12 stub `components/ui/*` (see §11) | Interviewer opens `App.tsx` first — it returns `null` |
| N11 | Oversized files | see §10 (6 backend services, 13 frontend files > 300 lines) | Scrolling during a demo |
| N12 | Compiled artifacts tracked in git next to sources | `vite.config.js`, `vite.config.d.ts`, `vitest.config.js/.d.ts`, `*.tsbuildinfo` | "Which config is real?" |

---

## 4. Proposed architecture

### Decision: two physical workspaces, four visible domains

The four domains are made visible **at the root (frontend, backend)** and **one click inside backend (db, services, integrations, middleware)**.

**Why not literal root-level `db/` and `services/`?** Services and the DB client are TypeScript compiled by the API's `tsc` (`rootDir` = `src`), bundled by Vercel with Root Directory = `packages/api` and `includeFiles: src/**,prisma/**`. Moving them outside the API package would require a third workspace package, new build wiring, and changes to the Vercel function bundle — a real regression risk for zero runtime benefit. Instead, `backend/src/` exposes `db/`, `services/`, `integrations/`, `middleware/`, `routes/` as direct children, and the root `README.md` / `INTERVIEW_GUIDE.md` will link straight to each.

### Target tree

```
Mukwano-/
├── frontend/                          ← was packages/web   (USER INTERFACE)
│   └── src/
│       ├── main.tsx                   Vite entry (framework-required)
│       ├── router/index.tsx           ★ every URL → page in one file
│       ├── features/                  ★ one folder per product feature
│       │   ├── auth/                  LoginPage, SignupPage, ForgotPassword, ResetPassword, VerifyEmail*, VerifyEmailBanner, AuthContext
│       │   ├── onboarding/            5 Onboarding*Page + onboarding-display.ts, onboarding-gate.ts (+ test)
│       │   ├── dashboard/             DashboardPage, DashboardCurrencyConverter
│       │   ├── circles/               CirclesListPage, CircleDetailPage, NewCirclePage, JoinByCodePage, CircleShowcaseCard, CircleSectorFilterBar, circleShowcaseModel, circleCoverPresets
│       │   ├── contributions/         NewContributionPage
│       │   ├── proposals/             NewProposalPage, ProposalDetailPage
│       │   ├── projects/              ProjectDetailPage
│       │   ├── portfolio/             PortfolioPage
│       │   ├── explore/               ExplorePage, ExploreCommunityNews, ExploreImpactFeatured, ExploreTrendingAfrica, exploreEditorialData
│       │   ├── profile/               ProfilePage
│       │   ├── admin/                 AdminPage, AdminAnalyticsCharts
│       │   ├── notifications/         NotificationPanel, useNotifications
│       │   ├── landing/               SplashPage, LandingPage, LandingSections, LegalModals, useSimpleLandingHero
│       │   └── legal/                 TermsPage, PrivacyPage
│       ├── components/                SHARED only: ui/ (progress, scroll-expansion-hero), layout/ (AppLayout), theme/
│       ├── api/                       client.ts (HTTP + token refresh), types.ts   ← frontend→backend boundary
│       ├── hooks/                     generic hooks: useApiError, usePrefersReducedMotion
│       ├── lib/                       generic utils: utils.ts, time-greeting.ts (+ test)
│       ├── styles/index.css
│       ├── observability/  assets/  test/
│
├── backend/                           ← was packages/api   (SERVER-SIDE)
│   ├── api/index.ts                   Vercel entry (framework-required path)
│   ├── prisma/                        ★ DATABASE schema + migrations (Prisma-required; unchanged)
│   │   ├── schema.prisma
│   │   └── migrations/
│   ├── scripts/                       deploy-time scripts (deploy-triggers, vercel-migrate, vercel-prisma-bundle)
│   ├── src/
│   │   ├── app.ts                     ★ plugin + route registration (the API map)
│   │   ├── server.ts
│   │   ├── routes/                    ★ HTTP endpoints = controllers (validation schema + delegate)
│   │   │   ├── auth/                  login.ts, signup.ts, refresh.ts, … (unchanged)
│   │   │   ├── circles.ts  contributions.ts  proposals.ts  projects.ts
│   │   │   ├── dashboard.ts           ← split from reporting.ts (/dashboard, /portfolio, /portfolio/summary)
│   │   │   ├── admin.ts               ← split from reporting.ts (/admin/*)
│   │   │   ├── exchange.ts  notifications.ts  support-flags.ts  config.ts  webhooks.ts
│   │   ├── middleware/                ★ was hooks/ + guards/ + http-rate-limit-presets.ts
│   │   ├── services/                  ★ BUSINESS LOGIC (unchanged filenames, see §8)
│   │   ├── integrations/              ★ was adapters/ + adapter classes extracted from plugins/demo-mode.ts
│   │   │   ├── payments/              stripe.payment.ts (Stripe + Demo), escrow.adapter.ts
│   │   │   ├── storage/               azure-blob.storage.ts, storage.adapter.ts (Local/Remote)
│   │   │   ├── email/                 email.service.ts (Resend)
│   │   │   └── notifications/         notification.adapter.ts (Console/Provider)
│   │   ├── db/                        ★ prisma.plugin.ts (was plugins/prisma.ts — connection, SSL, pool)
│   │   ├── plugins/                   remaining Fastify plugins: env, jwt, cors, helmet, rate-limit, sanitize-input, demo-mode (wiring only), email, notifications, deadline-cron
│   │   ├── lib/  constants/  errors/  types/
│   └── test/
│
├── e2e/                               ← was packages/e2e  (Playwright)
├── README.md  ARCHITECTURE.md  INTERVIEW_GUIDE.md   (Phase 3)
```

### Fallback option (if renaming workspaces is not approved)
Keep `packages/api` and `packages/web` and apply every *internal* move above. Navigation cost: +1 click (`packages/`), and the root README provides a "Frontend → `packages/web/src`, Backend → `packages/api/src`" table. All deployment risk from M1–M3 (§12) disappears.

### What is deliberately **not** proposed
- No `controllers/` layer (routes already are controllers).
- No `validators/` folder: validation is Fastify JSON-schema inline in each route; extracting it is optional cosmetic churn. (Can add in a later pass if desired.)
- No `repositories/` layer (would rewrite ~250 query call sites).
- No moving `prisma/` out of the API package or renaming it (Prisma convention; referenced by 2 configs + Vercel bundle).
- No renaming `LoginPage` → `LoginForm` etc. (`*Page` = routed screen is already descriptive and consistent).
- No change to `@mukwano/*` package names, import alias `@/`, URLs, endpoints, env vars.

---

## 5. Frontend map (current → interview answer)

| Ask | Current path | Proposed path |
|---|---|---|
| Frontend root | `packages/web/src` | `frontend/src` |
| All routes/pages | `packages/web/src/router/index.tsx` | `frontend/src/router/index.tsx` |
| Login page | `packages/web/src/pages/auth/LoginPage.tsx` | `frontend/src/features/auth/LoginPage.tsx` |
| Auth state (login/logout/refresh calls) | `packages/web/src/contexts/AuthContext.tsx` | `frontend/src/features/auth/AuthContext.tsx` |
| HTTP client / token handling | `packages/web/src/api/client.ts` | `frontend/src/api/client.ts` |
| Shared UI | `packages/web/src/components/{ui,layout,theme}` | `frontend/src/components/{ui,layout,theme}` |
| Styles | `packages/web/src/index.css` | `frontend/src/styles/index.css` |

## 6. Backend map

| Ask | Current | Proposed |
|---|---|---|
| Backend root / API registration | `packages/api/src/app.ts` | `backend/src/app.ts` |
| Endpoints | `packages/api/src/routes/` | `backend/src/routes/` |
| Auth middleware (JWT check) | `packages/api/src/hooks/auth-guard.ts` | `backend/src/middleware/auth-guard.ts` |
| Admin / step-up / email-verified guards | `packages/api/src/hooks/require-*.ts` | `backend/src/middleware/require-*.ts` |
| Idempotency | `packages/api/src/hooks/idempotency.ts` | `backend/src/middleware/idempotency.ts` |
| Rate-limit presets | `packages/api/src/http-rate-limit-presets.ts` | `backend/src/middleware/rate-limit-presets.ts` |
| Global error handling | `packages/api/src/app.ts` (`setErrorHandler`) + `src/errors/http-errors.ts` | same, under `backend/` |

### API inventory (unchanged by the refactor; all under `/api/v1`)
| Route file | Endpoints |
|---|---|
| `routes/auth/*` (10 files) | `POST /auth/{signup,login,refresh,logout,verify-email,resend-verification,forgot-password,reset-password,step-up,dev-verify,totp/setup,totp/confirm}`, `DELETE /auth/totp`, `GET/PATCH/DELETE /auth/me`, `GET /auth/me/circles`, `GET /auth/me/residence-peer-count`, `POST /auth/me/change-password` |
| `routes/circles.ts` | 20 endpoints: CRUD, explore, join/leave, join-requests, invite codes, members/roles, governance, permissions, close |
| `routes/contributions.ts` | 11: create/list/get, verify/reject, proof upload/confirm/view, pay (Stripe), `/circles/:id/ledger`, `/circles/:id/treasury` |
| `routes/proposals.ts` | 6: create/list/get, vote, close, delete |
| `routes/projects.ts` | 6: create/list/get/update, updates (post/list) |
| `routes/reporting.ts` | 3 user (`/dashboard`, `/portfolio`, `/portfolio/summary`) + 19 admin (`/admin/*`) |
| `routes/exchange.ts` | 2 FX endpoints |
| `routes/notifications.ts` | `GET /notifications`, `PATCH /notifications/read-all` |
| `routes/support-flags.ts` | 1 `POST` |
| `routes/config.ts` | `GET /config` |
| `routes/webhooks.ts` | `POST /webhooks/stripe` |
| `app.ts` (non-prefixed) | `GET /`, `GET /healthz`, `GET /favicon.ico` |

## 7. Database map

| Ask | Current | Proposed |
|---|---|---|
| Models / schema (18 models) | `packages/api/prisma/schema.prisma` | `backend/prisma/schema.prisma` |
| Migrations (16) | `packages/api/prisma/migrations/` | `backend/prisma/migrations/` |
| Connection / client / SSL | `packages/api/src/plugins/prisma.ts` | `backend/src/db/prisma.plugin.ts` |
| Ledger append-only triggers | `packages/api/scripts/deploy-triggers.mjs` (+ `prisma.ts`) | `backend/scripts/deploy-triggers.mjs` (documented from `backend/src/db/README` pointer in ARCHITECTURE.md) |
| Prisma CLI config | `prisma.config.ts` (root) + `packages/api/prisma.config.ts` | same files, path strings updated |
| Seeds | none found | N/A |
| Representative query | `packages/api/src/services/contribution.service.ts` (ledger insert / treasury) | `backend/src/services/contribution.service.ts` |

Models: User, RefreshToken, EmailToken, IdempotencyKey, LoginAttempt, Circle, GovernanceConfig, CircleMembership, Contribution, ProofDocument, LedgerEntry, Proposal, Vote, Project, ProjectUpdate, Notification, AuditLog, SupportFlag.

## 8. Services map

| Business responsibility | Current | Proposed |
|---|---|---|
| Auth (signup, login, refresh rotation, TOTP, step-up, password reset) | `services/auth.service.ts` | `backend/src/services/auth.service.ts` |
| Circles & membership & governance config | `services/circle.service.ts` | same dir |
| Contributions, proofs, ledger, treasury | `services/contribution.service.ts` | same dir |
| Proposals & voting | `services/proposal.service.ts` | same dir |
| Projects & updates | `services/project.service.ts` | same dir |
| Dashboard & portfolio | `services/reporting.service.ts` (lines 55–380) | `services/dashboard.service.ts` (split, §10) |
| Admin operations | `services/reporting.service.ts` (lines 382–673) | `services/admin.service.ts` (split, §10) |
| Admin analytics | `services/analytics.service.ts` | same dir |
| FX rates | `services/exchange.service.ts` | same dir (business + cached external fetch) |
| Notifications | `services/notification.service.ts` | same dir |
| Audit log | `services/audit-log.service.ts` | same dir |
| Support flags | `services/support.service.ts` | same dir |
| **Integrations** | | |
| Stripe payments | `adapters/stripe.payment.ts` | `integrations/payments/stripe.payment.ts` |
| Escrow (demo/live) | inside `plugins/demo-mode.ts` | `integrations/payments/escrow.adapter.ts` |
| Azure Blob storage | `adapters/azure-blob.storage.ts` | `integrations/storage/azure-blob.storage.ts` |
| Local/Remote storage | inside `plugins/demo-mode.ts` | `integrations/storage/storage.adapter.ts` |
| Resend email | `services/email.service.ts` | `integrations/email/email.service.ts` |
| Console/Provider notifications | inside `plugins/demo-mode.ts` | `integrations/notifications/notification.adapter.ts` |
| Sentry | `lib/observability/sentry.ts` | unchanged |

Note: `vitest.config.ts` coverage targets `src/services/**`; moving `email.service.ts` out of `services/` drops it from the coverage report (it has its own test `test/email/normalize-resend-from.test.ts`, unaffected). Will add `src/integrations/**` to coverage `include` to keep parity.

## 9. Feature navigation map

Paths shown in **proposed** form (prefix `frontend/src/`, `backend/src/`, `backend/prisma/`). Today: replace `frontend/` → `packages/web/`, `backend/` → `packages/api/`, and `features/<x>/` → `pages/...` / `components/...`.

| Feature | Frontend | API route | Service | Database (models in `schema.prisma`) |
|---|---|---|---|---|
| Login | `features/auth/LoginPage.tsx` → `features/auth/AuthContext.tsx` → `api/client.ts` | `routes/auth/login.ts` (`POST /api/v1/auth/login`) | `services/auth.service.ts#login` | User, LoginAttempt, RefreshToken |
| Signup / email verify | `features/auth/SignupPage.tsx`, `VerifyEmailPage.tsx` | `routes/auth/signup.ts`, `verify-email.ts` | `auth.service.ts#signup,verifyEmail` + `integrations/email/email.service.ts` | User, EmailToken |
| Token refresh | `api/client.ts`, `AuthContext.tsx#refreshSession` | `routes/auth/refresh.ts` | `auth.service.ts#refresh` | RefreshToken (family rotation) |
| 2FA / step-up | `features/profile/ProfilePage.tsx` | `routes/auth/totp.ts`, `step-up.ts`; `middleware/require-step-up.ts` | `auth.service.ts#setupTotp,issueStepUpToken` | User |
| Onboarding | `features/onboarding/*` | `routes/auth/me.ts` (`PATCH /auth/me`) | `auth.service.ts#updateMe` | User |
| Dashboard | `features/dashboard/DashboardPage.tsx` | `routes/dashboard.ts` (`GET /dashboard`) | `services/dashboard.service.ts` | Circle, Contribution, LedgerEntry, Proposal |
| Circles | `features/circles/*` | `routes/circles.ts` | `services/circle.service.ts` | Circle, CircleMembership, GovernanceConfig |
| Contributions & ledger | `features/contributions/NewContributionPage.tsx`, `features/circles/CircleDetailPage.tsx` (tab) | `routes/contributions.ts` | `services/contribution.service.ts` (+ `integrations/payments`, `integrations/storage`) | Contribution, ProofDocument, LedgerEntry (append-only) |
| Proposals & voting | `features/proposals/*` | `routes/proposals.ts` | `services/proposal.service.ts` | Proposal, Vote |
| Projects | `features/projects/ProjectDetailPage.tsx` | `routes/projects.ts` | `services/project.service.ts` | Project, ProjectUpdate |
| Portfolio | `features/portfolio/PortfolioPage.tsx` | `routes/dashboard.ts` (`/portfolio*`) | `services/dashboard.service.ts` | Contribution, LedgerEntry |
| Explore | `features/explore/*` | `routes/circles.ts` (`GET /explore/circles`) | `circle.service.ts#exploreCircles` | Circle |
| FX converter | `features/dashboard/DashboardCurrencyConverter.tsx` | `routes/exchange.ts` | `services/exchange.service.ts` | N/A (external API) |
| Admin | `features/admin/AdminPage.tsx` | `routes/admin.ts` | `services/admin.service.ts`, `analytics.service.ts`, `support.service.ts` | AuditLog, SupportFlag, + all |
| Notifications | `features/notifications/*` | `routes/notifications.ts` | `services/notification.service.ts` | Notification |
| Stripe webhook | N/A | `routes/webhooks.ts` | `contribution.service.ts` via `integrations/payments` | Contribution, IdempotencyKey |
| Deadline auto-close | N/A | N/A (cron) `plugins/deadline-cron.ts` | `proposal.service.ts` | Proposal |

---

## 10. Files requiring modularization (> 300 lines)

| File | Lines | Proposal | Do it? |
|---|---|---|---|
| `api/src/services/circle.service.ts` | 796 | Split invite-code + join-request methods (lines 471–727) into `circle-membership.service.ts`; route file imports both | **Yes** — clean method boundary, but needs care: shared private helpers |
| `api/src/services/reporting.service.ts` | 673 | Split into `dashboard.service.ts` (getPortfolio, getPortfolioSummary, getDashboard) and `admin.service.ts` (all `admin*`/`setGlobalAdmin`/`disable*`/`delete*`) | **Yes** — fixes N6 |
| `api/src/routes/reporting.ts` | 204 | Split into `routes/dashboard.ts` + `routes/admin.ts`, same prefix, same URLs | **Yes** — fixes N6 |
| `api/src/services/auth.service.ts` | 521 | Could split TOTP/step-up (lines 406–521) | **Exception** — cohesive auth class; one class is easier to demo |
| `api/src/services/exchange.service.ts` | 352 | — | Exception (single concern) |
| `api/src/services/contribution.service.ts` | 341 | — | Exception (ledger transactions must stay together) |
| `api/src/services/proposal.service.ts` | 311 | — | Exception |
| `web/src/pages/admin/AdminPage.tsx` | 726 | Extract per-section components into `features/admin/` | Optional, Phase 2b (UI-risk) |
| `web/src/pages/circles/CircleDetailPage.tsx` | 692 | Extract the 4 tabs (`overview/contributions/proposals/projects`) into `features/circles/tabs/*` | **Yes** (Phase 2b) — biggest demo win |
| `web/src/pages/ProfilePage.tsx` | 664 | Extract security (TOTP/password) section | Optional, Phase 2b |
| `web/src/pages/PortfolioPage.tsx` | 558 | — | Exception unless time permits |
| `web/src/components/landing/LandingSections.tsx` | 543 | Already a section collection | Exception |
| `web/src/components/dashboard/DashboardCurrencyConverter.tsx` | 514 | — | Exception |
| `web/src/components/ui/scroll-expansion-hero.tsx` | 455 | Third-party-style component | Exception |
| `web/src/components/landing/LandingPage.tsx` | 421 | — | Exception |
| `ExplorePage`, `NewCirclePage`, `AppLayout`, `DashboardPage` | 309–345 | — | Exception (barely over) |
| `prisma/schema.prisma` | 360 | — | Exception (must be one file) |

All splits are pure extract-and-import; no logic edits. Splits are committed separately from moves.

## 11. Dead-code candidates (nothing deleted without approval)

| File | Evidence | Confidence |
|---|---|---|
| `packages/web/src/App.tsx` | Returns `null`; not imported anywhere (`main.tsx` uses `RouterProvider`) | **High** |
| `packages/web/src/components/ui/{dialog,select,separator,sonner,tabs}.tsx` | Content is `export {}`; no importers | **High** |
| `packages/web/src/components/ui/{avatar,badge,button,card,input,label,textarea}.tsx` | 1–5 line stubs; zero importers in `src/` | **High** (keep if you want shadcn placeholders) |
| `packages/api/src/guards/circle-permission.guard.ts` | Phase-1 placeholder per `.planning/phases/01-…/01-RESEARCH.md`; zero importers | **High** |
| `packages/web/vite.config.js`, `vite.config.d.ts`, `vitest.config.js`, `vitest.config.d.ts`, `tsconfig.*.tsbuildinfo` | Tracked compiled output of `tsconfig.node.json` (`composite`); `.ts` sources are canonical | **Medium** — untrack + `.gitignore`; verify Vite still resolves `vite.config.ts` first |
| `tmp/presentations/**` | Tracked slide-deck binaries in a `tmp/` dir | Not code — your call |
| `routes/auth/dev-verify.ts` | Used (dev/E2E helper) | Keep |

---

## 12. Complete migration table

Risk: L = import-path edit only, verified by `tsc`; M = config/CI path edit; H = touches deployment settings outside the repo.

### Batch A — Workspace rename (requires your explicit OK; skip → Fallback option)
| ID | Old | New | Reason | Risk | Verification |
|---|---|---|---|---|---|
| M1 | `packages/api/` | `backend/` | N1 | **H** — Vercel API project *Root Directory* (dashboard setting, currently `packages/api`) must be changed by you | `npm i`, typecheck, build:api, Vercel preview deploy |
| M2 | `packages/web/` | `frontend/` | N1 | **M** — root `vercel.json` `outputDirectory` | build:web, Vercel preview |
| M3 | `packages/e2e/` | `e2e/` | consistency | M | `npx playwright test --list` |
| M4 | config strings | — | follow M1–M3 | M | grep for `packages/` returns only historical `.planning/` docs |

Files to update with M1–M4: root `package.json` (`workspaces` → `["frontend","backend","e2e"]`, 6 `-w packages/*` scripts), `package-lock.json` (regenerate via `npm install`, no version changes), `prisma.config.ts` (2 paths), `railway.toml` (`startCommand`), `vercel.json` (`outputDirectory`), `.gitignore` (5 lines), `.github/workflows/e2e.yml` (7 lines), `.env.example` comment, `packages/e2e/playwright.config.ts` (`.env` path), `scripts/e2e-regression.sh` (check), `backend/scripts/vercel-prisma-bundle.mjs` (log strings), `README.md`, `CLAUDE.md`, `AGENTS.md`. `.planning/**` historical docs are **not** rewritten.

### Batch B — Database
| ID | Old | New | Reason | Risk | Verification |
|---|---|---|---|---|---|
| B1 | `api/src/plugins/prisma.ts` | `api/src/db/prisma.plugin.ts` | N2 | L | typecheck; `app.ts` import updated |
| B2 | comment in `scripts/deploy-triggers.mjs` | path reference updated | N3 | L | — |

### Batch C — Middleware & integrations
| ID | Old | New | Reason | Risk | Verification |
|---|---|---|---|---|---|
| C1 | `api/src/hooks/*.ts` (5) | `api/src/middleware/*.ts` | N4 | L | typecheck |
| C2 | `api/src/http-rate-limit-presets.ts` | `api/src/middleware/rate-limit-presets.ts` | N4 | L | typecheck |
| C3 | `api/src/guards/` | delete (if §11 approved) or `middleware/` | N4/N10 | L | typecheck |
| C4 | `api/src/adapters/stripe.payment.ts` | `api/src/integrations/payments/stripe.payment.ts` | N5 | L | typecheck |
| C5 | `api/src/adapters/azure-blob.storage.ts` | `api/src/integrations/storage/azure-blob.storage.ts` | N5 | L | typecheck |
| C6 | `api/src/services/email.service.ts` | `api/src/integrations/email/email.service.ts` | N5 | L | typecheck + email test; add `src/integrations/**` to coverage include |
| C7 | adapter classes + interfaces in `plugins/demo-mode.ts` | `integrations/{payments/escrow,storage/storage,notifications/notification}.adapter.ts`; plugin keeps only selection/decoration | N5 | L–M (extraction) | typecheck; test suite; DEMO_MODE true/false both boot |

### Batch D — Backend route/service splits
| ID | Old | New | Reason | Risk | Verification |
|---|---|---|---|---|---|
| D1 | `routes/reporting.ts` | `routes/dashboard.ts` + `routes/admin.ts`; `app.ts` registers both at `/api/v1` | N6 | M | route-inventory diff (`app.printRoutes()` before/after identical); `test/reporting/reporting.test.ts` |
| D2 | `services/reporting.service.ts` | `services/dashboard.service.ts` + `services/admin.service.ts` | N6 | M | typecheck + reporting tests |
| D3 | `services/circle.service.ts` | `circle.service.ts` + `circle-membership.service.ts` | N11 | M | circles tests |

### Batch E — Frontend feature folders (all `@/` alias imports; no URL/route changes)
| ID | Old (`web/src/`) | New (`web/src/features/`) | Risk |
|---|---|---|---|
| E1 | `pages/auth/*` (6), `components/auth/VerifyEmailBanner.tsx`, `contexts/AuthContext.tsx` | `auth/` | L |
| E2 | `pages/onboarding/*` (5), `lib/onboarding-display.ts(+test)`, `lib/onboarding-gate.ts` | `onboarding/` | L |
| E3 | `pages/DashboardPage.tsx`, `components/dashboard/DashboardCurrencyConverter.tsx` | `dashboard/` | L |
| E4 | `pages/circles/*` (4), `components/circles/*` (4) | `circles/` | L |
| E5 | `pages/contributions/*`, `pages/proposals/*`, `pages/projects/*` | `contributions/`, `proposals/`, `projects/` | L |
| E6 | `pages/PortfolioPage.tsx`, `pages/ProfilePage.tsx` | `portfolio/`, `profile/` | L |
| E7 | `pages/ExplorePage.tsx`, `components/explore/*`, `data/exploreEditorialData.ts` | `explore/` | L |
| E8 | `pages/admin/AdminPage.tsx`, `components/admin/AdminAnalyticsCharts.tsx` | `admin/` | L |
| E9 | `components/notifications/NotificationPanel.tsx`, `hooks/useNotifications.ts` | `notifications/` | L |
| E10 | `pages/SplashPage.tsx`, `components/landing/*`, `hooks/useSimpleLandingHero.ts` | `landing/` | L |
| E11 | `pages/legal/*` | `legal/` | L |
| E12 | `index.css` | `styles/index.css` (update `main.tsx` import) | L |
| E13 | `App.tsx`, stub `components/ui/*`, tracked `vite/vitest.config.{js,d.ts}`, `*.tsbuildinfo` | delete / untrack (only if §11 approved) | L |
| E14 | `CircleDetailPage.tsx` tabs | `features/circles/tabs/*` (extraction, separate commit) | M |

After E1–E11, `pages/`, `contexts/`, `data/`, `components/{auth,circles,dashboard,explore,landing,admin,notifications}` are empty and removed.

### Preserving framework routing & public contracts
- Vite: `index.html` → `/src/main.tsx` unchanged; `@` alias → `src` unchanged.
- React Router: `router/index.tsx` stays put; only its import paths change. URL table byte-identical.
- Fastify: every route plugin registered with the same prefix; endpoint list verified identical via `app.printRoutes()` snapshot before/after.
- Vercel API: `api/index.ts` path relative to package root unchanged; `includeFiles: src/**,prisma/**` still covers new subfolders.
- Prisma: `prisma/` location relative to the API package unchanged → migration history untouched.

---

## 13. Baseline verification results (2026-11-22, commit `e0a00dd`)

Initial audit run (no Postgres) found `test/unit/healthz.test.ts` failing with `ECONNREFUSED`. Full baseline re-run with Postgres 16 (`docker compose up -d`, `prisma migrate status` → up to date):

| Check | Command | Result |
|---|---|---|
| Type-check API + web | `npm run typecheck` | ✅ pass |
| API build (prisma generate + tsc) | `npm run build:api` | ✅ pass |
| Web build (tsc + vite) | `npm run build:web` | ✅ pass (warning: 1.26 MB JS chunk > 500 kB — pre-existing) |
| API full suite (unit + integration) | `npx vitest run` in `packages/api` | ✅ 20 files / **140 tests pass** |
| Web unit tests | `npm -w @mukwano/web run test:unit` | ✅ 3 files / 6 tests pass |
| E2E (Playwright, chromium) | `npx playwright test` in `packages/e2e` | ✅ **4/4 pass** |
| Fastify route inventory | `app.printRoutes({ includeHooks: true })`, normalized | 89 route nodes (incl. hooks per route) captured as characterization snapshot |
| Lint | — | N/A — no linter configured |

No pre-existing failures once Postgres is available. This is the regression gate for every Phase 2 batch.

## 14. Regression risks

| Risk | Mitigation |
|---|---|
| Vercel API deploy breaks after M1 (Root Directory still `packages/api`) | You update the Vercel dashboard before merging; validate on a preview deployment. Or choose Fallback option. |
| Railway start path stale | `railway.toml` updated in same commit as M1 |
| CI e2e workflow paths stale | `.github/workflows/e2e.yml` updated in same commit |
| ESM `.js` import suffix mistakes in API moves | `tsc --noEmit` after each batch; `npm run build:api` + boot `node dist/server.js` smoke |
| A route silently dropped during reporting split | `printRoutes()` snapshot diff + reporting tests |
| demo-mode extraction changes adapter selection | Pure move of classes; selection code untouched; boot with DEMO_MODE=true and false |
| Coverage scope shrinks when email service moves | Add `src/integrations/**` to vitest coverage include |
| `package-lock.json` churn | Regenerated by `npm install` with no version changes; diff inspected for workspace-path lines only |
| Stale docs in `.planning/` | Left as historical record; not part of navigation |

## 15. Execution checklist (Phase 2/3)

- [x] Approval received (workspace rename declined → Batch A dropped; D1, D2, E1–E14 approved; D3 conditional; E13 after reference check)
- [x] Postgres started; full baseline recorded (§13)
- [x] Branch `refactor/interview-ready-structure` from `e0a00dd`; `cookbook/` and `tmp/presentations/` untouched
- [x] Characterization: Fastify `printRoutes({ includeHooks: true })` snapshot (89 nodes) diffed after every backend batch
- [x] Batch B (db)
- [x] Batch C (middleware; integrations move; demo-mode adapter extraction as a separate commit)
- [x] Batch D1, D2 (reporting split) · D3 **not done — exception, see §16**
- [x] Batch E1–E12 (frontend features, one commit per feature)
- [x] Batch E13 (dead code) — `vite.config.js` **kept, see §16**
- [x] Batch E14 (CircleDetail tabs)
- [x] Phase 3: regression vs baseline, navigation test, `INTERVIEW_GUIDE.md`, `ARCHITECTURE.md`, README

## 16. Execution record

### Exceptions and deviations from the plan
| Item | Decision | Reason |
|---|---|---|
| D3 `circle.service.ts` split | **Kept as one service** | Coverage is adequate (every membership endpoint tested except `GET /circles/my-requests`), but membership methods share the private authorization guards `ensureAdmin` / `ensureMember` / `ensureCircleAcceptingMembers` with core circle methods. Splitting requires duplicating authorization logic or rewriting 14 guard call sites — disproportionate risk in a governance-first codebase for a modest navigation gain. Methods are clearly named; `INTERVIEW_GUIDE.md` links directly to them. |
| `packages/web/vite.config.js` | **Left tracked** | Vite resolves `vite.config.js` *before* `vite.config.ts` (verified with `loadConfigFromFile`). The `.js` is stale: no `port`/`strictPort` and no `preview` block. Removing it would change dev/preview server behaviour (build output unaffected). Deferred from the refactor; **resolved separately in `57db733`** (see §17 K1). |
| `lib/onboarding-display.ts` | **Kept in `lib/`** (plan said `features/onboarding/`) | It is the shared country/sector reference data used by 6 features. |
| `hooks/useApiError`, `hooks/usePrefersReducedMotion` | Kept in shared `hooks/` | Used across many features. |
| Removing UI stubs | Tailwind stopped emitting `.bg-white`, `.bg-gray-200`, `.bg-gray-300`, `.border-gray-200`, `.shadow` (CSS 81.39 → 80.86 kB) | Those literal classes appeared only in the deleted stubs; no remaining source / `index.html` / `public` reference. |

### Verification results (final vs baseline)
| Check | Baseline | Final |
|---|---|---|
| `npm run typecheck` | ✅ | ✅ |
| `npm run build:api` | ✅ | ✅ |
| `npm run build:web` | ✅ | ✅ (JS/CSS hashes were byte-identical to baseline after all file moves; changed only with the tab extraction and stub removal) |
| API full suite | 140/140 | 140/140 |
| `npm run test:unit` | 9 API + 6 web | 9 API + 6 web |
| Playwright E2E | 4/4 | 4/4 |
| Fastify route inventory incl. hooks | 89 nodes | identical |
| CircleDetailPage rendered DOM (4 tabs, creator with pending contribution) | captured | identical; Verify click + tab switch exercised |
| `DEMO_MODE=false` boot | Azure `ensureContainer` error | same error (pre-existing storage-account config) |

### Interview navigation test
Steps = folder clicks from the package root (`packages/web` or `packages/api`). No repository-wide search was needed for any item; all paths are listed in `INTERVIEW_GUIDE.md`.

| # | Target | Destination | Steps |
|---|---|---|---|
| 1 | Frontend implementation | `packages/web/src/features/` | 2 |
| 2 | Backend implementation | `packages/api/src/app.ts`, `src/routes/` | 1–2 |
| 3 | DB schema / connection | `packages/api/prisma/schema.prisma` · `packages/api/src/db/prisma.plugin.ts` | 1 · 2 |
| 4 | Business services | `packages/api/src/services/` | 2 |
| 5 | Login page | `packages/web/src/features/auth/LoginPage.tsx` | 3 |
| 6 | Auth handler | `packages/api/src/routes/auth/login.ts` → `src/services/auth.service.ts` | 3 / 2 |
| 7 | Representative endpoint | `packages/api/src/routes/contributions.ts` (`PATCH …/verify`) | 2 |
| 8 | Representative query | `packages/api/src/services/contribution.service.ts:72` (ledger insert in `$transaction`) | 2 |
| 9 | Major feature | `packages/web/src/features/circles/` → `routes/circles.ts` → `services/circle.service.ts` | 2–3 per layer |
| 10 | External integration | `packages/api/src/integrations/payments/stripe.payment.ts` | 3 |

Acceptance A–F: **met.** Exception noted under A: the four domains are visible one level inside each package rather than at the repo root, per the approved decision to keep `packages/*`.

## 17. Known issues (pre-existing; out of scope for this refactor)

### K1 — Stale `packages/web/vite.config.js` shadows `vite.config.ts` — ✅ RESOLVED (`57db733`)

**Resolution (2026-11-22, separately approved):** commit `57db733` (`fix(web): remove stale Vite configuration shadowing TypeScript config`) deleted the obsolete `packages/web/vite.config.js`. `packages/web/vite.config.ts` is unchanged and is now the authoritative configuration. Verified:
- `loadConfigFromFile` resolves `vite.config.ts` for both `serve` and `build`.
- The dev server binds 5173, and exits with `Port 5173 is already in use` instead of falling back to 5174.
- `vite preview` serves on 5173 and proxies `/api` to `:4000`.
- All 19 production `dist/` files are byte-identical to the build from before the change.

The original analysis is kept below for the record.

- **What:** Vite resolves `vite.config.js` before `vite.config.ts`, so the committed `.js` is the config actually in effect for `vite`, `vite build`, and `vite preview`.
- **History:** `789ee03` (2026-03-31) committed `vite.config.js`/`.d.ts` as compiled output of `tsconfig.node.json` (`composite`). At that point it matched the `.ts`, apart from formatting. `aa7615d` (2026-04-01) then edited **only** `vite.config.ts` to add `server.port: 5173`, `server.strictPort: true`, and a `preview` block (port 5173, strict, `/api` proxy), with the comment "Local web dev/preview: always port 5173 (strict)". The `.js` was never regenerated.
- **`vite.config.ts` is the intended authoritative config.** Evidence: it is the only config edited since; `tsconfig.node.json` includes only the `.ts` files; `scripts/kill-dev-ports.sh` ("Vite on 5173 (strictPort)"), `CLAUDE.md`, and `AGENTS.md` all describe strict-5173 behaviour that only the `.ts` provides.
- **Dependents on the `.js`:** none. No package script, CI workflow (`.github/workflows/e2e.yml`), Vercel/Railway config, or Playwright config references `vite.config.js` or passes `--config`, and nothing runs `tsc -b` to regenerate it. Vite picks it up only implicitly through its file-resolution order.
- **Effect today:** if port 5173 is busy, `vite` silently moves to 5174 instead of failing (Playwright's `reuseExistingServer` would then talk to whatever holds 5173). `vite preview` serves on 4173 without the `/api` proxy. Production `vite build` output is identical under either file (same plugins and alias).
- **Fix (applied in `57db733`):** delete `packages/web/vite.config.js` (and the already-untracked local `.d.ts`), then confirm `loadConfigFromFile` resolves `vite.config.ts`.

### K2 — Azure Blob storage rejects access when `DEMO_MODE=false` — ✅ RESOLVED (`86f38c2`, live-verified 2026-11-23)
- **Symptom:** with `DEMO_MODE=false`, API startup fails in `AzureBlobStorageAdapter.ensureContainer()` (`packages/api/src/integrations/storage/azure-blob.storage.ts`, called from `plugins/demo-mode.ts`) with `Public access is not permitted on this storage account.` This predates the refactor (reproduced on pre-refactor code).
- **Root cause (application code):** `ensureContainer()` called `createIfNotExists({ access: 'blob' })`, which sends `x-ms-blob-public-access: blob`. That asks Azure to make the container anonymously readable. The storage account has anonymous blob access disabled (the secure setting), so Azure rejects the request with `409 PublicAccessNotPermitted`, and that error aborts plugin registration. Public access was never needed: uploads use a `cw` SAS (15 min) and downloads a read-only `r` SAS (5 min), both HTTPS-only, issued only after the service's ownership/admin checks.
- **Live account state (read-only probe, 2026-11-23):** StorageV2 / Standard_LRS. Container `mukwano-proofs` **exists and is private**. No account changes are required or were made.
- **Fix:** `86f38c2`. `ensureContainer()` now calls `createIfNotExists()` without `access`, so the container is created private. Blob names, paths, SAS scopes, env var names and API contracts are unchanged.
- **Tests:** `34f2ee5` adds `packages/api/test/unit/integrations/azure-blob.storage.test.ts`. It simulates an account with anonymous access disabled and fails on the old code with `409 PublicAccessNotPermitted`. On the new code it passes, and it pins the `cw` / `r` SAS scopes using real SAS signing.
- **Live verification (2026-11-23, approved):** used the existing credentials and a local API with the local Postgres. No blobs were uploaded, overwritten or deleted, and no Stripe calls were made.
  1. Read-only pre-check: `mukwano-proofs` exists, public access `none`, no stored access policies, 0 blobs, no CORS rules.
  2. Source check: the only container call is `createIfNotExists()` with no `access` option; nothing in `packages/api/src` requests public access.
  3. `buildApp()` with `DEMO_MODE=false` initialised successfully (`demoMode=false`, storage adapter `remote`, payment adapter `live`). The previous `PublicAccessNotPermitted` error is gone.
  4. Read-only post-check: identical to the pre-check, including the container ETag `0x8DEA2F047A85DFD` (last modified 2026-04-25), blob count, access policy and service properties (CORS, delete retention).

### K3 — Browser proof upload to Azure (non-demo) is not functional — ⚠️ OPEN (pre-existing)
Found while tracing K2; not changed here. In `packages/web/src/features/contributions/NewContributionPage.tsx` the browser `PUT`s the file straight to the SAS URL:
1. **No CORS rule on the storage account** (live probe: `cors: []`). Browsers block the cross-origin `PUT`. **Required Azure change (needs approval):** add a Blob service CORS rule allowing origin(s) `https://<web domain>` (and `http://localhost:5173` for dev), methods `PUT, GET, OPTIONS`, headers `content-type, x-ms-blob-type`, exposed headers `etag`.
2. **Missing `x-ms-blob-type: BlockBlob` header**, which Azure Put Blob requires (`400 MissingRequiredHeader`).
3. **Upload response not checked**, so a failed upload still records a `ProofDocument` pointing at a missing blob.

Items 2–3 are small frontend changes. They were not made because they cannot be validated without item 1, and checking the response would also fail demo-mode uploads (the local adapter URL `/local-uploads/…` has no handler).

### K4 — Frontend bundle > 500 kB — ✅ RESOLVED (`76408fb`, `345e587`)
- **Investigation:** a single 1,257 kB chunk. Sourcemap attribution showed recharts plus its d3/lodash/react-smooth/decimal.js dependencies at about 390 kB (32%), react-dom 175 kB, framer-motion + motion-dom 118 kB, react-router 90 kB, Sentry 70 kB. recharts is used only by Dashboard (currency converter), Portfolio and Admin; framer-motion only by the landing page. No duplicate dependency versions found. No lazy loading existed.
- **Change:** every page in `packages/web/src/router/index.tsx` loads through `lazyPage(() => import('@/features/…'), (m) => m.Page)`, which is `React.lazy` inside `<Suspense>` with the app's existing `Loading...` state. Layouts and auth/onboarding gates stay eager. A first attempt using React Router's `lazy` route property (`76408fb`) delayed URL changes until the chunk loaded; the existing D3 E2E test caught this, and `345e587` switched to `React.lazy` so navigation commits immediately, as before.
- **Measured (production build, Chromium, initial JS actually downloaded):**

| Route | Before | After | Change |
|---|---|---|---|
| `/` landing | 1,227.9 kB | 620.9 kB | −49% |
| `/login` | 1,227.9 kB | 445.5 kB | −64% |
| `/dashboard` | 1,227.9 kB | 841.7 kB | −31% |
| `/portfolio` | 1,227.9 kB | 858.3 kB | −30% |
| `/circles` | 1,227.9 kB | 457.6 kB | −63% |
| `/explore` | 1,227.9 kB | 477.3 kB | −61% |

  Total JS 1,227.9 → 1,239.2 kB (+0.9% chunk overhead); chunks 1 → 39; largest 1,257 → 420.6 kB; size warning gone without raising `chunkSizeWarningLimit`.
- **Behaviour parity:** 18 browser checks (auth redirects for anonymous/unverified/un-onboarded/non-admin users, deep links, refresh, nav clicks, back button, logout, unknown URL, admin charts) give identical outcomes before and after.
- **Left out on purpose:** lazy-loading the currency converter inside Dashboard (would remove recharts from `/dashboard` initial load but adds a loading state inside an already-rendered page); manual vendor chunking (no measured benefit beyond route splitting).

### K5 — No custom 404 page — ℹ️ OPEN (pre-existing)
Unknown URLs render React Router's default "Unexpected Application Error! 404 Not Found" screen (same before and after K4).
