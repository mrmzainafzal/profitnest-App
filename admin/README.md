# ProfitNest Admin Dashboard

A separate web console for ProfitNest administrators. It talks **only** to the
existing Express + tRPC + Drizzle backend through the admin procedures
(`/api/trpc`, router `admin.*`) — no supabase, no second database.

## Quick start

```bash
# 1. Install (from this directory)
pnpm install

# 2. Start the backend normally (from the repo root; port 3000)
pnpm dev:server        # or: pnpm build && pnpm start

# 3. Run the dashboard (from this directory)
pnpm dev               # http://localhost:5173
```

The Vite dev server proxies `/api` to the backend (`http://localhost:3000`), so
the session cookie flow works same-origin without CORS setup.

### Signing in locally (before the OAuth provider is configured)

1. Make sure the test DB is migrated + seeded (`tests/seed.sql` gives
   `e2e-admin` the admin role).
2. Mint a session token with the backend `JWT_SECRET`:
   ```bash
   node scripts/mint-token.mjs e2e-admin "E2E Admin"
   ```
   (the script reads `JWT_SECRET` from the root `.env`)
3. Paste it on the login page under **"Sign in with token"**. The token is
   stored in `localStorage` and sent as a Bearer header.

### Signing in with OAuth (production)

Set in `admin/.env`:

```
VITE_ADMIN_APP_ID=<same appId the backend uses (VITE_APP_ID)>
VITE_ADMIN_OAUTH_PORTAL_URL=<OAuth portal base URL>
VITE_ADMIN_API_URL=https://api.YOUR-DOMAIN.com
```

The login button redirects through the provider; the backend callback sets the
session cookie and sends the browser back to this app (the backend only honors
the `redirect` parameter when it starts with `ADMIN_WEB_URL`, or is a
`localhost` origin in development).

## Commands

| Command       | What it does                          |
| ------------- | ------------------------------------- |
| `pnpm dev`    | Vite dev server (port 5173)           |
| `pnpm check`  | TypeScript check (`tsc --noEmit`)     |
| `pnpm build`  | TypeScript check + production bundle  |

## Pages

Dashboard (stats + pending queues), Users (+ per-user detail: wallet, deposits,
withdrawals, investments, ledger), Deposits, Withdrawals (approve/reject with
notes), Investments (complete → credits projected return), Plans (CRUD +
toggle), Payment Methods (CRUD + toggle), Transactions (global ledger),
Notifications (list + send to one user or broadcast), Referrals, Settings
(key/value).

## Notes

- The backend is the source of truth for balances and authorization
  (`adminProcedure` returns FORBIDDEN for non-admins); the UI never computes
  money.
- `pnpm check` type-checks against the real `AppRouter` from `../server/routers`
  so the client procedures can never drift from the backend.
- Never run `mint-token.mjs` with a production `JWT_SECRET`.