# ProfitNest — Real Device Test Checklist

Local testing only. Backend stays on your PC; the phone connects over the same Wi-Fi (or the optional Cloudflare Tunnel for internet testing).

## Prerequisites

- [ ] MariaDB container running: `docker start profitnest-db` (or your local MariaDB service)
- [ ] Migrations applied and seed/base data present (see DEPLOYMENT_CHECKLIST.md steps A–B)
- [ ] Node.js ≥ 20 + pnpm installed

---

## 1. Start MySQL/MariaDB

```powershell
docker start profitnest-db
docker exec profitnest-db mariadb -uprofitnest -pprofitnest profitnest -e "SELECT 1"
```

Expected: `1` printed. If the DB was rebuilt, re-run `pnpm exec drizzle-kit migrate` with `DATABASE_URL` set, then load base seed data (without test-only rows if this is the "real" local data).

## 2. Start backend (production mode)

```powershell
pnpm build
$env:NODE_ENV = "production"
$env:PORT = "3000"
$env:DATABASE_URL = "mysql://profitnest:profitnest@127.0.0.1:3306/profitnest"
$env:JWT_SECRET = "a-long-random-test-secret"
node dist/index.mjs
```

Expected: `[api] production server listening on 0.0.0.0:3000` and `[database] Connection verified (SELECT 1 OK)`.

## 3. Find the PC LAN IP (Windows)

```powershell
ipconfig
```
- Look at the active adapter (Ethernet or Wi-Fi).
- Find **IPv4 Address**, e.g. `192.168.1.100`.
- The phone must be on the SAME Wi-Fi network.
- Verify reachability later from the phone's browser: `http://<LAN-IP>:3000/api/health` → JSON `{"ok":true,...}`.

## 4. Allow the port through Windows Firewall (one-time, temporary)

Run **as Administrator** (safe dev-only rule, remove after testing):

```powershell
New-NetFirewallRule -DisplayName "ProfitNest dev 3000" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private
```
Remove later:
```powershell
Remove-NetFirewallRule -DisplayName "ProfitNest dev 3000"
```
⚠️ This is a development convenience — do not keep it open on Public profiles.

## 5. Set EXPO_PUBLIC_API_URL to the PC LAN IP

In `.env` (local dev file, never commit):

```env
EXPO_PUBLIC_API_URL=http://192.168.1.100:3000
```

The app reads this at bundle time. Any `EXPO_PUBLIC_API_URL` value the app sees must be the only base URL (production builds use `https://profitnest-app-3oq3.onrender.com` via `eas env:set` — never the LAN IP).

## 6. Start Expo

```powershell
npx expo start --lan
```

Expected: QR code + `Metro waiting on exp://192.168.1.100:8081`.

## 7. Install/run on Android phone

- Install **Expo Go** from the Play Store (dev testing; a full dev client/EAS build works too).
- The phone and PC must be on the same Wi-Fi.
- Scan the QR code with the Android camera app (or Expo Go's scanner).
- Expected: app opens, splash screen shows, then either the logged-in Home screen or the login screen.

**Android cleartext note:** Expo Go dev client permits `http://` LAN traffic. A standalone release APK would NOT — that’s intended (production must use HTTPS; that’s enforced per Phase 2A).

## 8. Login

- On first launch (no session) the AuthGate login screen shows. Tap "Create account" to register: name (optional), email, password (min 8 chars) → lands on the tab home (auth is in-app email/password, no browser/deep-link involved).
- Expected: register succeeds, profile shows the name/email, wallet loads from the server.
- Sign out and back in with the same credentials → `POST /api/auth/login` returns a session; home loads again.
- Wrong password → inline error, no session created.

## 9. Home

- Expected: hero shows AVAILABLE BALANCE from `wallet.summary` (server value), summary grid (pending/invested/earnings/referral), quick actions, notification banner with unread badge, recent 5 ledger rows.
- Pull down → RefreshControl spins; values reload from the API.

## 10. Plans

- Expected: plans from `plans.list` (Starter/Growth/Wealth with min/max/rate/duration); empty/error states if the server is off.

## 11. Plan details

- Expected: plan specifics from the plan selected; amount field; validation messages for empty/invalid/out-of-range amounts; "Invest" triggers the confirm step.

## 12. Investment

- Expected: confirm step shows amount + plan; submitting debits the wallet **server-side** (balance on the success screen comes from API, not local math); success screen appears; Investments tab lists the new record; ledger shows an `investment` entry; Home/Wallet balances decreased.

## 13. Wallet

- Expected: server balance, pending-deposit/withdrawal pills after a submit, deposit/withdraw actions, recent ledger.

## 14. Deposit

- Expected: payment methods loaded from the backend (`paymentMethods.list`); amount validated; submit creates a **pending** deposit only — the wallet balance must NOT change on submit; admin approval later credits wallet + writes ledger + notification; reject leaves wallet untouched.

## 15. Withdrawal

- Expected: amount cannot exceed available balance (client + server check); pending state; balance only changes after admin approval (debit); rejection leaves wallet unchanged; ledger gets one `withdrawal` entry on approval only.

## 16. Transactions

- Expected: ledger rows typed (deposit/profit/referral/adjustment/withdrawal/investment), amounts signed +/−, "balance after" per row, dates formatted; detail tap opens the entry via `transactions.byId` (works even beyond the newest 100).

## 17. Notifications

- Expected: list from backend, unread badge on Home, "Mark all read" flips isRead and the badge goes away, pull-to-refresh works.

## 18. Referrals

- Expected: referral earnings (server-computed from ledger) shown; list stays "No referral history yet" — no fake commission data (rewards require server-side referral tracking, not built yet).

## 19. Profile

- Expected: name/email/login method/last sign-in/role from `auth.me`, available balance from server, pending indicator while loading, error state with Retry if the API is down.

## 20. Logout → Login again

- Expected: Sign out clears the SecureStore token AND wipes every cached query (`queryClient.clear()`) so no previous account data can flash for the next user; AuthGate shows login; re-login restores the same account state from the server.

## 21. App after backend restart

- Kill the backend (`Ctrl+C`), restart it (step 2), pull-to-refresh in the app.
- Expected: queries fail briefly but survive with retry once; no crash, no frozen UI. If the session token is still valid, the app just works again.

## 22. Invalid/expired session

- Sign out, then manually replace the SecureStore token with garbage (or wait out token expiry).
- Expected: `auth.me`/first protected query rejects (401/403), AuthGate returns to the login screen; the app does not render account data.

## 23. Another phone on the same Wi-Fi

- Repeat steps 5–7 on the second phone (`EXPO_PUBLIC_API_URL` was baked into the bundle in step 5 — both devices use the same LAN IP).
- Expected: identical behavior; both phones see their own accounts (user isolation is server-enforced and covered by E2E).

---

## After the checklist

- [ ] Record anything unexpected in PHASE3_FINAL_REPORT.md (bug → steps to reproduce).
- [ ] Remove the temporary firewall rule (step 4) when LAN tests finish.