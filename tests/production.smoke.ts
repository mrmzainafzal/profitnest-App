/**
 * Safe production HTTP smoke tests.
 *
 * Every check is READ-ONLY: no deposits/withdrawals/investments are created,
 * nothing is modified, nothing is deleted. Suitable for running against a
 * live production deployment. (The single auth lifecycle check registers a
 * scratch account — only run it against a scratch database, not production.)
 *
 * Local run (needs the local test DB + seeded users e2e-user / e2e-admin):
 *   node dist/index.mjs   (production server, local env)
 *   API_URL=http://localhost:3100 JWT_SECRET=... pnpm tsx tests/production.smoke.ts
 *
 * Production run (real session; admin checks require an admin session):
 *   API_URL=https://profitnest-app-3oq3.onrender.com pnpm tsx tests/production.smoke.ts
 *   TEST_EMAIL=<account-email> TEST_PASSWORD=<account-password>
 *   TEST_ADMIN_EMAIL=<admin-email> TEST_ADMIN_PASSWORD=<admin-password>
 *     (admin tests are skipped when the admin credentials are not provided)
 *
 * Auth fallback: without credentials, tokens are minted locally with the
 * JWT_SECRET (for local verification only — never run against production
 * with a locally minted token).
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
const overrides = {
  email: process.env.TEST_EMAIL,
  password: process.env.TEST_PASSWORD,
  adminEmail: process.env.TEST_ADMIN_EMAIL,
  adminPassword: process.env.TEST_ADMIN_PASSWORD,
};
const hasUserOverride = Boolean(overrides.email && overrides.password);
const hasAdminOverride = Boolean(overrides.adminEmail && overrides.adminPassword);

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

async function mint(userId: number, openId: string, name: string): Promise<string> {
  return new SignJWT({ userId, openId, name })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setExpirationTime(Math.floor(Date.now() / 1000) + 3600)
    .sign(secret);
}

async function login(email: string, password: string): Promise<string> {
  const res = await fetch(`${apiUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const body = (await res.json().catch(() => ({}))) as { token?: string; error?: string };
  if (!res.ok || !body.token) {
    throw new Error(body.error ?? `Login failed (${res.status})`);
  }
  return body.token;
}

type Test = { name: string; fn: () => Promise<void> };
const tests: Test[] = [];
const test = (name: string, fn: Test["fn"]) => tests.push({ name, fn });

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
  const token = hasUserOverride
    ? await login(overrides.email!, overrides.password!)
    : await mint(1, "e2e-user", "E2E User");
  const res = await fetch(`${apiUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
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
  const token = hasUserOverride
    ? await login(overrides.email!, overrides.password!)
    : await mint(1, "e2e-user", "E2E User");
  const authed = client(token);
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
  const token = hasUserOverride
    ? await login(overrides.email!, overrides.password!)
    : await mint(1, "e2e-user", "E2E User");
  const authed = client(token);
  const transactions = await authed.transactions.list.query();
  assert.ok(Array.isArray(transactions));
  const notifications = await authed.notifications.list.query();
  assert.ok(Array.isArray(notifications));
});

test("deposits.list, withdrawals.list and investments.list respond (read-only)", async () => {
  const token = hasUserOverride
    ? await login(overrides.email!, overrides.password!)
    : await mint(1, "e2e-user", "E2E User");
  const authed = client(token);
  const deposits = await authed.deposits.list.query();
  assert.ok(Array.isArray(deposits));
  const withdrawals = await authed.withdrawals.list.query();
  assert.ok(Array.isArray(withdrawals));
  const investments = await authed.investments.list.query();
  assert.ok(Array.isArray(investments));
});

test("REST login rejects wrong credentials", async () => {
  const res = await fetch(`${apiUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: hasUserOverride ? overrides.email : "e2e.user@example.com", password: "Definitely-Wrong-123" }),
  });
  assert.equal(res.status, 401);
});

const SMOKE_SKIPPED: string[] = [];

test("admin procedures require an admin session and are denied for regular users", async () => {
  let adminToken: string;
  if (hasAdminOverride) {
    adminToken = await login(overrides.adminEmail!, overrides.adminPassword!);
  } else if (hasUserOverride) {
    SMOKE_SKIPPED.push("admin procedures (set TEST_ADMIN_EMAIL/TEST_ADMIN_PASSWORD to enable)");
    return;
  } else {
    adminToken = await mint(2, "e2e-admin", "E2E Admin");
  }
  const asAdmin = client(adminToken);
  const stats = await asAdmin.admin.users.stats.query();
  assert.ok(stats.totalUsers >= 1);

  const userToken = hasUserOverride
    ? await login(overrides.email!, overrides.password!)
    : await mint(1, "e2e-user", "E2E User");
  const asUser = client(userToken);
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