# Mukwano Architecture

Mukwano is an npm-workspaces monorepo with a React single-page app and a Fastify JSON API backed by PostgreSQL. All governance rules — balances, votes, permissions — are enforced in the API; the browser only renders and submits.

```
Browser ── React SPA (packages/web, Vite :5173)
   │  fetch /api/v1/*  (Vite proxy in dev, VITE_API_BASE_URL in prod)
   ▼
Fastify API (packages/api, :4000)
   routes/  →  middleware/ (auth, roles, step-up, idempotency, rate limits)
   routes/  →  services/   (business rules, Prisma queries, transactions)
   services →  integrations/ (Stripe, Azure Blob, Resend, demo adapters)
   services →  db/ (Prisma client)  →  PostgreSQL 16  (schema: packages/api/prisma/)
```

---

## 1. Directory structure

```
packages/
├── web/                                   FRONTEND
│   ├── index.html                         Vite HTML entry → /src/main.tsx
│   ├── vite.config.ts                     dev/preview server on 5173 (strict) + /api proxy
│   └── src/
│       ├── main.tsx                       React root: QueryClient, AuthProvider, RouterProvider
│       ├── router/index.tsx               every URL → page (code-split per route), plus auth/verified/onboarding gates
│       ├── features/                      one folder per product feature
│       │   ├── auth/                      LoginPage, SignupPage, Forgot/ResetPasswordPage, VerifyEmail*, VerifyEmailBanner, AuthContext
│       │   ├── onboarding/                Onboarding{Sector,Country,UsaState,ExploreSolo,Complete}Page, onboarding-gate
│       │   ├── dashboard/                 DashboardPage, DashboardCurrencyConverter
│       │   ├── circles/                   CirclesListPage, CircleDetailPage, NewCirclePage, JoinByCodePage, showcase cards
│       │   │   └── tabs/                  CircleOverviewTab, CircleContributionsTab, CircleProposalsTab, CircleProjectsTab
│       │   ├── contributions/             NewContributionPage
│       │   ├── proposals/                 NewProposalPage, ProposalDetailPage
│       │   ├── projects/                  ProjectDetailPage
│       │   ├── portfolio/                 PortfolioPage
│       │   ├── explore/                   ExplorePage + editorial sections and data
│       │   ├── profile/                   ProfilePage (profile, password, TOTP)
│       │   ├── admin/                     AdminPage, AdminAnalyticsCharts
│       │   ├── notifications/             NotificationPanel, useNotifications
│       │   ├── landing/                   SplashPage, LandingPage, LandingSections, LegalModals
│       │   └── legal/                     TermsPage, PrivacyPage
│       ├── components/                    shared only: layout/AppLayout, theme/*, ui/{progress,scroll-expansion-hero}
│       ├── api/client.ts                  the only HTTP client: bearer token, 401 → refresh → retry
│       ├── hooks/                         shared hooks (useApiError, usePrefersReducedMotion)
│       ├── lib/                           shared utils (onboarding-display country/sector data, time-greeting, cn)
│       ├── styles/index.css               Tailwind 4 + design tokens
│       ├── observability/sentry.ts
│       └── test/                          MSW handlers + Vitest setup
│
├── api/                                   BACKEND
│   ├── api/index.ts                       Vercel serverless entry (wraps buildApp)
│   ├── prisma/                            DATABASE
│   │   ├── schema.prisma                  18 models
│   │   └── migrations/                    17 SQL migrations
│   └── src/
│       ├── server.ts                      local / Railway entry (listen :4000)
│       ├── app.ts                         buildApp(): plugin order, error mapping, route registration
│       ├── routes/                        HTTP endpoints (JSON-schema validation + delegate to a service)
│       │   ├── auth/                      one file per auth endpoint (login.ts, signup.ts, refresh.ts, …)
│       │   ├── circles.ts  contributions.ts  proposals.ts  projects.ts
│       │   ├── dashboard.ts               /dashboard, /portfolio, /portfolio/summary
│       │   ├── admin.ts                   /admin/*
│       │   └── exchange.ts  notifications.ts  support-flags.ts  config.ts  webhooks.ts
│       ├── middleware/                    auth-guard, require-email-verified, require-global-admin,
│       │                                  require-step-up, idempotency, rate-limit-presets
│       ├── services/                      business logic, one class per domain (*.service.ts)
│       ├── integrations/
│       │   ├── payments/                  stripe.payment.ts (Stripe + demo), escrow.adapter.ts
│       │   ├── storage/                   azure-blob.storage.ts, storage.adapter.ts (local)
│       │   ├── email/                     email.service.ts (Resend)
│       │   └── notifications/             notification.adapter.ts
│       ├── db/prisma.plugin.ts            PrismaClient + pg adapter, SSL selection, decorates app.prisma
│       ├── plugins/                       env, jwt, cors, helmet, rate-limit, sanitize-input,
│       │                                  demo-mode (selects adapters), email, notifications, deadline-cron
│       ├── errors/http-errors.ts          typed HttpError subclasses
│       ├── lib/                           membership, platform-role, observability/sentry
│       ├── constants/                     onboarding countries/sectors, currency-by-country
│       └── types/fastify.d.ts             app.prisma / adapters / request.user typing
│
└── e2e/                                   Playwright (boots built API + Vite dev server)
```

## 2. Responsibilities

| Layer | Owns | Must not |
|---|---|---|
| `web/src/features/*` | Rendering, form state, calling the API via `api/client.ts`, react-query caching | Compute balances, count votes, or decide permissions |
| `api/src/routes/*` | URL, method, JSON-schema body validation, `preHandler` guards, rate-limit config, calling one service method | Contain business rules or Prisma queries |
| `api/src/middleware/*` | Cross-cutting request checks (JWT, email verified, global admin, step-up, idempotency keys) | Domain logic |
| `api/src/services/*` | Business rules, circle-role authorization, Prisma queries and `$transaction` boundaries | Know about HTTP |
| `api/src/integrations/*` | Talking to Stripe, Azure Blob, Resend; demo/live adapter variants | Business rules |
| `api/src/db/` + `prisma/` | Connection, schema, migrations | — |

There is intentionally no separate controller or repository layer: route handlers are already thin controllers, and services own their queries through the injected `app.prisma` client.

## 3. Major features

| Feature | Frontend | API | Service | Models |
|---|---|---|---|---|
| Auth & sessions | `features/auth/*`, `api/client.ts` | `routes/auth/*` | `auth.service.ts` | User, RefreshToken, EmailToken, LoginAttempt |
| Onboarding | `features/onboarding/*` | `PATCH /auth/me` | `auth.service.ts#updateMe` | User |
| Circles & membership | `features/circles/*` | `routes/circles.ts` | `circle.service.ts` | Circle, CircleMembership, GovernanceConfig |
| Contributions & ledger | `features/contributions/*`, `circles/tabs/CircleContributionsTab.tsx` | `routes/contributions.ts` | `contribution.service.ts` | Contribution, ProofDocument, LedgerEntry |
| Proposals & voting | `features/proposals/*` | `routes/proposals.ts` | `proposal.service.ts` | Proposal, Vote |
| Projects | `features/projects/*` | `routes/projects.ts` | `project.service.ts` | Project, ProjectUpdate |
| Dashboard & portfolio | `features/dashboard/*`, `features/portfolio/*` | `routes/dashboard.ts` | `dashboard.service.ts` | reads across all |
| Admin | `features/admin/*` | `routes/admin.ts` | `admin.service.ts`, `analytics.service.ts`, `support.service.ts` | AuditLog, SupportFlag, + all |
| FX converter | `features/dashboard/DashboardCurrencyConverter.tsx` | `routes/exchange.ts` | `exchange.service.ts` | — (external API) |
| Notifications | `features/notifications/*` | `routes/notifications.ts` | `notification.service.ts` | Notification |
| Stripe payments | N/A — no UI caller yet (API-only) | `POST …/contributions/:cid/pay`, `POST /webhooks/stripe` | `contribution.service.ts#startStripeCheckout,handleStripePaymentConfirmed` → `integrations/payments` | Contribution |
| Proposal deadlines | — | cron (`plugins/deadline-cron.ts`) | `proposal.service.ts` | Proposal |

## 4. API inventory (all under `/api/v1` unless noted)

| Module | Endpoints |
|---|---|
| `routes/auth/*` | `POST /auth/{signup,login,refresh,logout,verify-email,resend-verification,forgot-password,reset-password,step-up,totp/setup,totp/confirm,dev-verify}` · `DELETE /auth/totp` · `GET/PATCH/DELETE /auth/me` · `GET /auth/me/circles` · `GET /auth/me/residence-peer-count` · `POST /auth/me/change-password` |
| `routes/circles.ts` | `POST/GET /circles` · `GET /explore/circles` · `GET/POST /circles/join/:code` · `GET /circles/my-requests` · `GET/PATCH /circles/:id` · `PATCH /circles/:id/governance` · `GET /circles/:id/permissions` · `POST /circles/:id/{close,join,join-request,leave,invite-code/regenerate}` · `GET /circles/:id/{members,join-requests}` · `PATCH /circles/:id/join-requests/:userId/approve` · `DELETE /circles/:id/join-requests/:userId/reject` · `PATCH /circles/:id/members/:userId/role` |
| `routes/contributions.ts` | `POST/GET /circles/:id/contributions` · `GET /circles/:id/contributions/:cid` · `PATCH …/:cid/{verify,reject}` · `POST …/:cid/{proof,proof/confirm,pay}` · `GET …/:cid/proof/:proofId/view` · `GET /circles/:id/{ledger,treasury}` |
| `routes/proposals.ts` | `POST/GET /circles/:id/proposals` · `GET/DELETE /circles/:id/proposals/:pid` · `POST …/:pid/{vote,close}` |
| `routes/projects.ts` | `POST/GET /circles/:id/projects` · `GET/PATCH …/:projId` · `POST/GET …/:projId/updates` |
| `routes/dashboard.ts` | `GET /dashboard` · `GET /portfolio` · `GET /portfolio/summary` |
| `routes/admin.ts` | `GET /admin/{contributions/pending,members,ledger,activity,circles,proposals,metrics,system-health,support/flags}` · `GET /admin/analytics/{user-growth,contributions-timeseries,proposals-summary,treasury-trends}` · `PATCH /admin/contributions/:id/{verify,reject}` · `PATCH /admin/members/:id/role` · `PATCH /admin/{circles,proposals}/:id/disable` · `DELETE /admin/{circles,proposals}/:id` · `PATCH /admin/support/flags/:id` |
| `routes/exchange.ts` | `GET /exchange/pair` · `GET /exchange/dashboard` |
| `routes/notifications.ts` | `GET /notifications` · `PATCH /notifications/read-all` |
| `routes/support-flags.ts` | `POST /support/flags` |
| `routes/config.ts` | `GET /config` |
| `routes/webhooks.ts` | `POST /webhooks/stripe` (raw-body parser scoped to this plugin) |
| `app.ts` (no prefix) | `GET /` · `GET /healthz` · `GET /favicon.ico` |

Errors are always `{ error: { code, message, field, status } }` (`app.ts` `setErrorHandler`), including mapped Prisma errors (P2002 → 409, P2025 → 404, …).

## 5. Database

- **Schema:** `packages/api/prisma/schema.prisma` — User, RefreshToken, EmailToken, IdempotencyKey, LoginAttempt, Circle, GovernanceConfig, CircleMembership, Contribution, ProofDocument, LedgerEntry, Proposal, Vote, Project, ProjectUpdate, Notification, AuditLog, SupportFlag.
- **Migrations:** `packages/api/prisma/migrations/` (17, applied with `prisma migrate deploy`).
- **Connection:** `packages/api/src/db/prisma.plugin.ts` builds a `PrismaClient` over `@prisma/adapter-pg`, picks TLS from the URL/`DATABASE_SSL`, and decorates `app.prisma`.
- **Append-only ledger:** services only ever `ledgerEntry.create` (e.g. `contribution.service.ts` `verifyContribution`), and the `20261206120000_ledger_append_only_trigger` migration installs `trg_prevent_ledger_entries_update` / `_delete`, which `RAISE EXCEPTION 'ledger_entries is append-only'`. With `NODE_ENV=test` and a database whose name ends in `_test`, the Prisma plugin disables those triggers so tests can clean up (`shouldDisableLedgerImmutability`). Tests always run against a separate `…_test` database (`scripts/test-db.mjs`), so the dev database keeps its triggers.
- **Per-circle treasury lock:** `lib/circle-lock.ts` `lockCircleTreasury` runs `SELECT … FOR UPDATE` on the circle row at the start of every ledger-writing transaction (`verifyContribution`, project funding in `transitionStatus`), so balance checks and inserts on one circle never interleave. Covered by `test/projects/funding-race.test.ts`.
- **One vote per member:** `@@unique([proposalId, userId])` on `Vote`.
- **Transactions:** every multi-row mutation (verify contribution + ledger + audit log, cast vote, close proposal, admin role toggle) runs inside `app.prisma.$transaction`.

## 6. Integrations

| Integration | File | Selected by |
|---|---|---|
| Stripe Checkout + webhook verification | `integrations/payments/stripe.payment.ts` (`StripePaymentAdapter`, `DemoPaymentAdapter`) | `plugins/demo-mode.ts` (`DEMO_MODE`) |
| Escrow rails (placeholder) | `integrations/payments/escrow.adapter.ts` | same |
| Proof-document storage (private container; access only via short-lived SAS URLs) | `integrations/storage/azure-blob.storage.ts`, `storage.adapter.ts` (local) | same |
| Notifications transport | `integrations/notifications/notification.adapter.ts` | same |
| Transactional email (Resend) | `integrations/email/email.service.ts` | `plugins/email.ts` |
| FX rates (fawazahmed0 currency API) | `services/exchange.service.ts` | always |
| Error tracking (Sentry) | `api/src/lib/observability/sentry.ts`, `web/src/observability/sentry.ts` | DSN env vars |

With `DEMO_MODE=true`, demo adapters are used; all governance logic is identical.

## 7. Data flow (request lifecycle)

1. A page in `web/src/features/<x>/` calls `api.get/post/patch/delete` from `web/src/api/client.ts`, which attaches `Authorization: Bearer <access token>`; on 401 it calls `/auth/refresh` once and retries.
2. Fastify runs global plugins (CORS, Helmet, rate limit, input sanitization), then the route's `preHandler` middleware (`authGuard`, `requireEmailVerified`, `requireGlobalAdmin`, `requireStepUp`).
3. JSON-schema validation rejects bad bodies with `422 VALIDATION_ERROR`.
4. The route calls one service method; the service checks circle-level roles, runs Prisma queries/transactions, and writes audit logs.
5. The JSON response returns to react-query, which caches by query key and invalidates after mutations.

## 8. Framework conventions

- **Vite:** `index.html` → `src/main.tsx`; `@/` aliases `src/` (`vite.config.ts`, `tsconfig.app.json`). `vite.config.ts` is the only and authoritative Vite config: dev and preview both run on port 5173 with `strictPort` (they fail rather than switch ports) and proxy `/api` to `:4000`. A stale compiled `vite.config.js` that used to shadow it was removed in `57db733`.
- **React Router 7:** a single `createBrowserRouter` table in `src/router/index.tsx`; nested layout routes implement the gates (`ProtectedLayout` → `VerifiedLayout` → `OnboardingOnlyLayout` / `OnboardingRequiredLayout`). Pages are code-split: `lazyPage(() => import('@/features/…'), (m) => m.Page)` wraps `React.lazy` in `<Suspense>`, so each page (and recharts/framer-motion) downloads on first visit while layouts and gates stay eager. `src/router/router.test.ts` pins the URL → page table.
- **Fastify:** every module is a plugin registered in `app.ts` with a prefix; shared concerns use `fastify-plugin` so decorators (`app.prisma`, `app.paymentAdapter`, …) are visible app-wide. Imports use `.js` suffixes (ESM).
- **Deployment:** API on Vercel (`packages/api/api/index.ts`, Root Directory `packages/api`) or Railway (`node packages/api/dist/server.js`); web on Vercel (root `vercel.json`, output `packages/web/dist`).

## 9. Testing strategy

| Suite | Location | Needs | Command |
|---|---|---|---|
| API integration (Fastify `inject` against real Postgres) | `packages/api/test/{auth,circles,contributions,proposals,projects,reporting,governance,exchange,…}` | Postgres | `npx vitest run` in `packages/api` |
| API unit | `packages/api/test/unit` | — (healthz needs Postgres) | `npm run test:unit` |
| Web unit (Vitest + Testing Library + MSW) | `packages/web/src/**/*.test.ts`, `src/test/` | — | `npm -w @mukwano/web run test:unit` |
| E2E (Playwright, Chromium) | `packages/e2e/tests` | Postgres, built API | `npm run build:api && npm run test:e2e` |
| CI | `.github/workflows/ci.yml` (`npm run test:ci` = API unit + integration + web unit, then Playwright) | GitHub Actions Postgres service | on push/PR |

## 10. Known issues

- ✅ **Resolved: stale `packages/web/vite.config.js`.** Removed in `57db733`; `vite.config.ts` is now authoritative (strict port 5173, `/api` proxy in dev and preview).
- ✅ **Resolved: frontend bundle > 500 kB.** Route-level code splitting cut initial JS by 30–64% per route (landing 1,228 → 621 kB).
- ✅ **Resolved: Azure storage with `DEMO_MODE=false`.** Startup failed because `ensureContainer()` requested public container access, which the account (correctly) forbids. It now creates the container private (`86f38c2`, tests in `34f2ee5`), live-verified against the existing account with no storage settings changed.
- ⚠️ **Open: browser proof upload to Azure (non-demo).** Needs a Blob CORS rule on the storage account plus an `x-ms-blob-type` header and response check in `NewContributionPage.tsx`.
- ℹ️ **Open: no custom 404 page** (unknown URLs fall through to React Router's default error screen).
