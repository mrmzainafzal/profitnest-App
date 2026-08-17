/**
 * HTTP smoke tests against a RUNNING ProfitNest server (real Express + tRPC).
 *
 *   node dist/index.mjs  (production build, correct env: PORT, DATABASE_URL, JWT_SECRET)
 *   API_URL=http://localhost:3100 DATABASE_URL=... JWT_SECRET=... pnpm tsx tests/http.smoke.ts
 *
 * Requires the seeded DB used by tests/integration.e2e.ts (users 1 & 2).
 *
 * Smoke accounts are created with unique emails per run and remain in the
 * database (run against a scratch/test database, never production).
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

async function mint(userId: number, openId: string, name: string): Promise<string> {
  return new SignJWT({ userId, openId, name })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setExpirationTime(Math.floor(Date.now() / 1000) + 3600)
    .sign(secret);
}

async function rest(
  method: string,
  path: string,
  body?: unknown,
  token?: string,
): Promise<{ status: number; body: any }> {
  const res = await fetch(`${apiUrl}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : {} };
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
  const userToken = await mint(1, "e2e-user", "E2E User");
  const authed = client(userToken);
  const wallet = await authed.wallet.get.query();
  assert.equal(wallet.userId, 1);
  assert.equal(typeof wallet.balance, "string");
  const me = await authed.auth.me.query();
  assert.equal(me?.openId, "e2e-user");

  const adminToken = await mint(2, "e2e-admin", "E2E Admin");
  const asAdmin = client(adminToken);
  const stats = await asAdmin.admin.users.stats.query();
  assert.ok(stats.totalUsers >= 3);
});

test("REST /api/auth/me resolves the bearer token", async () => {
  const token = await mint(1, "e2e-user", "E2E User");
  const res = await fetch(`${apiUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(res.status, 200);
  const body = (await res.json()) as { user?: { openId?: string } };
  assert.equal(body.user?.openId, "e2e-user");
});

const scratchEmail = `smoke.${Date.now()}@example.com`;
const scratchPassword = "SmokePass123!";

test("REST register -> login -> me -> change-password lifecycle", async () => {
  const registered = await rest("POST", "/api/auth/register", {
    name: "Smoke Tester",
    email: scratchEmail,
    password: scratchPassword,
  });
  assert.equal(registered.status, 201);
  assert.equal(typeof registered.body.token, "string");
  assert.equal(registered.body.user.email, scratchEmail);
  assert.equal(registered.body.user.role, "user");
  const registerToken = registered.body.token as string;

  const me = await rest("GET", "/api/auth/me", undefined, registerToken);
  assert.equal(me.status, 200);
  assert.equal(me.body.user.email, scratchEmail);

  const wrongPw = await rest("POST", "/api/auth/login", {
    email: scratchEmail,
    password: "WrongPass123!",
  });
  assert.equal(wrongPw.status, 401);

  const loggedIn = await rest("POST", "/api/auth/login", {
    email: scratchEmail.toUpperCase(),
    password: scratchPassword,
  });
  assert.equal(loggedIn.status, 200);
  assert.equal(typeof loggedIn.body.token, "string");
  const loginToken = loggedIn.body.token as string;

  const changed = await rest("POST", "/api/auth/change-password", {
    currentPassword: scratchPassword,
    newPassword: "FreshPass456!",
  }, loginToken);
  assert.equal(changed.status, 200);

  const oldPw = await rest("POST", "/api/auth/login", {
    email: scratchEmail,
    password: scratchPassword,
  });
  assert.equal(oldPw.status, 401);

  const newPw = await rest("POST", "/api/auth/login", {
    email: scratchEmail,
    password: "FreshPass456!",
  });
  assert.equal(newPw.status, 200);
});

test("REST auth rejects invalid and duplicate input", async () => {
  const badRegistration = await rest("POST", "/api/auth/register", {
    email: "not-an-email",
    password: scratchPassword,
  });
  assert.equal(badRegistration.status, 400);

  const shortPassword = await rest("POST", "/api/auth/register", {
    email: "short.pw@example.com",
    password: "short",
  });
  assert.equal(shortPassword.status, 400);

  const duplicate = await rest("POST", "/api/auth/register", {
    email: scratchEmail,
    password: "AnotherPass123!",
  });
  assert.equal(duplicate.status, 409);

  const anonymousMe = await rest("GET", "/api/auth/me");
  assert.equal(anonymousMe.status, 401);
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