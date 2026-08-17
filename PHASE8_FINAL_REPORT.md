# Phase 8 — Real Device Testing Preparation & Release Candidate

**Objective:** Turn the Phase 7-ready implementation into a release candidate: audit the
Expo/EAS configuration, fix only genuine release blockers, provide an exact manual test
checklist for a physical device, and report readiness truthfully.

## Config audit (inspected)

| Item | Value / status |
|---|---|
| `app.config.ts` | `name: ProfitNest`, `slug: profitnest`, `version: 1.0.0`, portrait, `newArchEnabled`, React Compiler, typed routes |
| Android package | `com.app.profitnest` (each dot-segment starts with a letter — valid) |
| Deep-link scheme | `manusprofitnest` (computed identically in `app.config.ts` and `constants/oauth.ts` from the same bundle id — consistent) |
| Intent filter | `manusprofitnest://*` VIEW, BROWSABLE+DEFAULT — OAuth callback route `oauth/callback` registered in the Stack |
| OAuth callback | Native: `Linking.createURL("/oauth/callback", { scheme: "manusprofitnest" })`; web: `{apiBase}/api/oauth/callback` |
| Icons | `icon.png`, adaptive `android-icon-{foreground,background,monochrome}.png` — all present |
| Splash | `splash-icon.png` + expo-splash-screen plugin (light/dark) — present |
| Permissions | `POST_NOTIFICATIONS` only. Proof upload uses `launchImageLibraryAsync` (system photo picker — no camera/photo permission required) |
| `eas.json` | `development` (dev client), `preview` (internal APK), `production` (app-bundle + `autoIncrement: true` for versionCode), `submit.production` defined |
| `EXPO_PUBLIC_API_URL` | Read at bundle time by `constants/oauth.ts` (`EXPO_PUBLIC_API_BASE_URL` legacy fallback); loaded from `.env`/system by `scripts/load-env.js`; on EAS it must come from EAS env/secrets (documented in checklist) |
| minSdk / archs | 24, `armeabi-v7a` + `arm64-v8a` (excludes x86_64 emulators — fine for real devices) |
| `assets` | No missing references; template leftovers (`react-logo*`) unreferenced and harmless |

## Fixes made (only genuine release-candidate items)

1. **Dependency alignment with the installed Expo SDK** — `expo-doctor` failed 1/18 checks.
   Aligned 8 packages to their SDK 54 expected **patch** versions via `pnpm add`
   (expo `54.0.29 → 54.0.36`, expo-router `6.0.19 → 6.0.24`, expo-constants, expo-font,
   expo-linking, expo-notifications, expo-splash-screen, expo-web-browser). No React Native /
   major-version changes. Full regression re-run below (all green).
2. **`expo.install.exclude`** in `package.json` for `@react-navigation/bottom-tabs` and
   `@react-navigation/native`: the installed versions are **newer** than the SDK minimum and
   satisfy its ranges; downgrading them would be unnecessary risk. This is the documented
   mechanism to acknowledge the intentional deviation — `expo-doctor` now passes 18/18.

Not changed (correct as-is): bundle id, scheme, icons, splash, permissions list, eas.json
profiles, version. No Expo/RN major upgrades performed.

## Tooling verification

| Command | Result |
|---|---|
| `npx expo config --type public` | PASS — resolves `com.app.profitnest`, scheme `manusprofitnest`, adaptive icons, splash, intent filter |
| `npx expo-doctor` | **18/18 PASS** (after the alignment above) |
| `eas --version` | FAIL — **EAS CLI is not installed** on this machine |
| `npx eas-cli@15 --version` | PASS — eas-cli/15.0.15 runs via npx (Node 24-compatible version; `@latest` fails to load on this Node) |
| `eas project:info` | NOT VERIFIED — requires an EAS account login and a linked project; no credentials exist here, so it was not run. **EAS builds are therefore NOT verified** |
| `npx expo export --platform android` | PASS — Hermes production bundle `entry-…hbc` (4.7 MB) builds cleanly |

No `eas submit`, no Play submission, no deployment, no DB reset or destructive migration was run.

## Release smoke test

`pnpm test:prod-smoke` already serves as the safe release smoke suite (9 read-only checks
against a running production build: health, public procedures, unauthenticated rejection,
bearer resolution, read-only wallet/ledger/list access, admin denial). Re-verified this phase:
**9/9 PASS**. No additional smoke suite was added — a duplicate would add no coverage.

## Verification matrix (this phase, after the dependency alignment)

| Check | Result |
|---|---|
| `pnpm check` (tsc) | PASS |
| `pnpm lint` (expo eslint) | PASS |
| `pnpm build` (server esbuild) | PASS |
| `pnpm test` (vitest) | 12/12 PASS |
| `pnpm test:e2e` (live MariaDB) | **61/61 PASS** |
| `pnpm test:smoke` (HTTP) | 5/5 PASS |
| `pnpm test:prod-smoke` | 9/9 PASS |
| `admin pnpm build` (tsc + vite) | PASS (unchanged this phase) |
| `npx expo-doctor` | 18/18 PASS |
| `npx expo export --platform android` | PASS |

## Readiness by requirement class

**A. Verified locally — YES.**
Full server/admin/mobile-code verification above (unit, integration, HTTP smokes,
production smokes, typecheck, lint, both builds).

**B. Verified with build tools — YES (config & bundle).**
`expo config` resolves cleanly; Hermes Android bundle exports; expo-doctor 18/18.
**EAS cloud builds are NOT verified** — the CLI is not installed and there is no EAS
account/project login on this machine.

**C. Requires physical Android device — NOT VERIFIED (by design).**
No physical-device test was performed in this phase. `REAL_DEVICE_RELEASE_CHECKLIST.md`
contains the exact manual tests (AUTH, DEPOSIT, REJECTION, WITHDRAWAL, WITHDRAWAL
REJECTION, INVESTMENT, SECURITY — including account title/number/IBAN verification,
proof upload, single-credit/debit assertions, deep-link tampering). The app must not be
considered device-verified until those rows are executed on a real phone.

**D. Requires real backend/domain — NOT VERIFIED (no invented credentials).**
Requires a real HTTPS domain, real OAuth server values (`EXPO_PUBLIC_OAUTH_PORTAL_URL`,
`EXPO_PUBLIC_OAUTH_SERVER_URL`, `EXPO_PUBLIC_APP_ID`), real MySQL/MariaDB host, and
Forge storage values for the proof flow. None of these are invented here; the production
`.env` template (`EXPO_PUBLIC_API_URL` etc.) documents exactly which values are needed.

**E. Requires Play Console — NOT VERIFIED (no invented credentials).**
Not done: Play developer account, app signing keys, store listing, privacy policy,
data-safety form, screenshots, internal-testing upload. The production AAB
(`eas-cli@15 build --profile production`) is the first Play-Console-facing artifact.

## Status matrix

| Status item | Value |
|---|---|
| RELEASE CONFIG | **READY** (config audited; expo-doctor 18/18; bundle exports) |
| ANDROID BUILD | **NOT READY** (local Hermes bundle verified; EAS cloud build NOT verified — CLI/login absent) |
| REAL DEVICE | **NOT VERIFIED** (checklist ready; no physical device run) |
| ADMIN | **READY** (unchanged, build passes) |
| PAYMENT FLOW | **READY** (61/61 e2e; manual device rows still required) |
| SECURITY | **READY** (Phase 7 hardening; e2e + prod-smoke green) |
| PLAY STORE | **NOT READY** (Play Console steps outstanding — section E) |

## Honest notes

- `expo-notifications` remains an unused dependency; `POST_NOTIFICATIONS` is declared but
  no push channel exists — the device checklist documents that no prompt will appear.
- `eas project:info`, `eas build`, `eas env` are documented but unexecuted: no EAS account,
  no credentials, no login on this machine.
- The checklist (`REAL_DEVICE_RELEASE_CHECKLIST.md`) is the gating artifact between
  "release candidate" and "released".
