# Phase 6 — Production-Grade Money Flow & Admin Approval System

**Objective:** Make manual payments, wallets, investments, and admin approval flows
production-grade and safe (no double-spend, no money drift, no broken UX).

## What changed

### Database (additive migration `0003`)
- `paymentMethods.iban` column + index → shown to users for the transfer.
- `withdrawals.rejectionReason`, `withdrawals.rejectedAt`, `withdrawals.updatedAt` → admins
  must now give a reason when rejecting; the reason is surfaced in the user app.
- Indexes on high-volume lookups: `deposits(userId)`, `investments(userId)`,
  `notifications(userId)`, `walletTransactions(userId)`, `withdrawals(status, createdAt)`,
  `walletTransactions(relatedType, relatedId)`.
- Migration is strictly additive — zero-downtime on existing data.

### Backend hardening (`server/`)
- **Atomic status transitions with `WHERE status = …` inside transactions**:
  - `approveDeposit` / `rejectDeposit` only act on `pending` rows → double approval is impossible.
  - `approveWithdrawal` / `rejectWithdrawal` only act on `pending` rows → balance debited `exactly once`.
  - `completeInvestment` only acts on `active` rows → return credited `exactly once`.
  - Losing concurrent writers re-read the row inside the transaction and throw the same
    single message clients already handle (e.g. `Deposit is already approved`,
    `Investment is not active`) instead of a generic race failure.
- **Race-tolerant wallet creation**: `getOrCreateWallet` uses `INSERT IGNORE` + retry so two
  simultaneous first-time transactions cannot throw "Wallet not found".
- **Shared money validation** (`server/_core/money.ts`): max 2 decimals, ≤ 6 integer
  digits, applied to deposits, withdrawals, investments, plan amounts, and rates
  (`moneyAmount`, `nonNegativeMoney`, `percentRate`) — the exact rules the DB `DECIMAL(8,2)`
  columns enforce; invalid values fail fast with readable errors.
- **Uploaded proof hardening** (`uploadDepositProof`): MIME whitelist + magic-byte sniffing
  (JPEG/PNG/WebP/GIF), 8 MB cap, key whitelist regex. Non-image payloads rejected by
  content, not by filename.
- **Admin queries**: `listAllWithdrawals` takes a `{limit, offset, status?}` filter (is %-safe),
  ranks `pending` first, left-joins users for `userName`. `listAdminUsers` left-joins wallets
  for `walletBalance`. Withdrawal rejection now requires a non-empty note.

### Concurrency regression coverage (`tests/`)
- Existing sequential + double-approval/withdrawal/completion guards retained.
- New tests: inactive methods can't be used; **simultaneous deposit approvals** (one wins);
  **simultaneous withdraw & invest** (no negative balances / no double-spend);
  **double investment completion** (return credited exactly once); withdrawal rejection
  reason persisted+required; per-user financial-table isolation for concurrent suites.
- **57/57 integration tests pass**, including a debug-script-verified ledger audit
  (balance 300 → invest 100 → complete pays 130 → 330; re-complete rejected).

### Mobile UX (`app/`, `components/`, `lib/`)
- Deposit details card now shows the new **IBAN** with a copy button (method picker carries it).
- Removed per-request debug logging from `lib/_core/api.ts` — previously every call logged
  full response headers including `Set-Cookie` values (sensitive); now one concise
  `METHOD /path → status` line + error logging only.
- Audit confirmed all screens already have loading / empty / error / pull-to-refresh /
  post-mutation refetch handling; deposit history shows the admin's rejection reason.

### Admin dashboard (`admin/`)
- **Withdrawals**: rejection now requires a reason (textarea + confirm blocked while empty);
  rejected rows display the reason inline; user column shows the user's name.
- **Payment methods**: IBAN field added to the table + create/edit form.
- **Users**: wallet balance column (from the new wallet left-join).
- **Transactions**: "Related" column (`type #id` ledger references).
- **User detail**: withdrawals table shows the rejection note.

## Verification (all green)
| Check | Result |
|---|---|
| `pnpm check` (tsc) | PASS |
| `pnpm lint` (expo eslint) | PASS |
| `pnpm build` (esbuild bundle) | PASS |
| `pnpm test` (vitest) | PASS (1 pre-existing skip) |
| `pnpm test:e2e` (57 integration tests) | **57/57 PASS** |
| `pnpm test:smoke` (HTTP against running build) | 5/5 PASS |
| `pnpm test:prod-smoke` (production build) | 9/9 PASS |
| `admin pnpm build` (tsc + vite) | PASS |

## Notes for deployment
- `drizzle-kit migrate` applies `0003` additively; no data migration needed.
- No schema for a new key type uses free-text money; admin rejects always carry a reason.
- The concurrent-balance invariant ("balance column always equals the ledger tip") is
  asserted by the e2e suite after every financial action — run `pnpm test:e2e` before
  any release to reproduce the Phase 6 guarantees.