# ProfitNest — Phase 4 Final Report

Scope: a separate web admin dashboard (`admin/`) for the ProfitNest backend. The dashboard is a standalone Vite + React + TypeScript app that talks **only** to the existing Express/tRPC/Drizzle/MariaDB backend through admin-only procedures. No fake data, no money math on the client, the mobile app is untouched.

---

## A. What was built — `admin/` web dashboard

Stack: Vite 8 + React 19 + TypeScript + Tailwind + React Router 7 + TanStack Query + tRPC v11 (+ superjson) + lucide-react. Workspace package `@profitnest/admin`.

- **Auth flow** (`src/lib/trpc.ts`, `src/lib/api.ts`, `auth/AuthGate.tsx`, `pages/Login.tsx`): OAuth "Sign in with app" button (portal + `redirect` back to the dashboard origin via the backend callback's `redirect` support) with dev-token fallback (`pn_admin_token` in localStorage, minted by `scripts/mint-token.mjs` from the root `.env` JWT secret). `auth.me` resolves the session; non-admins get an explicit **denied** screen.
- **App shell** (`src/components/AppShell.tsx`): sidebar with 10 nav items (Dashboard, Users, User detail, Deposits, Withdrawals, Investments, Plans, Payment Methods, Transactions, Notifications, Referrals, Settings), logout, mobile app link back.
- **UI kit** (`src/components/ui.tsx`): Card, StatCard, Button (4 variants), Badge, SpinnerOverlay, Error/Success banner, EmptyState, PageHeader, StatusFilter pills, ConfirmDialog (optional note input as children), NoteInput, TableWrap/Th/Td/TdActions, SectionTitle, `errMsg` helper.
- **12 pages** (`src/pages/`), all wired to real admin procedures with loading/empty/error states:
  - `Dashboard` — stats + upcoming plans.
  - `Users` — paginated (25/page) list, search by openId/name, role badges.
  - `UserDetail` (`/users/:id`) — profile, wallet, deposits, withdrawals, investments, transactions (admin.users.byId).
  - `Deposits` / `Withdrawals` — all statuses, approve/reject with optional admin note + ConfirmDialog, error surfacing (e.g. "Deposit is already approved").
  - `Investments` — complete with single-completion guard.
  - `Plans` — create/edit modal with server-validated bounds (min ≥ 0, max = 0 unlimited, max ≥ min when > 0, duration 1–3650, rate ≥ 0), toggle active.
  - `PaymentMethods` — create/edit modal + toggle active.
  - `Transactions` — full paginated ledger with debit/credit signs.
  - `Notifications` — list all + send to one user or broadcast.
  - `Referrals` — every referral with referrer/referred names.
  - `Settings` — key/value settings store (roundtrip via admin.settings.set/get).
- **Config**: vite dev proxy `/api → http://localhost:3000` (cookie auth just works), `VITE_ADMIN_API_URL`, `admin/.env.example`, `admin/README.md` with run instructions, mint-token script, "no money math in the UI" conventions.

## B. Backend additions

All in `server/routers/admin.ts` (Zod inputs, `adminProcedure`, string money, `toFixed(2)`/`toFixed(4)` conversions server-side):

- `admin.users.list` (paged) · `admin.users.stats` (extended aggregates) · `admin.users.byId` (user + wallet + deposits + withdrawals + investments + transactions).
- `admin.deposits.listAll` · `admin.withdrawals.listAll` · `admin.investments.listAll` · `admin.transactions.listAll` · `admin.notifications.listAll` · `admin.referrals.list` — newly created first, all statuses for the money queues.
- `admin.plans.list/create/update/toggle` · `admin.paymentMethods.list/create/update/toggle`.
- `admin.notifications.send` (userId or broadcast; returns count) · `admin.settings.get/set` (upsert with `onDuplicateKeyUpdate`).
- `admin._core/oauth.ts` now honors `redirect` when it starts with `ADMIN_WEB_URL`, or any `http(s)://localhost` origin when not production (`.env.example` documents `ADMIN_WEB_URL`).

## C. Tests

- E2E suite (`tests/integration.e2e.ts`) now **40 tests**: + admin.users.list/stats/byId/global ordering, FORBIDDEN for regular users across every admin procedure, plans CRUD (bounds messages), paymentMethods CRUD + toggle, notifications direct + broadcast, settings roundtrip, double-approve/reject/complete rejections, big-amount deposit/withdrawal rejections with wallet invariants.
- The E2E suite now wipes its rows **before AND after** the run, leaving the DB in exactly the seeded state so the read-only smoke suites pass regardless of run order.
- Fixes in the admin app: structural row types instead of `ReturnType<...>` indexing, optional `children` on `Th`/`Td`, `PageHeader` subtitle accepts ReactNode, `errMsg()` for tRPC error extraction, ConfirmDialog fixes.

## D. Verification (all last run against MariaDB `127.0.0.1:3307`)

| Suite | Result |
|---|---|
| root `pnpm check` | PASS, 0 errors |
| root `pnpm lint` | PASS, 0 problems |
| root `pnpm build` (esbuild server bundle) | PASS |
| root `pnpm test` (vitest) | PASS (1 intentional skip) |
| root `pnpm test:e2e` | 40/40 PASS |
| root `pnpm test:smoke` (prod server, port 3100) | 5/5 PASS |
| root `pnpm test:prod-smoke` | 9/9 PASS |
| admin `pnpm check` (tsc --noEmit) | PASS, 0 errors |
| admin `pnpm build` (vite production) | PASS (379.75 kB JS / 16.61 kB CSS) |

## E. Known limitations

- Real OAuth login cannot be exercised locally (needs portal credentials + `ADMIN_WEB_URL`); dev-token path implemented and documented.
- `admin.investments.listAll` rows can grow large; paging exists for users/transactions only, the money queues are capped for now.
- No admin-side money mutations: approving/rejecting deposits, withdrawals and completing investments is the full administrative financial surface (all still server-validated).