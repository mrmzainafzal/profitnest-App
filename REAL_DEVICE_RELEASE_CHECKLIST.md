# ProfitNest — Real Device Release Checklist (Phase 8)

Purpose: exact manual tests to run on a **physical Android phone** before release.
Every row must be checked off on a real device — local tests do NOT replace this.

## Preconditions (before touching the phone)

- [ ] Build the preview APK: `npx eas-cli@15 build --platform android --profile preview`
  (or install from a locally built APK). `preview` = `distribution: internal`, APK.
- [ ] The API is reachable from the phone over **HTTPS** (`EXPO_PUBLIC_API_URL` baked
  into the build must be the public API URL, e.g. `https://api.your-domain.com`).
- [ ] OAuth environment is real in the build: `EXPO_PUBLIC_OAUTH_PORTAL_URL`,
  `EXPO_PUBLIC_OAUTH_SERVER_URL`, `EXPO_PUBLIC_APP_ID` (set via EAS env, NOT the repo `.env`).
- [ ] Backend running against the real/production database, migrations applied.
- [ ] Two test accounts: a normal user and an admin (same user as `OWNER_OPEN_ID` or an
      admin-promoted row).
- [ ] At least one active payment method configured (with account title / number / IBAN).
- [ ] At least one active investment plan (with min/max amounts).
- [ ] Phone: Android 8+ (minSdk 24), installs from unknown sources allowed for the APK.

---

## AUTH

| # | Test step | Expected |
|---|---|---|
| A1 | Fresh install (uninstall first, then install APK) | App opens to login screen (no stale session) |
| A2 | Tap "Sign in" | System browser opens the OAuth portal login |
| A3 | Complete OAuth login and return | App reopens via deep link `manusprofitnest://oauth/callback`, shows home, shows the correct user name/email |
| A4 | Close app fully (swipe away), reopen | Still signed in — session persisted |
| A5 | Sign out from Profile | Returns to login screen |
| A6 | After sign-out, reopen the app | Still logged out (previous session must not come back) |
| A7 | Log in again after sign-out | Works — new session |
| A8 | Tamper test: with a session active, point the app at an invalid API URL (temporary build) | App shows an error state, no crash, no data shown |
| A9 | Unauthorized access: open a protected screen before login (if reachable) | Redirected/blocked to login, no data fetched |

## DEPOSIT

| # | Test step | Expected |
|---|---|---|
| D1 | Open Deposit screen, pick a payment method | Account title, account number, and IBAN (if configured) are displayed with copy buttons |
| D2 | Enter amount (e.g. 100.00) | Accepted; decimals limited to 2 places |
| D3 | Enter a transaction ID | Required field enforced |
| D4 | Tap "attach proof" | System photo picker opens (no camera permission required) |
| D5 | Pick an image | Thumbnail/preview shows |
| D6 | Submit | Pending state shown; wallet balance unchanged |
| D7 | Admin dashboard → Deposits → pending | Proof thumbnail visible, transaction ID and amount correct |
| D8 | Admin approves | **Wallet increases by exactly the deposit amount** (one ledger credit) |
| D9 | App: wallet screen | Balance reflects the credit |
| D10 | App: transactions | New `deposit` ledger entry appears |
| D11 | App: notifications | "Deposit approved" notification appears |
| D12 | Duplicate submission: submit the same transaction ID again | Rejected: "transaction ID already submitted" |

## REJECTION (deposit)

| # | Test step | Expected |
|---|---|---|
| R1 | Admin rejects a pending deposit with a reason | Rejection succeeds |
| R2 | App: deposit details/history | Status = rejected, admin reason visible |
| R3 | Wallet balance | Unchanged (no credit) |
| R4 | App: notifications | "Deposit rejected" notification with reason appears |

## WITHDRAWAL

| # | Test step | Expected |
|---|---|---|
| W1 | Open Withdrawal, enter an amount above current balance | Rejected immediately ("Insufficient balance") |
| W2 | Enter amount ≤ balance, choose payout method | Method details accepted |
| W3 | Leave payout account details empty and submit | Blocked: payout details required |
| W4 | Submit a valid withdrawal | Pending status; balance unchanged |
| W5 | Admin approves | **Wallet decreases by exactly the withdrawal amount** (one ledger debit) |
| W6 | App: ledger | `withdrawal` entry with correct amount and balance-after |
| W7 | App: notifications | "Withdrawal approved" notification appears |
| W8 | Re-open app after a minute (refetch on focus) | Balance/ledger still correct |

## WITHDRAWAL REJECTION

| # | Test step | Expected |
|---|---|---|
| WR1 | Admin rejects a pending withdrawal (reason required) | Rejection succeeds |
| WR2 | App: withdrawal history | Status = rejected, reason visible |
| WR3 | Wallet balance | Correct (no debit) |
| WR4 | App: notifications | "Withdrawal rejected" notification with reason |

## INVESTMENT

| # | Test step | Expected |
|---|---|---|
| I1 | Open Invest, pick a plan | Plan name, daily rate, duration, min/max shown |
| I2 | Enter amount below plan minimum | Blocked with the plan's minimum message |
| I3 | Enter amount above plan maximum (if configured) | Blocked with the plan's maximum message |
| I4 | Invest a valid amount | Wallet decreases immediately by the amount (one debit entry) |
| I5 | App: investments screen | Investment listed as active with start/end dates |
| I6 | Admin completes the investment | Return credited exactly once |
| I7 | Verify the math on paper | e.g. 100 at 1%/day for 30 days → 130.00 credited; balance matches |
| I8 | App: ledger + notifications | One `profit` entry, "Investment completed" notification |

## SECURITY (device)

| # | Test step | Expected |
|---|---|---|
| S1 | Sign in as a normal user, open `admin.…` URL | Blocked (login page / FORBIDDEN), no admin data |
| S2 | Use a second user account | Second user sees no deposits/withdrawals/ledger/notifications from the first |
| S3 | Double-tap approve/reject quickly (admin) | Second action fails — status transition happens exactly once |
| S4 | Attempt withdrawal > balance via a crafted request (e.g. edited request) | Server rejects: "Insufficient balance" |
| S5 | Deep link directly: `manusprofitnest://oauth/callback?...` with fake params | App handles gracefully (error state), no crash |

---

## Final release steps (after the device run passes)

1. `npx eas-cli@15 build --platform android --profile production` (AAB, auto-incremented versionCode).
2. Set production secrets via EAS env (`EXPO_PUBLIC_API_URL`, OAuth vars) — never in the repo `.env`.
3. Upload the AAB + screenshots to Play Console internal testing first.
4. Fill the Play data-safety form (network, photos access via system picker, notifications permission declared).
5. Run `pnpm test:e2e` on the production API before promoting the release.

Notes: push notifications (`expo-notifications`) are not wired — the POST_NOTIFICATIONS
permission is declared but no prompt will appear; do not claim push support.
