/**
 * HTTP smoke tests against a RUNNING ProfitNest server (real Express + tRPC).
 *
 *   node dist/index.mjs  (production build, correct env: PORT, DATABASE_URL, JWT_SECRET, VITE_APP_ID)
 *   API_URL=http://localhost:3100 DATABASE_URL=... JWT_SECRET=... VITE_APP_ID=... pnpm tsx tests/http.smoke.ts
 *
 * Requires the seeded DB used by tests/integration.e2e.ts (users 1 & 2).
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

function client(token?: string) {
  return createTRPCClient<AppRouter>({
    links: [
      httpBatchLink({
        url: `${apiUrl}/api/trpc`,
        transformer: superjson,
        headers: token ? { Authorization: `Bearer ${token}` } : {},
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

test("GET /api/health responds 200", async () => {
  const res = await fetch(`${apiUrl}/api/health`);
  assert.equal(res.status, 200);
});

test("public tRPC procedures work over HTTP", async () => {
  const pub = client();
  const plans = await pub.plans.list.query();
  assert.equal(plans.length, 3);
  const methods = await pub.paymentMethods.list.query();
  assert.equal(methods.length, 4);
  const health = await pub.system.health.query({ timestamp: Date.now() });
  assert.deepEqual(health, { ok: true });
});

test("Bearer sessions authenticate real HTTP requests", async () => {
  const userToken = await mint("e2e-user", "E2E User");
  const authed = client(userToken);
  const wallet = await authed.wallet.get.query();
  assert.equal(wallet.userId, 1);
  assert.equal(typeof wallet.balance, "string");
  const me = await authed.auth.me.query();
  assert.equal(me?.openId, "e2e-user");

  const adminToken = await mint("e2e-admin", "E2E Admin");
  const asAdmin = client(adminToken);
  const stats = await asAdmin.admin.users.stats.query();
  assert.ok(stats.totalUsers >= 3);
});

test("REST /api/auth/me resolves the bearer token", async () => {
  const token = await mint("e2e-user", "E2E User");
  const res = await fetch(`${apiUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(res.status, 200);
  const body = (await res.json()) as { user?: { openId?: string } };
  assert.equal(body.user?.openId, "e2e-user");
});

test("invalid sessions are rejected", async () => {
  const res = await fetch(`${apiUrl}/api/auth/me`, {
    headers: { Authorization: "Bearer not-a-real-token" },
  });
  assert.ok(res.status === 401 || res.status === 403);
  const unauthenticated = client();
  await assert.rejects(
    () => unauthenticated.wallet.get.query(),
    (err: unknown) => (err as { data?: { code?: string } }).data?.code === "UNAUTHORIZED",
  );
});

(async () => {
  let failed = 0;
  for (const t of tests) {
    try {
      await t.fn();
      console.log(`  PASS  ${t.name}`);
    } catch (err) {
      failed++;
      console.error(`  FAIL  ${t.name}`);
      console.error(err instanceof Error ? `        ${err.message}` : err);
    }
  }
  console.log(`\n${tests.length - failed}/${tests.length} HTTP smoke tests passed (${failed} failed)`);
  process.exit(failed > 0 ? 1 : 0);
})();