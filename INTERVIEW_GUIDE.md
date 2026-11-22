# Mukwano — Interview Guide

Fast navigation for live walkthroughs. Every path below exists; `file:line` anchors open the exact spot.

## Repository overview (30-second version)

Mukwano lets diaspora communities pool money in **Circles**, vote on **Proposals**, and fund **Projects**. It is an npm-workspaces monorepo:

- **`packages/web`** — React 19 + Vite SPA. Code is grouped by feature in `src/features/<feature>/`.
- **`packages/api`** — Fastify 5 + TypeScript API. `routes/` → `services/` → Prisma, with `middleware/`, `integrations/`, and `db/` beside them.
- **`packages/api/prisma`** — PostgreSQL 16 schema and migrations.

The design rule: **governance is enforced on the server.** The UI never computes balances, counts votes, or decides permissions.

---

## Where everything lives

| Interviewer asks | Open | What to say |
|---|---|---|
| Show me the frontend | `packages/web/src/features/` | One folder per product feature; shared UI in `src/components/` |
| Show me all the pages / routing | `packages/web/src/router/index.tsx` | Single route table; nested layouts enforce login → email verified → onboarded |
| Show me the backend | `packages/api/src/app.ts` | `buildApp()` registers plugins, the error handler, and every route module with its prefix |
| Show me the API routes | `packages/api/src/routes/` | One module per resource; auth split one file per endpoint |
| Show me business logic / services | `packages/api/src/services/` | One class per domain; owns rules, queries, and transactions |
| Show me the database schema | `packages/api/prisma/schema.prisma` | 18 models; migrations in `prisma/migrations/` |
| Show me the DB connection | `packages/api/src/db/prisma.plugin.ts` | PrismaClient over the `pg` adapter, TLS auto-selection, exposed as `app.prisma` |
| Show me authentication | `packages/api/src/services/auth.service.ts` + `packages/api/src/middleware/auth-guard.ts` | Service issues/rotates tokens; guard verifies the JWT on every protected route |
| Show me the login page | `packages/web/src/features/auth/LoginPage.tsx` | Form → `useAuth().login` → `POST /api/v1/auth/login` |
| Show me middleware | `packages/api/src/middleware/` | JWT, email-verified, global-admin, step-up (TOTP), idempotency keys, rate-limit presets |
| Show me Stripe | `packages/api/src/integrations/payments/stripe.payment.ts` | `StripePaymentAdapter` (Checkout + webhook signature check) and `DemoPaymentAdapter` |
| Show me contributions & the ledger | `packages/api/src/services/contribution.service.ts:72` | `verifyContribution`: one transaction updates the contribution, inserts a ledger entry, writes an audit log |
| Show me the dashboard | `packages/web/src/features/dashboard/DashboardPage.tsx` → `packages/api/src/routes/dashboard.ts` → `services/dashboard.service.ts` | Aggregates circles, pending contributions, unvoted proposals, recent activity |
| Show me admin functionality | `packages/web/src/features/admin/AdminPage.tsx` → `packages/api/src/routes/admin.ts` → `services/admin.service.ts` | Every `/admin/*` route needs `authGuard` + `requireGlobalAdmin`, and the service checks again |
| Show me external integrations | `packages/api/src/integrations/` | payments (Stripe, escrow), storage (Azure Blob), email (Resend), notifications |
| Show me the tests | `packages/api/test/`, `packages/e2e/tests/` | 140 API integration tests on real Postgres; Playwright critical journeys |

---

## Feature walkthroughs

### 1. Login (and session refresh)

```
Login
  → Frontend   packages/web/src/features/auth/LoginPage.tsx:33          await login(email, password)
  → Auth state packages/web/src/features/auth/AuthContext.tsx:55        api.post('/auth/login') → store tokens
  → HTTP       packages/web/src/api/client.ts:44                         tryRefresh(): on 401, POST /auth/refresh once, then retry
  → API route  packages/api/src/routes/auth/login.ts:8                   POST /api/v1/auth/login, schema + login rate limit
  → Service    packages/api/src/services/auth.service.ts:77              bcrypt compare, LoginAttempt row, issue token pair
  → Refresh    packages/api/src/services/auth.service.ts:112             rotation; reused token revokes the whole family
  → Guard      packages/api/src/middleware/auth-guard.ts                 verifies the access JWT on protected routes
  → Database   prisma/schema.prisma: User, RefreshToken, LoginAttempt
```

Talking point: 15-minute access tokens and 30-day refresh tokens with **family rotation**. Presenting an already-revoked refresh token revokes every token in that family (`TOKEN_REUSE_DETECTED`).

### 2. Contribution → verification → append-only ledger

```
Contribution
  → Frontend   packages/web/src/features/contributions/NewContributionPage.tsx:21   POST /circles/:id/contributions (+ proof upload)
  → Admin UI   packages/web/src/features/circles/tabs/CircleContributionsTab.tsx:57  Verify button → verifyContribution.mutate
  → API route  packages/api/src/routes/contributions.ts:51                          PATCH /circles/:id/contributions/:cid/verify
  → Service    packages/api/src/services/contribution.service.ts:72                 $transaction: contribution → verified,
                                                                                    ledgerEntry.create, auditLog.create
  → Escrow     packages/api/src/integrations/payments/escrow.adapter.ts             creditContribution (demo logs / live placeholder)
  → Database   LedgerEntry (INSERT only) — triggers in packages/api/scripts/deploy-triggers.mjs
               raise 'ledger_entries is append-only' on UPDATE/DELETE
  → Treasury   GET /circles/:id/treasury → contribution.service.ts#getTreasuryBalance
```

Talking point: the ledger is protected in two layers. Application code only ever inserts, and the database rejects UPDATE and DELETE with a trigger. A rejected contribution keeps its row with status `rejected`; nothing is deleted.

### 3. Proposal voting

```
Vote
  → Frontend   packages/web/src/features/proposals/ProposalDetailPage.tsx:24   POST …/proposals/:pid/vote
  → API route  packages/api/src/routes/proposals.ts:48
  → Service    packages/api/src/services/proposal.service.ts:116               castVote in a transaction
  → Close      packages/api/src/services/proposal.service.ts:189               tally yes/no/abstain against quorum & approval %
  → Deadlines  packages/api/src/plugins/deadline-cron.ts                        auto-closes expired proposals
  → Database   Vote @@unique([proposalId, userId]) — one vote per member
```

### 4. Dashboard

```
Dashboard
  → Frontend   packages/web/src/features/dashboard/DashboardPage.tsx:69        api.get('/dashboard')
  → API route  packages/api/src/routes/dashboard.ts:22                          GET /api/v1/dashboard (authGuard)
  → Service    packages/api/src/services/dashboard.service.ts:324              memberships, pending contributions,
                                                                                unvoted proposals, recent audit activity
  → Database   CircleMembership, Contribution, Proposal, Vote, AuditLog
```

### 5. Admin console

```
Admin
  → Nav gate   packages/web/src/components/layout/AppLayout.tsx:95             link shown only to global admins
  → Frontend   packages/web/src/features/admin/AdminPage.tsx
  → API routes packages/api/src/routes/admin.ts                                 every route: [authGuard, requireGlobalAdmin]
  → Middleware packages/api/src/middleware/require-global-admin.ts
  → Service    packages/api/src/services/admin.service.ts:277                  ensureGlobalAdmin re-checked in the service
               admin.service.ts:67 setGlobalAdmin — row lock, refuses to remove the last global admin
               analytics.service.ts, support.service.ts
  → Database   AuditLog for every admin mutation
```

Talking point: hiding the admin link in the UI is only a convenience. Authorization is checked twice on the server, once in middleware and again in the service.

### 6. Stripe payment (API flow)

```
Stripe
  → API route  packages/api/src/routes/contributions.ts:119                     POST …/contributions/:cid/pay
  → Service    packages/api/src/services/contribution.service.ts:208           startStripeCheckout → paymentAdapter
  → Adapter    packages/api/src/integrations/payments/stripe.payment.ts:38     createCheckoutSession
  → Webhook    packages/api/src/routes/webhooks.ts:19                           raw body + signature (stripe.payment.ts:77)
  → Service    packages/api/src/services/contribution.service.ts:233           handleStripePaymentConfirmed → verify + ledger
  → Selection  packages/api/src/plugins/demo-mode.ts                            DEMO_MODE=true → DemoPaymentAdapter
```

No frontend page calls `/pay` yet; the flow is complete on the server.

### 7. Circles & membership

```
Circles
  → Frontend   packages/web/src/features/circles/ (CirclesListPage, NewCirclePage, CircleDetailPage + tabs/, JoinByCodePage)
  → API route  packages/api/src/routes/circles.ts:14                           POST /circles (+ join, invite codes, roles)
  → Service    packages/api/src/services/circle.service.ts:75                  createCircle; ensureAdmin/ensureMember guards
  → Database   Circle, CircleMembership (@@unique circleId+userId), GovernanceConfig
```

---

## Architecture talking points

- **Why this layout:** the top of each package tells you the layer, and the next level tells you the feature. Frontend features mirror backend route and service names (`dashboard` ↔ `routes/dashboard.ts` ↔ `dashboard.service.ts`), so you can trace any screen to its query in three hops.
- **Frontend ↔ backend:** a single HTTP client (`web/src/api/client.ts`) talks JSON to `/api/v1`. In dev, Vite proxies `/api` to `:4000`; in production, `VITE_API_BASE_URL` points at the deployed API. react-query caches responses by key and invalidates them after mutations.
- **Storing and reading data:** services use the injected Prisma client (`app.prisma`). Multi-row changes run in `$transaction`, and invariants live in the schema too (unique vote, unique membership, append-only ledger triggers).
- **Separation of services:** route handlers validate input and delegate. Services hold business rules and are HTTP-agnostic. Integrations sit behind adapter interfaces, so `DEMO_MODE` swaps Stripe, storage and escrow implementations without touching governance code.
- **Maintainability:** typed errors map to a single response shape. Middleware is reusable across routes. The 140 integration tests run against real Postgres, and Playwright covers the signup → onboarding → circle journey.

See `ARCHITECTURE.md` for the full API inventory, data model, and conventions.
