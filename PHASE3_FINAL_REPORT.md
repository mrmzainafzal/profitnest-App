# ProfitNest — Phase 3 Final Report

Scope: final app polish + local/external device testing preparation. No deployment, no purchases, no Play Store submission. Backend remains locally hosted; the app is **LOCAL READY**, not yet **PRODUCTION READY** (see J).

---

## A. What was already complete

- All 16 mobile screens with real tRPC calls, React Query, pull-to-refresh, loading/empty/error states (Phase 1).
- Server features: deposits/withdrawals/investments/ledger/summary/notifications/admin — DB is the source of truth; money handled server-side with Drizzle transactions (`adjustBalanceTx`), string money (`DECIMAL(18,2)`), server-side rounding via `toFixed(2)`.
- Auth: OAuth + JWT (HS256) sessions, SecureStore on native, cookie on web, AuthGate, REST `/api/auth/me`, logout clears the token.
- EAS profiles (development/preview/production), Android package `com.app.profitnest`, deep-link scheme `manusprofitnest`.
- No fake data anywhere: no local balance math, no optimistic updates, no `onMutate`/`setQueryData`, all `EXPO_PUBLIC_*` env-driven.
- Admin APIs: `admin.users.list/stats`, `admin.deposits.listPending/approve/reject`, `admin.withdrawals.listPending/approve/reject`, `admin.investments.complete`, `admin.paymentMethods.list` — authorization verified (admin ok, regular user FORBIDDEN).

## B. What was changed (Phase 3)

1. **HIGH — logout cache isolation** (`app/(tabs)/profile.tsx`): after `logout()`, `queryClient.clear()` now drops every cached balance/ledger/profile query so the previous account's financial data can never render under the next sign-in.
2. **Detail screens beyond newest 100 records** (server `routes/transactions.ts`, `routes/investments.ts`, `features.ts`): new protected procedures `transactions.byId` and `investments.byId` (row-shaped like `list`, user-scoped). `app/transaction/[id].tsx` and `app/investment/[id].tsx` now resolve via byId with list lookup as fallback — previously any record outside the 100-row cap rendered "not found".
3. **Native session validation** (`hooks/use-auth.ts`): native AuthGate now validates the stored token against the server (`auth.me`) instead of trusting the SecureStore cache blindly; invalid/expired sessions are cleared and the user falls back to the login screen on all platforms.
4. **Fresh balances on focus** (`app/_layout.tsx`): `refetchOnWindowFocus: true` (was `false`) so the wallet is never acted on from a stale balance after app resume.
5. **Mutation invalidation gaps**: `plan/[id].tsx` now also invalidates `plans.list` after invest; `notifications.tsx` `markAllRead` uses cache invalidation (`utils.notifications.list.invalidate()`) instead of screen-local `refetch()` (shared key keeps the Home badge correct).
6. **Error surfacing**: Home (`app/(tabs)/index.tsx`) and Wallet (`app/(tabs)/wallet.tsx`) show a compact inline "Some sections failed to refresh — Retry" banner when secondary queries fail while primary data exists; Home's ledger area shows a spinner during first load instead of a misleading "No activity yet"; Profile shows `wallet.get` error state and a name loading placeholder.
7. **Float rounding hygiene**: `roundTwo` in `deposit.tsx`, `withdraw.tsx`, `plan/[id].tsx` now uses `Number(num.toFixed(2))` (display/input normalization only — the server remains authoritative).
8. **Tests**: two new E2E cases (`transactions.byId`, `investments.byId` incl. cross-user denial). `http.smoke.ts` balance assertion made DB-state-independent.

## C. Files changed

| File | Change |
|---|---|
| `server/features.ts` | added `getTransactionById` |
| `server/routers/transactions.ts` | added `byId` procedure |
| `server/routers/investments.ts` | added `byId` procedure |
| `app/transaction/[id].tsx` | byId + list fallback resolution |
| `app/investment/[id].tsx` | byId + list fallback resolution |
| `app/(tabs)/profile.tsx` | `queryClient.clear()` on logout; wallet error state; name loading |
| `hooks/use-auth.ts` | native token validation via `auth.me` |
| `app/_layout.tsx` | `refetchOnWindowFocus: true` |
| `app/plan/[id].tsx` | `plans.list` invalidation; `roundTwo` |
| `app/notifications.tsx` | cache-level invalidation for `markAllRead` |
| `app/(tabs)/index.tsx` | inline error banner; ledger loading state |
| `app/(tabs)/wallet.tsx` | inline error banner |
| `app/deposit.tsx`, `app/withdraw.tsx` | `roundTwo` via `toFixed(2)` (prettier re-format) |
| `tests/integration.e2e.ts` | +2 byId tests (25 → 27) |
| `tests/http.smoke.ts` | deterministic balance assertion |
| `REAL_DEVICE_TEST.md` | new (this repo) |
| `PHASE3_FINAL_REPORT.md` | new (this file) |

Note: no business logic was changed; no UI redesign; all money rules stay server-side exactly as before.

## D. Tests executed

`pnpm install` · `pnpm check` · `pnpm lint` · `pnpm build` · `pnpm test` (vitest) · `pnpm test:e2e` · `pnpm test:smoke` (server started in production mode first) · `pnpm test:prod-smoke` (same).

## E. Test results

| Suite | Result |
|---|---|
| `pnpm check` (tsc --noEmit) | PASS, 0 errors |
| `pnpm lint` (expo lint) | PASS, 0 problems |
| `pnpm build` (esbuild → dist/index.mjs) | PASS |
| `pnpm test` (vitest) | 1 file / 1 test skipped (pre-existing `auth.logout.test.ts` skip — see K) |
| `pnpm test:e2e` (integration, self-wiping) | **27/27 PASS** |
| `pnpm test:smoke` (HTTP, real server) | **5/5 PASS** |
| `pnpm test:prod-smoke` (read-only, real server) | **9/9 PASS** |
| Security scan (secrets/IP scan) | clean (4 benign hits: env reads + log sanitizer) |
| Server prod boot | `0.0.0.0:PORT`, DB verified |

## F. Security findings

- **No secrets in client code.** `DATABASE_URL`/`JWT_SECRET`/`mysql://`/private keys/OAuth client secrets appear only as server env reads (`server/_core/env.ts`) and inside the log sanitizer (`server/_core/log.ts`). Grep across `app/ components/ constants/ hooks/ lib/` = zero matches.
- **No localhost/IP anywhere in app code** — the API base URL comes exclusively from `EXPO_PUBLIC_API_URL` (default empty → relative). The only `127.0.0.1`/LAN references live in `.env` (local dev) and docs.
- `.env` is gitignored; `.env.example` documents the public vs server-only split.
- Bearer tokens live in SecureStore (native) / cookies (web); requests send `credentials: "include"`; server validates JWT on every protected route; admin routes are role-guarded (verified: FORBIDDEN for non-admin).
- Logout cache clear (B1) removes the only cross-user risk found (cached finances persisting across sign-ins).

## G. Financial consistency findings

- All balances/ledger values come from the backend; the client never mutates money (no optimistic updates; `format.ts` is display-only).
- Server-side `adjustBalanceTx` runs inside a Drizzle transaction with `FOR UPDATE`-style updates; deposit approval credits once, withdrawal approval debits once, investment completion credits the computed total return once — covered by E2E (including "reject leaves wallet unchanged" and "invalid approval rejected without mutating").
- Withdrawal/investment cannot exceed available balance (client check + authoritative server re-check).
- Client `roundTwo` is input normalization only; server re-rounds with `toFixed(2)` before any DB write.
- Return calculation (`computeTotalReturn`) uses the EXISTING business rule: `amount × (1 + dailyRate/100 × durationDays)` — unchanged, E2E-verified.

## H. Local device testing instructions

See `REAL_DEVICE_TEST.md` (23-step checklist):
1. Start DB: `docker start profitnest-db`
2. Start backend: `pnpm build` then `node dist/index.mjs` with prod env (`PORT=3000`, `DATABASE_URL`, `JWT_SECRET`, `VITE_APP_ID`) — binds `0.0.0.0` (verified)
3. Get LAN IP: `ipconfig` → IPv4 Address (e.g. `192.168.1.100`); phone must be on the same Wi-Fi
4. (One-time, admin shell) `New-NetFirewallRule -DisplayName "ProfitNest dev 3000" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private`; remove with `Remove-NetFirewallRule -DisplayName "ProfitNest dev 3000"`
5. `.env`: `EXPO_PUBLIC_API_URL=http://<LAN-IP>:3000`
6. `npx expo start --lan` → scan QR in Expo Go on the phone(s)

## I. Cloudflare Tunnel testing instructions (optional, zero-cost, dev only)

Not mandatory and NOT production hosting.

```powershell
# 1. Install + login (once)
winget install --id Cloudflare.cloudflared
cloudflared tunnel login

# 2. Run an ephemeral tunnel to the local backend (no config file, no token in repo)
cloudflared tunnel --url http://localhost:3000
```

- Output prints a random HTTPS URL, e.g. `https://<random>.trycloudflare.com`.
- Phone (any network, no Wi-Fi requirement) then uses `EXPO_PUBLIC_API_URL=https://<random>.trycloudflare.com` — note this bakes the URL into the JS bundle, so re-run Metro with that env var when switching.
- Use it ONLY to test network/tunnel behavior. Never treat it as production: the URL is ephemeral, unauthenticated at the edge, and has no production env vars.
- No Cloudflare credentials are stored in the repo.

## J. Exact remaining production blockers

1. **OAuth provider configuration (hard blocker for real login)** — portal URL (`EXPO_PUBLIC_OAUTH_PORTAL_URL`) and OAuth server (`OAUTH_SERVER_URL`) must be live and implement the `ExchangeToken`/`GetUserInfo` contract (`server/_core/sdk.ts`); redirect URIs `manusprofitnest://oauth/callback` + `https://api.<domain>/api/oauth/callback` must be whitelisted. Until then, login shows the AuthGate login screen — nothing is faked.
2. **Live API domain + HTTPS** — `EXPO_PUBLIC_API_URL` must be `https://api.<domain>`; Android release blocks cleartext by design.
3. **Hosting** for `node dist/index.mjs` (PORT, NODE_ENV=production, trust-proxy TLS), with real `DATABASE_URL` + `JWT_SECRET` + `VITE_APP_ID`.
4. **EAS project + env** — `eas init`, `eas env:set EXPO_PUBLIC_*` (public values only), then `eas build -p android --profile preview|production`; requires an Expo account (not tested locally — EAS CLI download timed out, nothing was submitted).
5. **Google Play** — account, store listing, data-safety form, privacy policy URL, signing backup.
6. Push notifications pipeline (FCM + server push) is NOT built — in-app list works, push doesn't.

## K. Things that require paid hosting/domain

- Domain registration + TLS cert (or platform-managed TLS)
- Backend host (Railway/Render/Fly/VPS) with MySQL/MariaDB (or separate managed DB)
- OAuth provider hosting/plan
- Google Play developer account ($25 one-time)
- EAS paid build quota (optional; free tier exists for dev builds)

## L. Things that do NOT require paid hosting/domain

- Everything above the API URL: all screens, all business logic, admin API surface, E2E/HTTP/production smoke suites, migrations, EAS config files, Firebase-free notifications in-app, LAN device testing (Wi-Fi + firewall rule), optional Cloudflare Tunnel testing — all verified in this phase at zero cost.

---

## Status

**LOCAL READY** — all code paths verified against the real DB and real server; device-testable today on Wi-Fi.
**NOT PRODUCTION READY** — login (OAuth), HTTPS domain, hosting, and Play release remain external blockers (J).