# ProfitNest — Phase 5 Final Report

Scope: a **manual payment verification** deposit system. Users transfer money to admin-configured accounts, upload proof + transaction ID, and an admin approves/rejects. **No payment gateway, no automatic verification, no OTP flow** — nothing of the kind was added. The wallet is credited ONLY when an admin approves, inside the existing transaction-safe backend ledger logic.

---

## 1. Files created

| File | Purpose |
|---|---|
| `server/_core/proofs.ts` | Authorized proof access route `GET /api/proofs/:key` (owner or admin; 307 presigned redirect; 401/403/404-safe). |
| `drizzle/0002_careful_scarecrow.sql` (+ `meta/0002_snapshot.json`) | Generated migration (see §3). |
| `admin/src/components/proof-image.tsx` | Proof thumbnail + full-screen lightbox (zoom in/out, close) loading through `/api/proofs/:key` with cookie/Bearer auth. |

## 2. Files modified

| File | Change |
|---|---|
| `drizzle/schema.ts` | `paymentMethods` += `accountTitle`, `accountNumber`, `instructions`. `deposits` += `transactionId`, `senderName`, `senderAccountNumber`, `proofUrl`, `proofKey`, `rejectionReason`, `rejectedAt`, `updatedAt`. |
| `tests/seed.sql` | Seeded methods now carry title/number/instructions (E2E-only placeholders, never real accounts). |
| `server/features.ts` | `createDeposit` rewritten: amount parse-guard; method must exist **and be active** (locked with `FOR UPDATE`); `methodName` always from DB, never client; duplicate `(paymentMethodId, transactionId)` on pending/approved rows rejected (resubmission/double-click safe); `notification` "Deposit submitted" on creation; wallet untouched. `rejectDeposit` stores `rejectionReason` + `rejectedAt`. `listAllDeposits` → filters (status / paymentMethodId / search on transactionId·reference·userName·userId), left-joins users (`userName`), orders pending-first then newest. New `canAccessProofKey` (owner-or-admin) and `uploadDepositProof` (Forge/S3 via existing `storagePut`; only `{key,url}` persisted, size ≤ 20 MB, image mime enforced). `createPaymentMethod`/`updatePaymentMethod` handle the new columns. `approveDeposit` description includes transaction ID when present. |
| `server/routers/deposits.ts` | `create` now requires `paymentMethodId` + `transactionId` (trimmed, ≤100) and accepts `sender*`/`proof*`; new `uploadProof` mutation (base64 → storage key/url). |
| `server/routers/admin.ts` | `deposits.listAll` gains the filter input; `deposits.reject` now REQUIRES a non-empty `note` (stored as `rejectionReason`); `paymentMethodInput` gains the new fields. |
| `server/storage.ts` | Forge/S3 presigned storage with a **development/test filesystem fallback** (`.storage/` dir, gitignored) when `BUILT_IN_FORGE_API_URL`/`KEY` are absent and `NODE_ENV !== "production"`; production without Forge still fails loudly. Traversal-safe local key resolution + content-type mapping. |
| `server/_core/storageProxy.ts` | `/manus-storage/*` now serves local `.storage` files directly in dev (no Forge); production keeps the 307 presigned redirect. |
| `server/_core/proofs.ts` | `/api/proofs/*` (wildcard — real keys are multi-segment like `proofs/name_1234abcd.png`; the old `:key` route silently 404'd those). |
| `server/_core/index.ts` | Registers the proof route. |
| `app/deposit.tsx` | Full manual-deposit flow: amount; live payment-method list from backend; payment-details card (Account title / Account number + Copy / Instructions from the DB row); screenshot upload with preview + replace + remove (expo-image-picker, base64 → `deposits.uploadProof`); required transaction ID; optional sender name/account; double-click guard; friendly errors (incl. duplicate-ID message and invalid session); success state with Request ID #, amount, Pending; deposit history below the form (amount, method, transaction ID, date, status pill, rejection reason). |
| `components/method-picker.tsx` | `SelectedMethod` now carries the full method row (title/number/instructions). |
| `app/(tabs)/wallet.tsx` | New "Deposit requests" section (amount, method · transaction ID, date, status pill, rejection reason); wallet balance still only reflects approved credits. |
| `tests/integration.e2e.ts` | Existing deposit tests updated to the required `transactionId`; 13 new Phase 5 tests (incl. a real `uploadProof` → on-disk bytes → access-check round trip); suite now 49 tests. |
| `admin/src/pages/Deposits.tsx` | Rewritten: columns ID, User (#id + name), Amount, Method, Transaction ID, Sender (name/account), Proof (View), Status, Created; server-side status filter (default **Pending**), payment-method filter, search (transaction ID / user name / user ID); Approve modal shows User/Amount/Method/Transaction ID/Proof before confirming; Reject **requires** a reason; error banners (double-approve etc.). |
| `admin/src/pages/PaymentMethods.tsx` | Create/edit form + table for Account title, Account number, Instructions (legacy free-text details kept). |
| `admin/src/pages/UserDetail.tsx` | Deposits table shows Transaction ID and rejection reason. |
| `package.json` | `expo-image-picker`, `expo-clipboard` added via `npx expo install`. |

## 3. Database changes (one migration `0002`)

- `deposits` ADD: `transactionId varchar(100)`, `senderName varchar(200)`, `senderAccountNumber varchar(100)`, `proofUrl varchar(500)`, `proofKey varchar(500)`, `rejectionReason text`, `rejectedAt timestamp`, `updatedAt timestamp … ON UPDATE CURRENT_TIMESTAMP`.
- `paymentMethods` ADD: `accountTitle varchar(200)`, `accountNumber varchar(100)`, `instructions text`.
- No duplicate deposit table; the existing `deposits` table was extended. Wallet/ledger tables untouched.

## 4. API/tRPC procedures

- **Modified**: `deposits.create` (breaking: `paymentMethodId` + `transactionId` required, no client-supplied `methodName`), `admin.deposits.listAll` (filters), `admin.deposits.reject` (reason required).
- **Added**: `deposits.uploadProof` (protected), `GET /api/proofs/:key` (owner/admin), `canAccessProofKey` (feature, used by the route + e2e).

## 5. Mobile changes
See `app/deposit.tsx` above. Wallet tab shows deposit requests with status; approved-only credits still flow through `wallet.approve` server logic.

## 6. Admin changes
Deposits page (filters/search/default-pending/proof lightbox/reject-reason/approve-details modal), Payment Methods fields, User detail transaction ID + reason.

## 7. Storage implementation used
Existing Forge presigned-URL → S3 (`server/storage.ts`) via `storagePut`; uploads go through `deposits.uploadProof` and only `proofUrl`/`proofKey` are stored in the DB (never file bytes). Viewing uses the new authorized `/api/proofs/*` route which 307-redirects to a short-lived presigned URL — storage credentials stay server-side. **Development/test fallback**: without Forge env vars and outside production, files are written to the gitignored `.storage/` dir and `/manus-storage/*` serves them directly (verified end-to-end locally: upload → 307 → image bytes). Production without Forge config surfaces the clear "Storage config missing" error instead of silently misbehaving.

## 8. Security protections
- Amount / method / transaction ID / proof / sender fields re-validated server-side; `methodName` derived from DB.
- Active-method enforcement; inactive methods are not offered to users and are rejected server-side.
- Duplicate `(method, transactionId)` on pending/approved blocked inside a locked transaction.
- Proof access: owner or admin only, server-side (`canAccessProofKey`); unknown keys/traversal attempts → 403, no auth → 401 (verified over HTTP).
- Admin procedures remain `adminProcedure`-guarded; users cannot approve, reject, credit, or edit statuses (E2E verified for every procedure).
- Wallet credit happens exactly once inside `adjustBalanceTx` within the approve transaction (double-approve rejected — tested).

## 9. Exact test results (all suites green)

| Suite | Result |
|---|---|
| `pnpm check` (root, tsc) | PASS, 0 errors |
| `pnpm lint` (root, expo lint) | PASS, 0 problems |
| `pnpm build` (server esbuild) | PASS |
| `pnpm test` (vitest) | PASS (1 intentional skip) |
| `pnpm test:e2e` | **49/49** pass (was 40; +13 Phase 5, incl. wallet-unchanged-on-submit, duplicate-ID rejection, proof fields, pending-first + filters + search, proof access control, approve-once ledger, reason-required reject, real upload→disk round trip) |
| `pnpm test:smoke` (prod server :3100) | 5/5 pass |
| `pnpm test:prod-smoke` | 9/9 pass |
| admin `pnpm check` / `pnpm build` | PASS, 0 errors / built |
| Proof route over HTTP | 401 unauthenticated · 403 unknown key · 403 traversal attempt · **307 to the proof file then 200 image/png** (owner token), using the dev fallback (no Forge) |

## 10. Exact commands
```
# first time only
pnpm exec drizzle-kit migrate            # applies drizzle/0002
# reseed (only when reseeding an existing DB): delete rows + ALTER AUTO_INCREMENT=1 for
# users/paymentMethods/investmentPlans/roles, then run tests/seed.sql
pnpm install
pnpm check && pnpm lint && pnpm build && pnpm test
DATABASE_URL=… pnpm test:e2e
# smoke/prod-smoke: start the production server first (PORT, DATABASE_URL, JWT_SECRET, VITE_APP_ID), then:
API_URL=http://localhost:3100 … pnpm test:smoke && pnpm test:prod-smoke
cd admin && pnpm check && pnpm build
```

## 11. Remaining limitations
- **No payment gateway and no automatic verification** — by design: manual review only.
- Proof **uploads** work out of the box in dev/test via the `.storage/` filesystem fallback; production should set `BUILT_IN_FORGE_API_URL`/`KEY` for S3-backed storage (without them production refuses with a clear error, and `/manus-storage` returns 502/500).
- The deposit-queue admin list is capped at the first 100 filtered rows (no cursor paging yet).
- Real account numbers must be configured by the admin in the dashboard — none are baked into the app (seed contains E2E placeholders only).
- No OTP / SMS / email confirmation in the payment flow (not part of manual verification).