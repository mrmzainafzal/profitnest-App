# ProfitNest — Production Deployment Checklist (Phase 2A)

Verified repository facts (do not change without reason):

| Item | Value | Status |
|---|---|---|
| App name | ProfitNest | set |
| App slug | `profitnest` | set |
| Version | `1.0.0` | set |
| Android package (application ID) | `com.app.profitnest` | set — this is your Google Play identity, do not change it later |
| Deep-link scheme | `manusprofitnest` | set but no longer used — auth is in-app email/password (kept for compatibility) |
| Auth system | built-in email/password (register/login/change-password) | no external OAuth provider required |
| Permissions declared | `INTERNET`, `POST_NOTIFICATIONS` (+ platform defaults) | verified via prebuild manifest; `RECORD_AUDIO` removed |
| Secret env vars in mobile bundle | none (`DATABASE_URL`, `JWT_SECRET`, DB credentials never exposed) | verified by grep |

---

## A. Database

- [ ] Provision MariaDB/MySQL (or managed service) **outside** the backend host, or on the same host as step B.
- [ ] Run migrations: `pnpm db:push` (drizzle generate + migrate) against the **production** `DATABASE_URL`.
- [ ] Load base seed data equivalent to `tests/seed.sql` **without** test users.
- [ ] Create dedicated DB user with least-privilege (no `DROP`/`GRANT`), strong password.
- [ ] Enable TLS for DB connections if the provider supports it.
- [ ] Schedule backups (daily + point-in-time if available) — money app, non-negotiable.

## B. Backend hosting

- [ ] Deploy the API server (`server/` → `pnpm build` → `node dist/index.mjs`) to a platform capable of the Node.js entry (e.g. Railway, Render, Fly.io, or a VPS behind a reverse proxy).
- [ ] The server must bind `0.0.0.0` on the platform-provided `PORT` (already implemented).
- [ ] No extra framework required — Express app in `server/_core/index.ts` serves `/api/health`, tRPC at `/api/trpc`, REST at `/api/auth/*` (register, login, change-password, logout, me, session).

## C. HTTPS domain

- [ ] Register a domain you own (e.g. `profitnest.com`).
- [ ] API subdomain, e.g. `api.profitnest.com` → TLS certificate (Let's Encrypt or platform-managed).
- [ ] Optional web preview subdomain, e.g. `app.profitnest.com` (needed only if you want the web preview; auth does not require a web OAuth flow anymore).
- [ ] Do NOT use `http://` for production API — Android release builds block cleartext; server refuses `localhost` redirects in production.

### Exact DNS records (create after you provide the domain + host IP)

| Type | Name            | Value                      | Purpose                                  |
|------|-----------------|----------------------------|------------------------------------------|
| A    | `api`           | `<backend-host-public-IP>` | directs `api.<domain>` to the API server |
| A    | `app` (optional)| `<backend-host-public-IP>` or hosting platform value | web preview only |
| CNAME | `api` (alt)     | `<platform-hostname>` e.g. `profitnest.up.railway.app` | use instead of A when hosting assigns a hostname (Render/Railway/Fly) |

Nothing in the codebase hardcodes a domain — the API URL enters only via `EXPO_PUBLIC_API_URL` (mobile) and `EXPO_WEB_PREVIEW_URL`/env (server), so no source change is needed when the real domain is chosen.

## D. Environment variables (server)

Provide on the hosting platform (NEVER in the app repo or EXPO_PUBLIC_*):

| Variable | Required | Example |
|---|---|---|
| `NODE_ENV` | yes | `production` |
| `PORT` | yes | `3000` (or platform-assigned) |
| `DATABASE_URL` | yes | `mysql://user:***@host:3306/profitnest` |
| `JWT_SECRET` | yes | `openssl rand -base64 48` output (HS256 session signing; long-lived — changing it signs everyone out) |
| `CORS_ORIGINS` | web-only | comma-separated allowed web origins (empty = reflect any origin, dev only) |

No OAuth variables exist anymore (`VITE_APP_ID`, `OAUTH_SERVER_URL`, `OWNER_OPEN_ID`, `EXPO_PUBLIC_OAUTH_*`, `EXPO_PUBLIC_APP_ID` were removed with the OAuth provider). The server signs its own HMAC session tokens; the mobile app sends them as a Bearer header (native) or cookie (web).

## D2. First admin account (once)

After the first real user registers via the app (`POST /api/auth/register`), promote them:

```bash
DATABASE_URL="<production DATABASE_URL>" node scripts/promote-admin.mjs admin@example.com admin
```

This replaces the old `OWNER_OPEN_ID` bootstrap. Reversible with `node scripts/promote-admin.mjs <email> user`.

## F. EAS project (Expo Application Services)

- [ ] Install CLI: `npm i -g eas-cli` (or `pnpm add -D eas-cli`).
- [ ] Log in: `eas login` (with your Expo account).
- [ ] Create/link the project: `eas init` (slug `profitnest`).
- [ ] Set **public** build env vars (these are embedded in the app — never put secrets here):
  - `eas env:set EXPO_PUBLIC_API_URL` → `https://profitnest-app-3oq3.onrender.com` (live backend)
- [ ] `eas.json` already defines the profiles: `development` (dev client), `preview` (internal APK), `production` (AAB + auto-incremented versionCode). No changes required.

## F2. Safe production smoke test (read-only)

`tests/production.smoke.ts` covers health, public tRPC, auth (register/login/change-password for a dedicated smoke account), wallet, wallet.summary, plans, transactions, notifications, deposits, withdrawals, investments, and admin authorization.

```bash
# Local verification against a migrated+seeded DB:
pnpm build
node dist/index.mjs
API_URL=http://localhost:3100 pnpm test:prod-smoke

# After real deployment (the suite registers/logs in via the API itself):
API_URL=https://profitnest-app-3oq3.onrender.com TEST_EMAIL=smoke@example.com TEST_PASSWORD='...' \
  TEST_ADMIN_EMAIL=admin@example.com TEST_ADMIN_PASSWORD='...' pnpm test:prod-smoke
# (TEST_* overrides are optional; the suite falls back to local minted tokens
#  signed with JWT_SECRET when they are missing)
```

The two failed-attempt checks (401/403 on invalid bearer, UNAUTHORIZED on anonymous wallet) are deliberate negative tests — a passing suite proves authentication is enforced.

## G. Android package ID

- [ ] Keep `com.app.profitnest` (verified valid; each segment starts with a letter).
- [ ] Change only BEFORE first Play submission if you must — after that it is permanent.
## H. Preview APK (real-device testing)

- [ ] Quick internal test in Expo Go first: `pnpm dev` (web) / `npx expo start` (scan QR).
- [ ] Then build the preview APK:

```bash
eas login
eas init
eas env:set EXPO_PUBLIC_API_URL https://profitnest-app-3oq3.onrender.com
eas build -p android --profile preview
```

- [ ] Install the downloadable APK on a real device (QR code from EAS).
- [ ] Verify: register/login round-trip (email/password), sessions survive app restart (SecureStore), all Phase 1 screens against the **production** API.

## I. Real-device testing checklist

- [ ] Login (email/password in-app: register or sign in) on a cold start and from background.
- [ ] Pull-to-refresh, investments, deposits, withdrawals round-trip against live backend.
- [ ] Logout clears SecureStore.
- [ ] Push notifications permission prompt appears once (if requested); in-app notification badge.
- [ ] Test on at least 2 devices + 2 Android versions (min SDK 24 → latest).

## J. Production AAB (Google Play)

- [ ] Build the release bundle:

```bash
eas build -p android --profile production
```

- [ ] `autoIncrement: true` handles `versionCode`; bump `version` in `app.config.ts` for each new release (`1.0.0` → `1.0.1`, …).
- [ ] (Play-only) Signing: EAS manages keystore; keep a backup of the credentials file.

## K. Google Play Console

- [ ] Create app entry with package `com.app.profitnest`, name `ProfitNest`.
- [ ] **Data safety form**: this app does NOT collect personal data beyond the email/password account identity; money transactions are user-directed. Answer accurately.
- [ ] Declare permissions: `POST_NOTIFICATIONS` is a runtime permission — no Play declaration needed. No `RECORD_AUDIO`, no background services → no sensitive declarations.
- [ ] App content: financial app — money-handling declarations may require additional info (contact, privacy policy URL).
- [ ] Production track upload of the AAB, fill store listing (screenshots, description, privacy policy URL), then roll out.

## L. Admin panel (later phase — backend is already capable)

The mobile backend already exposes every admin operation via `admin.*` tRPC procedures (`server/routers/admin.ts`), gated by `adminProcedure` (role check):

| Procedure | Operation |
|---|---|
| `admin.users.list` / `admin.users.stats` | user listing + dashboard stats |
| `admin.deposits.listPending` / `approve` / `reject` (with optional note) | deposit review |
| `admin.withdrawals.listPending` / `approve` / `reject` (with optional note) | withdrawal review |
| `admin.investments.complete` | mature an investment manually |
| `admin.paymentMethods.list` | payment method management (read) |

Verified: an admin session (`role=admin`, set via `scripts/promote-admin.mjs`) gets 200 on `admin.users.stats`; a regular user is denied (FORBIDDEN). Nothing more is needed backend-side; a future admin panel only needs a UI (web) that calls these same procedures. The old Supabase admin system is separate and remains untouched (do not merge).

---

## Secrets guardrail (verified)

`DATABASE_URL`, `JWT_SECRET`, and DB passwords must exist ONLY as server/environment values. The mobile bundle consumes only `EXPO_PUBLIC_*` variables, which are embedded and visible to users — never place secrets there (mirrored in `.env.example` comments). Note: `JWT_SECRET` is NOT auto-generated by the app. Set a strong one in production (Render env) — keys used only in the local gitignored `.env` are for development.