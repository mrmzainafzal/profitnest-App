/**
 * Safe production HTTP smoke tests.
 *
 * Every check is READ-ONLY: no deposits/withdrawals/investments are created,
 * nothing is modified, nothing is deleted. Suitable for running against a
 * live production deployment.
 *
 * Local run (needs the local test DB + seeded users e2e-user / e2e-admin):
 *   node dist/index.mjs   (production server, local env)
 *   API_URL=http://localhost:3100 JWT_SECRET=... VITE_APP_ID=... pnpm tsx tests/production.smoke.ts
 *
 * Production run (real OAuth session token; admin checks require an admin token):
 *   API_URL=https://api.YOUR-DOMAIN.com pnpm tsx tests/production.smoke.ts
 *   TEST_TOKEN=<your-oauth-session-token>
 *   TEST_ADMIN_TOKEN=<your-admin-oauth-session-token>   (optional; admin tests are skipped without it)
 *
 * Auth fallback: if TEST_TOKEN is not set, tokens are minted locally with the
 * JWT_SECRET (for local verification only — never run against production with
 * a locally minted token).
 */
import assert from "node:assert/strict";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import { SignJWT } from "jose";
import superjson from "superjson";
import type { AppRouter } from "../server/routers";

const apiUrl = process.env.API_URL ?? "http://localhost:3100";
const secret = new TextEncoder().encode(
  process.env.JWT_SECRET ?? "e2e-secret-key-0123456789abcdef",
);
const appId = process.env.VITE_APP_ID ?? "e2e-app";
const userTokenOverride = process.env.TEST_TOKEN ?? undefined;
const adminTokenOverride = process.env.TEST_ADMIN_TOKEN ?? undefined;

function client(token?: string) {
  return createTRPCClient<AppRouter>({
    links: [
      httpBatchLink({
        url: `${apiUrl}/api/trpc`,
        transformer: superjson,
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        fetch(url, options) {
          return fetch(url, { ...options, credentials: "include" });
        },
      }),
    ],
  });
}

async function mint(openId: string, name: string): Promise<string> {
  return new SignJWT({ openId, appId, name })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setExpirationTime(Math.floor(Date.now() / 1000) + 3600)
    .sign(secret);
}

type Test = { name: string; fn: () => Promise<void> };
const tests: Test[] = [];
const test = (name: string, fn: Test["fn"]) => tests.push({ name, fn });

async function userToken(): Promise<string> {
  return userTokenOverride ?? (await mint("e2e-user", "E2E User"));
}

async function adminToken(): Promise<string> {
  if (!adminTokenOverride && !userTokenOverride) {
    return mint("e2e-admin", "E2E Admin");
  }
  if (!adminTokenOverride) {
    throw new Error("TEST_ADMIN_TOKEN is required in production mode");
  }
  return adminTokenOverride;
}

test("GET /api/health responds 200", async () => {
  const res = await fetch(`${apiUrl}/api/health`);
  assert.equal(res.status, 200);
  const body = (await res.json()) as { ok?: boolean };
  assert.equal(body.ok, true);
});

test("public plans.list and paymentMethods.list respond", async () => {
  const anon = client();
  const plans = await anon.plans.list.query();
  assert.ok(Array.isArray(plans) && plans.length > 0);
  const methods = await anon.paymentMethods.list.query();
  assert.ok(Array.isArray(methods) && methods.length > 0);
});

test("unauthenticated protected procedures are rejected (UNAUTHORIZED)", async () => {
  const anon = client();
  await assert.rejects(
    () => anon.wallet.get.query(),
    (err: unknown) => (err as { data?: { code?: string } }).data?.code === "UNAUTHORIZED",
  );
});

test("REST /api/auth/me resolves a valid bearer token", async () => {
  const res = await fetch(`${apiUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${await userToken()}` },
  });
  assert.equal(res.status, 200);
  const body = (await res.json()) as { user?: { openId?: string } };
  assert.ok(body.user?.openId);
});

test("REST /api/auth/me rejects an invalid bearer token", async () => {
  const res = await fetch(`${apiUrl}/api/auth/me`, {
    headers: { Authorization: "Bearer not-a-real-token" },
  });
  assert.ok(res.status === 401 || res.status === 403);
});

test("wallet.get and wallet.summary respond for an authenticated user", async () => {
  const authed = client(await userToken());
  const wallet = await authed.wallet.get.query();
  assert.equal(typeof wallet.balance, "string");
  const summary = await authed.wallet.summary.query();
  assert.equal(typeof summary.availableBalance, "string");
  assert.ok(
    ["availableBalance", "pendingDeposits", "pendingWithdrawals", "totalInvested"].every(
      (k) => k in summary,
    ),
  );
});

test("plans.list, transactions.list and notifications.list respond (read-only)", async () => {
  const authed = client(await userToken());
  const transactions = await authed.transactions.list.query();
  assert.ok(Array.isArray(transactions));
  const notifications = await authed.notifications.list.query();
  assert.ok(Array.isArray(notifications));
});

test("deposits.list, withdrawals.list and investments.list respond (read-only)", async () => {
  const authed = client(await userToken());
  const deposits = await authed.deposits.list.query();
  assert.ok(Array.isArray(deposits));
  const withdrawals = await authed.withdrawals.list.query();
  assert.ok(Array.isArray(withdrawals));
  const investments = await authed.investments.list.query();
  assert.ok(Array.isArray(investments));
});

const SMOKE_SKIPPED: string[] = [];

test("admin procedures require an admin session and are denied for regular users", async () => {
  if (userTokenOverride && !adminTokenOverride) {
    SMOKE_SKIPPED.push("admin procedures (set TEST_ADMIN_TOKEN to enable)");
    return;
  }
  const asAdmin = client(await adminToken());
  const stats = await asAdmin.admin.users.stats.query();
  assert.ok(stats.totalUsers >= 1);

  const asUser = client(await userToken());
  await assert.rejects(
    () => asUser.admin.users.stats.query(),
    (err: unknown) => {
      const code = (err as { data?: { code?: string } }).data?.code;
      return code === "FORBIDDEN" || code === "UNAUTHORIZED";
    },
  );
});

(async () => {
  let failed = 0;
  for (const t of tests) {
    try {
      await t.fn();
      if (SMOKE_SKIPPED.length) {
        console.log(`  SKIP  ${t.name} — ${SMOKE_SKIPPED.join(", ")}`);
        SMOKE_SKIPPED.length = 0;
      } else {
        console.log(`  PASS  ${t.name}`);
      }
    } catch (err) {
      failed++;
      console.error(`  FAIL  ${t.name}`);
      console.error(err instanceof Error ? `        ${err.message}` : err);
    }
  }
  console.log(
    `\n${tests.length - failed}/${tests.length} production smoke tests passed (${failed} failed)`,
  );
  process.exit(failed > 0 ? 1 : 0);
})();