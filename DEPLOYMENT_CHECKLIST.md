# ProfitNest — Production Deployment Checklist (Phase 2A)

Verified repository facts (do not change without reason):

| Item | Value | Status |
|---|---|---|
| App name | ProfitNest | set |
| App slug | `profitnest` | set |
| Version | `1.0.0` | set |
| Android package (application ID) | `com.app.profitnest` | set — this is your Google Play identity, do not change it later |
| Deep-link scheme | `manusprofitnest` | set (must be whitelisted in OAuth provider) |
| Android deep-link redirect URI (mobile OAuth) | `manusprofitnest://oauth/callback` | derived from scheme |
| Web OAuth redirect URI (server) | `https://<YOUR-API-DOMAIN>/api/oauth/callback` | depends on step C |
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
- [ ] No extra framework required — Express app in `server/_core/index.ts` serves `/api/health`, tRPC at `/api/trpc`, REST at `/api/auth/*`, OAuth at `/api/oauth/*`.

## C. HTTPS domain

- [ ] Register a domain you own (e.g. `profitnest.com`).
- [ ] API subdomain, e.g. `api.profitnest.com` → TLS certificate (Let's Encrypt or platform-managed).
- [ ] Optional web preview subdomain, e.g. `app.profitnest.com` (needed only for browser/web OAuth flow).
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
| `JWT_SECRET` | yes | `openssl rand -base64 48` output |
| `VITE_APP_ID` | yes | OAuth client app ID (must equal `EXPO_PUBLIC_APP_ID`) |
| `OAUTH_SERVER_URL` | yes | OAuth provider base URL (see E) |
| `OWNER_OPEN_ID` | optional | openId promoted to admin on first sign-in |
| `EXPO_WEB_PREVIEW_URL` | web-only | `https://app.profitnest.com` |

## E. OAuth provider (external — must be configured by you)

The app and server use an OAuth authorization-code flow against an external provider. Nothing is live until the provider is configured.

Values the provider needs:

1. **Client / App ID** — the ID you register for ProfitNest (→ `VITE_APP_ID` / `EXPO_PUBLIC_APP_ID`).
2. **Client secret / credentials** — kept server-side only, never in the app.
3. **Allowed redirect URI (mobile)**: `manusprofitnest://oauth/callback`
4. **Allowed redirect URI (web, if used)**: `https://api.profitnest.com/api/oauth/callback`
5. **Authorization page**: must be reachable at `EXPO_PUBLIC_OAUTH_PORTAL_URL` — the mobile login opens `<portal>/app-auth?appId=…&redirectUri=…&state=…&type=signIn`. If your provider's portal does not serve `/app-auth` with this contract, login flow must be adapted.
6. **Token/user endpoints**: `ExchangeToken` + `GetUserInfo` (gRPC `WebDevAuthPublicService`) under `OAUTH_SERVER_URL` — the server SDK in `server/_core/sdk.ts` calls these exact paths. If the provider differs, adapt `sdk.ts`.

### OAuth contract — verify before deployment

Your provider MUST support this exact flow (as the server implements it):

| Step | Endpoint / behavior | Server code |
|---|---|---|
| Authorization page | `GET <portal>/app-auth?appId&redirectUri&state&type` | client `constants/oauth.ts` `getLoginUrl()` |
| Redirect back | `manusprofitnest://oauth/callback?code&state` (mobile) or `https://api.<domain>/api/oauth/callback` (web) | client `app/oauth/callback.tsx`, server `server/_core/oauth.ts` |
| Code → token | `POST <OAUTH_SERVER_URL>/webdev.v1.WebDevAuthPublicService/ExchangeToken` with `{clientId, grantType:"authorization_code", code, redirectUri}` | `server/_core/sdk.ts` `OAuthService.getTokenByCode` |
| Token → identity | `POST <OAUTH_SERVER_URL>/webdev.v1.WebDevAuthPublicService/GetUserInfo` with `{accessToken}` | `server/_core/sdk.ts` `OAuthService.getUserInfoByToken` |
| Token → identity (JWT sessions) | `POST …/GetUserInfoWithJwt` with `{jwtToken, projectId}` | `server/_core/sdk.ts` `getUserInfoWithJwt` |

**If your provider does NOT implement these two gRPC-style paths, adapt exactly these files before any deployment:**
- `server/_core/sdk.ts` — `OAuthService.getTokenByCode` / `getUserInfoByToken` (token exchange + user fetch)
- `server/_core/types/manusTypes.ts` — request/response shapes
- `constants/oauth.ts` `getLoginUrl()` — if the portal contract (`/app-auth`) differs

Do not fake compatibility: the server verifies `openId` and syncs the user from `GetUserInfo`; a provider that cannot return `openId` cannot sign users in without these adaptations.

Login flow (already implemented end-to-end in code):
`app login button → startOAuthLogin() → portal /app-auth → provider → redirect to manusprofitnest://oauth/callback?code&state → app/oauth/callback.tsx → POST exchange at /api/oauth/mobile → sessionToken stored in SecureStore → tRPC/REST calls with Bearer token → auth.me`.

## F. EAS project (Expo Application Services)

- [ ] Install CLI: `npm i -g eas-cli` (or `pnpm add -D eas-cli`).
- [ ] Log in: `eas login` (with your Expo account).
- [ ] Create/link the project: `eas init` (slug `profitnest`).
- [ ] Set **public** build env vars (these are embedded in the app — never put secrets here):
  - `eas env:set EXPO_PUBLIC_API_URL` → `https://api.profitnest.com`
  - `eas env:set EXPO_PUBLIC_OAUTH_PORTAL_URL` → `https://<portal-domain>` (provider's /app-auth page)
  - `eas env:set EXPO_PUBLIC_OAUTH_SERVER_URL` → provider API base (if used by native code — currently only server-side)
  - `eas env:set EXPO_PUBLIC_APP_ID` → same ID as `VITE_APP_ID`
  - optional: `EXPO_PUBLIC_OWNER_OPEN_ID`, `EXPO_PUBLIC_OWNER_NAME`
- [ ] `eas.json` already defines the profiles: `development` (dev client), `preview` (internal APK), `production` (AAB + auto-incremented versionCode). No changes required.

## F2. Safe production smoke test (read-only)

`tests/production.smoke.ts` covers health, public tRPC, auth (valid/invalid bearer), wallet, wallet.summary, plans, transactions, notifications, deposits, withdrawals, investments, and admin authorization. It never creates, mutates, or deletes anything.

```bash
# Local verification against a migrated+seeded DB (mints test JWTs locally):
pnpm build
node dist/index.mjs
API_URL=http://localhost:3100 pnpm test:prod-smoke

# After real deployment, with real OAuth sessions:
API_URL=https://api.<domain> TEST_TOKEN=<user-session-token> pnpm test:prod-smoke
TEST_ADMIN_TOKEN=<admin-session-token> pnpm test:prod-smoke   # adds the admin checks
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
eas env:set EXPO_PUBLIC_API_URL https://api.profitnest.com
eas env:set EXPO_PUBLIC_OAUTH_PORTAL_URL https://<provider-portal-domain>
eas env:set EXPO_PUBLIC_OAUTH_SERVER_URL <provider-api-base-url>
eas env:set EXPO_PUBLIC_APP_ID <oauth-app-id>
eas build -p android --profile preview
```

- [ ] Install the downloadable APK on a real device (QR code from EAS).
- [ ] Verify: OAuth login round-trip, sessions survive app restart (SecureStore), all Phase 1 screens against the **production** API.

## I. Real-device testing checklist

- [ ] Login (portal → deep link → session) on a cold start and from background.
- [ ] Pull-to-refresh, investments, deposits, withdrawals round-trip against live backend.
- [ ] Logout clears SecureStore.
- [ ] Deep link `manusprofitnest://oauth/callback?...` opens the app (no browser bounce).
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
- [ ] **Data safety form**: this app does NOT collect personal data beyond OAuth identity used for the account; money transactions are user-directed. Answer accurately.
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

Verified: an admin session (`role=admin`, e.g. `OWNER_OPEN_ID` or seeded admin) gets 200 on `admin.users.stats`; a regular user is denied (FORBIDDEN). Nothing more is needed backend-side; a future admin panel only needs a UI (web) that calls these same procedures. The old Supabase admin system is separate and remains untouched (do not merge).

---

## Secrets guardrail (verified)

`DATABASE_URL`, `JWT_SECRET`, DB passwords, OAuth client secrets must exist ONLY as server/environment values. The mobile bundle consumes only `EXPO_PUBLIC_*` variables, which are embedded and visible to users — never place secrets there (mirrored in `.env.example` comments).