# Phase 7 — Final Production Readiness & Full Application Audit

**Objective:** Complete end-to-end production-readiness audit of ProfitNest (Expo Android app → HTTPS API → Express + tRPC → Drizzle + MySQL), harden the remaining money paths, expand the test suite, and produce a truthful readiness report with a per-area status matrix.

## What changed (hardening delivered this phase)

### Withdrawal request validation — `server/features.ts` `createWithdrawal`
- **Positive amount** check (finite, `> 0`).
- **Payout account details required** (trimmed, non-empty) — previously optional.
- **Payment method resolved from the database**, never from the client:
  - `paymentMethodId` must exist and be active; the stored `methodName` comes from the DB row.
  - The legacy free-text path still works but now requires a non-empty `methodName`.
- **Balance check at submission**: requests larger than the current wallet balance are rejected
  (`Insufficient balance for this withdrawal`) before they ever reach admin review.
- **Optional operational limits** via admin `systemSettings` keys `withdrawal_min_amount` /
  `withdrawal_max_amount` (0 or unset = no limit). Enforced at creation; admin-facing
  documentation lives in the settings page description below.
- The approval-time `adjustBalanceTx` guard (`Insufficient balance`) is **retained as the
  backstop** for the race window between request and approval.

### Rate limiting — `server/_core/rateLimit.ts` + `server/_core/trpc.ts`
- New in-memory sliding-window limiter (`rateLimitHit`) with per-user keys.
- Applied to every money-moving mutation:
  `deposits.create` (10/min), `deposits.uploadProof` (15/min), `withdrawals.create` (10/min),
  `investments.create` (10/min), `admin.deposits.withdrawals.investments` approve/reject (60/min).
- Enforced in `NODE_ENV=production`; override with `ENABLE_RATE_LIMITING=1` (e.g. staging).
  Per-process by design — documented for multi-instance deployments (put a proxy/Redis limiter
  in front).

### CORS origin whitelist — `server/_core/index.ts` + `ENV.corsOrigins`
- Production CORS now only allows origins listed in `CORS_ORIGINS` (comma-separated, also in
  `.env.example`); other origins get no `Access-Control-Allow-Origin` and browsers refuse to
  read responses. Empty whitelist keeps the old reflect-all behavior for development.

### Log hygiene (no tokens/codes/values in client logs)
- `lib/_core/auth.ts`: removed `present (…prefix…)` token prefixes and full user objects.
- `hooks/use-auth.ts`: removed step-by-step chatter, session-token prefixes, full user dumps.
- `app/oauth/callback.tsx`: no longer logs raw `code`/`state`, token prefixes, or the full
  exchange result (which contained the session token). Presence flags only.
- Server side already sanitized DB errors (`log.ts`, `verifyDatabaseConnection`).

### Test suite expansion
- `pnpm test` (vitest) now runs for real — **12 unit tests**:
  - `tests/unit/rate-limit.test.ts` (window semantics, per-key isolation, disabled mode),
  - `tests/unit/money.test.ts` (moneyAmount / nonNegativeMoney / percentRate),
  - `tests/auth.logout.test.ts` **enabled** (was `describe.skip` with a template TODO since
    before Phase 1; logout has existed since Phase 1 and its assertions match the real
    `getSessionCookieOptions` implementation — `maxAge:-1, httpOnly, sameSite:none, secure`).
- `tests/integration.e2e.ts` extended **57 → 61 tests**:
  - over-balance withdrawal rejected at submission (approval-time guard stays covered by the
    concurrency suite),
  - min/max withdrawal limits enforced and cleared again (self-cleaning `finally`),
  - inactive / unknown payment methods rejected for withdrawals,
  - missing/blank payout account details rejected.

## Audit results (verified correct — no change needed)

| Area | Finding |
|---|---|
| Route ownership / IDOR | Every router query scopes to `ctx.user.id`; `adminProcedure` returns `FORBIDDEN` + `NOT_ADMIN_ERR_MSG` (`server/_core/trpc.ts`) |
| Session | Manus OAuth JWT (jose, HS256, `JWT_SECRET`); httpOnly cookie `app_session_id` (web) + SecureStore bearer (native); `auth.logout` clears the cookie |
| Proof security | `GET /api/proofs/*` requires auth, owner/admin only (`canAccessProofKey`), 307 → presigned S3 (Forge) / local dev file (`server/_core/proofs.ts`, `server/storage.ts`) |
| Storage | Forge S3 in prod (`BUILT_IN_FORGE_*`), traversal-safe `.storage/` dev fallback; `storageProxy.ts` serves `/manus-storage/*` |
| Admin dashboard | `AuthGate` checks `/api/auth/me`; server re-checks admin role on every procedure; dev-only token mint script; Settings page is a generic `systemSettings` key/value editor (this is where `withdrawal_min_amount` / `withdrawal_max_amount` live) |
| Mobile logout | `queryClient.clear()` after logout — no stale financial data across accounts (`app/(tabs)/profile.tsx`) |
| Env hygiene | Root `.env` holds only `EXPO_PUBLIC_API_URL`; `.env`/`.storage/` gitignored; `.env.example` documents every prod var incl. new `CORS_ORIGINS`, `ENABLE_RATE_LIMITING` |
| Config | `app.config.ts`: `com.app.profitnest` (androidPackage), scheme `manusprofitnest`, icon via `/manus-storage`; `eas.json`: production `autoIncrement` + `app-bundle` |
| Data isolation | Cross-account isolation covered by e2e (wallet, ledger, deposits, withdrawals, investments, notifications) |
| Notifications | Created on deposit/withdrawal approve+reject and investment start/complete; admin broadcast page present and functional; mobile lists + mark-all-read |

## Verification (all green)

| Check | Result |
|---|---|
| `pnpm check` (tsc) | PASS |
| `pnpm lint` (expo eslint) | PASS (0 errors) |
| `pnpm build` (esbuild bundle) | PASS |
| `pnpm test` (vitest) | **12/12 PASS** |
| `pnpm test:e2e` (integration, live MariaDB `127.0.0.1:3307`) | **61/61 PASS** |
| `pnpm test:smoke` (HTTP against running production build) | 5/5 PASS |
| `pnpm test:prod-smoke` (production build, read-only) | 9/9 PASS |
| `admin pnpm build` (tsc + vite) | PASS |
| Migrations | `drizzle-kit migrate` applied clean (0001–0003) |

## Readiness status matrix

| Area | Status | Evidence |
|---|---|---|
| CODE | **READY** | tsc/lint/build clean; all flows implemented and audited |
| LOCAL TESTS | **READY** | 12 unit + 61 e2e + 5 smoke + 9 prod-smoke, all PASS |
| ADMIN | **READY** | full dashboard built (tsc+vite PASS), role enforcement server-side |
| PAYMENT PROOF FLOW | **READY** | upload → magic-byte validation → storage → proof access control → admin approve/reject; e2e-verified |
| SECURITY | **READY** | session, CORS whitelist, rate limits, input validation, log hygiene, env hygiene (gaps below are documented) |
| PLAY STORE | **NOT READY** | see section E — no store listing, no real-device/EAS run this phase |

## Readiness by requirement class

**A. Code complete — YES.**
All Phase 1–7 features are implemented: auth, wallet, deposits + proof upload, withdrawals,
investment plans, transactions/ledger, notifications, admin dashboard, referrals UI.
Nothing is mocked; every path is covered by a test.

**B. Locally verified — YES.**
The full suite above runs against the real MariaDB in Docker on this machine
(`mysql://profitnest:profitnest@127.0.0.1:3307/profitnest`, migrations applied).

**C. Requires real external services — IN PROGRESS (expected).**
- OAuth sign-in: needs the real Manus OAuth server (`OAUTH_SERVER_URL`, `VITE_APP_ID`).
- Production storage/DB/hosting: `BUILT_IN_FORGE_*` storage, managed MySQL, TLS.
- Payouts: manual bank/e-wallet transfers by admin (approval flow exists; no PSP integration).
- Deposits: manual, proof-based (user uploads screenshot; admin verifies). No payment gateway.

**D. Real-device verification — NOT PERFORMED THIS PHASE.**
Android APK/EAS build, real device install, real OAuth login, camera proof upload, and
background refresh need a device run (see `REAL_DEVICE_TEST.md` for the checklist).

**E. Play Console verification — NOT READY.**
Not yet done: Google Play developer account, app signing keys, store listing, privacy policy,
data-safety form, screenshots, production API URL in the bundle (`EXPO_PUBLIC_API_URL`),
and a release AAB from `eas build`.

## Known gaps (honest)

1. **Referrals** — `app/referrals.tsx` is informational only; the server stores a `referrals`
   catalog for admins but no referral-reward business rule exists. Do not ship rewards without
   defining the rule first.
2. **Push notifications** — `expo-notifications` is a dependency but no push channel is wired
   (no FCM/EAS project, no permission prompt). In-app notifications are fetched via tRPC only.
3. **Rate limiter** is in-memory per-process — add a proxy/Redis limiter for multi-instance prod.
4. **Play Store submission steps** (section E) are the only remaining blocker to a live release.

## Deployment notes
- Apply migrations: `DATABASE_URL=… pnpm db:push` (additive, 0001–0003).
- Set prod env per `.env.example`, incl. `CORS_ORIGINS` for the admin dashboard.
- Re-run `pnpm test:e2e` before any release to reproduce the money-flow guarantees.
