/**
 * ProfitNest end-to-end integration tests against a LIVE MySQL/MariaDB.
 *
 * Run with a working DATABASE_URL:
 *   DATABASE_URL=mysql://user:pass@host:3306/db pnpm tsx tests/integration.e2e.ts
 *
 * The database must be migrated and seeded (tests/seed.sql) with user ids:
 *   id=1 openId=e2e-user  (role user)
 *   id=2 openId=e2e-admin (role admin)
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import { appRouter } from "../server/routers";
import { getDb } from "../server/db";
import { canAccessProofKey } from "../server/features";
import type { TrpcContext } from "../server/_core/context";

const dbUrl = process.env.DATABASE_URL;
if (!dbUrl) {
  console.error("SKIP: DATABASE_URL is not set. Start a MariaDB and run drizzle-kit migrate + tests/seed.sql first.");
  process.exit(0);
}

/**
 * The suite asserts on auto-increment ids (deposit 1..2, withdrawal 1..3, investment 1),
 * so it must start from a pristine financial state. Users/plans/methods come from tests/seed.sql.
 */
async function wipeFinancialTables() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const tables = [
    "walletTransactions",
    "deposits",
    "withdrawals",
    "investments",
    "notifications",
    "wallets",
  ];
  for (const table of tables) {
    await db.execute(sql.raw(`DELETE FROM \`${table}\``));
    await db.execute(sql.raw(`ALTER TABLE \`${table}\` AUTO_INCREMENT = 1`));
  }
  // Remove catalog rows created by the admin tests of a previous run so the
  // suite stays idempotent (seeded rows are never touched).
  await db.execute(sql.raw("DELETE FROM `investmentPlans` WHERE `name` LIKE 'E2E%'"));
  await db.execute(sql.raw("DELETE FROM `paymentMethods` WHERE `name` LIKE 'E2E%'"));
  await db.execute(sql.raw("ALTER TABLE `investmentPlans` AUTO_INCREMENT = 1"));
  await db.execute(sql.raw("ALTER TABLE `paymentMethods` AUTO_INCREMENT = 1"));
}

type User = NonNullable<TrpcContext["user"]>;

const baseUser: User = {
  id: 1,
  openId: "e2e-user",
  name: "E2E User",
  email: "e2e.user@example.com",
  emailVerified: true,
  passwordHash: "hash-placeholder",
  loginMethod: "password",
  role: "user",
  createdAt: new Date(),
  updatedAt: new Date(),
  lastSignedIn: new Date(),
};

const adminUser: User = {
  id: 2,
  openId: "e2e-admin",
  name: "E2E Admin",
  email: "e2e.admin@example.com",
  emailVerified: true,
  passwordHash: "hash-placeholder",
  loginMethod: "password",
  role: "admin",
  createdAt: new Date(),
  updatedAt: new Date(),
  lastSignedIn: new Date(),
};

const clearedCookies: Array<{ name: string; options: unknown }> = [];
function makeCtx(user: User): TrpcContext {
  return {
    user,
    clientIp: "127.0.0.1",
    req: { protocol: "https", hostname: "localhost", headers: {} } as TrpcContext["req"],
    res: {
      clearCookie: (name: string, options: unknown) => {
        clearedCookies.push({ name, options });
      },
    } as TrpcContext["res"],
  };
}

const user = appRouter.createCaller(makeCtx(baseUser));
const admin = appRouter.createCaller(makeCtx(adminUser));
// The `admin` router is nested one level below the caller, mirroring the app router.
const adminApi = admin.admin;

// A second user verifies data isolation between accounts.
const otherUser = appRouter.createCaller(makeCtx({ ...baseUser, id: 3, openId: "e2e-user-2" }));

type Test = { name: string; fn: () => Promise<void> | void };
const tests: Test[] = [];
const test = (name: string, fn: Test["fn"]) => tests.push({ name, fn });

test("system.health responds ok", async () => {
  const health = await user.system.health({ timestamp: Date.now() });
  assert.deepEqual(health, { ok: true });
});

test("auth.me returns the authenticated user", async () => {
  const me = await user.auth.me();
  assert.equal(me?.id, 1);
  assert.equal(me?.openId, "e2e-user");
});

test("plans.list returns all seeded active plans", async () => {
  const plans = await user.plans.list({ activeOnly: true });
  assert.equal(plans.length, 3);
  const starter = plans.find((p) => p.name === "Starter");
  assert.ok(starter);
  assert.equal(starter.minAmount, "100.00");
  assert.equal(starter.maxAmount, "1000.00");
  assert.equal(starter.dailyRate, "1.0000");
  assert.equal(starter.durationDays, 30);
});

test("plans.list returns inactive plans when requested", async () => {
  const plans = await user.plans.list({ activeOnly: false });
  assert.equal(plans.length, 3);
});

test("paymentMethods.list exposes the active payment methods (public)", async () => {
  const methods = await user.paymentMethods.list({ activeOnly: true });
  assert.equal(methods.length, 4);
  assert.ok(methods.find((m) => m.name === "JazzCash"));
  assert.ok(methods.find((m) => m.name === "USDT (TRC20)"));
  assert.ok(methods.every((m) => m.isActive));
});

test("wallet.get lazily creates the user wallet at 0.00", async () => {
  const wallet = await user.wallet.get();
  assert.equal(wallet.userId, 1);
  assert.equal(wallet.balance, "0.00");
  assert.equal(wallet.currency, "USD");
});

test("wallet.summary starts at zero for a fresh user", async () => {
  const summary = await user.wallet.summary();
  assert.deepEqual(summary, {
    availableBalance: "0.00",
    currency: "USD",
    pendingDeposits: "0.00",
    pendingWithdrawals: "0.00",
    totalInvested: "0.00",
    activeInvestments: 0,
    totalEarnings: "0.00",
    referralEarnings: "0.00",
  });
});

test("deposits.create submits a pending deposit", async () => {
  const deposit = await user.deposits.create({
    amount: 250,
    paymentMethodId: 2,
    transactionId: "E2E-DEP-1",
    reference: "E2E-DEP-1",
  });
  assert.equal(deposit.status, "pending");
  assert.equal(deposit.amount, "250.00");
  assert.equal(deposit.transactionId, "E2E-DEP-1");
  assert.equal(deposit.reference, "E2E-DEP-1");
  assert.equal(deposit.methodName, "JazzCash");
  const list = await user.deposits.list();
  assert.equal(list.length, 1);
});

test("admin.deposits.listPending includes the new deposit", async () => {
  const pending = await adminApi.deposits.listPending();
  assert.equal(pending.length, 1);
  assert.equal(pending[0]?.reference, "E2E-DEP-1");
});

test("admin.deposits.approve credits the wallet and writes the ledger", async () => {
  await adminApi.deposits.approve({ id: 1, note: "Verified" });
  const wallet = await user.wallet.get();
  assert.equal(wallet.balance, "250.00");
  const entries = await user.transactions.list();
  const credit = entries.find((e) => e.type === "deposit");
  assert.ok(credit);
  assert.equal(credit.amount, "250.00");
  assert.equal(credit.balanceAfter, "250.00");
  const notifications = await user.notifications.list();
  assert.ok(notifications.find((n) => n.title === "Deposit approved"));
});

test("wallet.summary reflects the approved deposit", async () => {
  const summary = await user.wallet.summary();
  assert.equal(summary.availableBalance, "250.00");
  assert.equal(summary.pendingDeposits, "0.00");
});

test("non-admin callers are rejected by admin procedures", async () => {
  await assert.rejects(() => user.admin.users.list(), (err: any) => err.code === "FORBIDDEN");
  await assert.rejects(() => user.admin.deposits.listPending(), (err: any) => err.code === "FORBIDDEN");
  await assert.rejects(() => user.admin.paymentMethods.list(), (err: any) => err.code === "FORBIDDEN");
});

test("admin.deposits.reject leaves the wallet unchanged and notifies", async () => {
  await user.deposits.create({
    amount: 50,
    paymentMethodId: 1,
    transactionId: "E2E-REJ-1",
  });
  await adminApi.deposits.reject({ id: 2, note: "Reference mismatch" });
  const wallet = await user.wallet.get();
  assert.equal(wallet.balance, "250.00");
  const rejected = await adminApi.deposits.listAll({ limit: 10, offset: 0 });
  const row = rejected.find((d) => d.transactionId === "E2E-REJ-1");
  assert.ok(row);
  assert.equal(row.status, "rejected");
  assert.equal(row.rejectionReason, "Reference mismatch");
  assert.ok(row.rejectedAt);
  const notifications = await user.notifications.list();
  assert.ok(notifications.find((n) => n.title === "Deposit rejected"));
});

// ---------------- Phase 5: manual deposit / payment proof ----------------

test("deposit submission keeps the wallet untouched and stores proof metadata", async () => {
  const walletBefore = await user.wallet.get();
  const deposit = await user.deposits.create({
    amount: 75,
    paymentMethodId: 2,
    transactionId: "E2E-TX-1",
    senderName: "E2E Sender",
    senderAccountNumber: "0300-E2E-1",
    proofUrl: "/manus-storage/proofs/e2e-1.png",
    proofKey: "proofs/e2e-1.png",
  });
  assert.equal(deposit.status, "pending");
  assert.equal(deposit.proofUrl, "/manus-storage/proofs/e2e-1.png");
  assert.equal(deposit.proofKey, "proofs/e2e-1.png");
  assert.equal(deposit.senderName, "E2E Sender");
  assert.equal(deposit.senderAccountNumber, "0300-E2E-1");
  assert.equal(deposit.methodName, "JazzCash");
  assert.equal((await user.wallet.get()).balance, walletBefore.balance);
  const notifications = await user.notifications.list();
  assert.ok(notifications.find((n) => n.title === "Deposit submitted"));
});

test("duplicate transaction IDs are rejected for the same method", async () => {
  await assert.rejects(
    () =>
      user.deposits.create({
        amount: 76,
        paymentMethodId: 2,
        transactionId: "E2E-TX-1",
      }),
    (err: any) => err.message.includes("already been submitted"),
  );
});

test("the same transaction ID on another payment method is allowed", async () => {
  const deposit = await user.deposits.create({
    amount: 76,
    paymentMethodId: 1,
    transactionId: "E2E-TX-1",
  });
  assert.equal(deposit.status, "pending");
  assert.equal(deposit.methodName, "Bank Transfer");
});

test("invalid deposit submissions are rejected server-side", async () => {
  await assert.rejects(
    () => user.deposits.create({ amount: 0, paymentMethodId: 2, transactionId: "E2E-ZERO" }),
    (err: any) => err.code === "BAD_REQUEST",
  );
  await assert.rejects(
    () => user.deposits.create({ amount: 10, paymentMethodId: 2, transactionId: "   " }),
    (err: any) => err.code === "BAD_REQUEST",
  );
  await assert.rejects(
    () => user.deposits.create({ amount: 10, paymentMethodId: 404040, transactionId: "E2E-NOMETHOD" }),
    (err: any) => err.message === "Selected payment method does not exist",
  );
  const list = await user.deposits.list();
  assert.ok(!list.find((d) => d.transactionId === "E2E-NOMETHOD"));
});

test("admin.deposits.listAll supports filters, search and pending-first ordering", async () => {
  const pending = await adminApi.deposits.listAll({ limit: 50, offset: 0, status: "pending" });
  assert.equal(pending.find((d) => d.transactionId === "E2E-TX-1")?.amount, "75.00");
  const byMethod = await adminApi.deposits.listAll({ limit: 50, offset: 0, paymentMethodId: 1 });
  assert.ok(byMethod.every((d) => d.paymentMethodId === 1));
  const byTx = await adminApi.deposits.listAll({ limit: 50, offset: 0, search: "E2E-TX-1" });
  assert.equal(byTx.length, 2);
  const byUserName = await adminApi.deposits.listAll({ limit: 50, offset: 0, search: "E2E User" });
  assert.equal(byUserName[0]?.userName, "E2E User");
  const byUserId = await adminApi.deposits.listAll({ limit: 50, offset: 0, search: "1" });
  assert.ok(byUserId.every((d) => d.userId === 1));
  const all = await adminApi.deposits.listAll({ limit: 50, offset: 0 });
  assert.ok(all.length > 0);
  assert.equal(all[0].status, "pending");
  assert.equal(all[0].userName, "E2E User");
  const proofRow = all.find((d) => d.proofKey === "proofs/e2e-1.png");
  assert.ok(proofRow);
  assert.equal(proofRow.proofUrl, "/manus-storage/proofs/e2e-1.png");
});

test("proof access: owner and admin can access a proof key; others cannot", async () => {
  assert.ok(await canAccessProofKey(1, "proofs/e2e-1.png"));
  assert.ok(await canAccessProofKey(2, "proofs/e2e-1.png"));
  assert.equal(await canAccessProofKey(3, "proofs/e2e-1.png"), null);
  assert.equal(await canAccessProofKey(1, "proofs/missing.png"), null);
});

test("admin approves a deposit with proof — wallet credited exactly once", async () => {
  const list = await adminApi.deposits.listAll({ limit: 50, offset: 0, search: "E2E-TX-1" });
  const deposit = list.find((d) => d.amount === "75.00");
  assert.ok(deposit);
  await adminApi.deposits.approve({ id: deposit.id });
  const wallet = await user.wallet.get();
  assert.equal(wallet.balance, "325.00");
  const entries = await user.transactions.list();
  const credit = entries.find((e) => e.type === "deposit" && e.amount === "75.00");
  assert.ok(credit);
  assert.equal(credit.balanceAfter, "325.00");
  const confirmed = await adminApi.deposits.listAll({ limit: 50, offset: 0, search: "E2E-TX-1" });
  const row = confirmed.find((d) => d.id === deposit.id)!;
  assert.equal(row.status, "approved");
  assert.ok(row.approvedAt);
  const notifications = await user.notifications.list();
  assert.ok(notifications.find((n) => n.title === "Deposit approved"));
});

test("admin.deposits.reject needs a reason and never credits the wallet", async () => {
  const walletBefore = (await user.wallet.get()).balance;
  const pending = await adminApi.deposits.listAll({ limit: 50, offset: 0, status: "pending" });
  const deposit = pending.find((d) => d.methodName === "Bank Transfer" && d.amount === "76.00");
  assert.ok(deposit);
  await assert.rejects(
    () => adminApi.deposits.reject({ id: deposit.id, note: "" }),
    (err: any) => err.code === "BAD_REQUEST",
  );
  await adminApi.deposits.reject({ id: deposit.id, note: "Proof does not match the transaction ID" });
  assert.equal((await user.wallet.get()).balance, walletBefore);
  const updated = await adminApi.deposits.listAll({ limit: 50, offset: 0, search: "E2E-TX-1" });
  const row = updated.find((d) => d.id === deposit.id)!;
  assert.equal(row.status, "rejected");
  assert.equal(row.rejectionReason, "Proof does not match the transaction ID");
  assert.ok(row.rejectedAt);
});

test("withdrawals.create → admin approve debits the balance", async () => {
  const withdrawal = await user.withdrawals.create({
    amount: 100,
    paymentMethodId: 2,
    methodName: "JazzCash",
    accountDetails: "0300-1234567",
  });
  assert.equal(withdrawal.status, "pending");
  await adminApi.withdrawals.approve({ id: 1 });
  const wallet = await user.wallet.get();
  assert.equal(wallet.balance, "225.00");
  const entries = await user.transactions.list();
  assert.ok(entries.find((e) => e.type === "withdrawal" && e.amount === "100.00"));
});

test("over-balance withdrawals are rejected at submission", async () => {
  // The approval-time "Insufficient balance" guard is separately covered by
  // the concurrency suite; submission now rejects the impossible request.
  await assert.rejects(
    () =>
      user.withdrawals.create({
        amount: 999999,
        paymentMethodId: 2,
        methodName: "JazzCash",
        accountDetails: "0300-1234567",
      }),
    (err: any) => err.message === "Insufficient balance for this withdrawal",
  );
  // Withdrawal id 2 stays the suite's pending request (the fixed-id contract
  // the admin reads below rely on).
  const pending = await user.withdrawals.create({
    amount: 10,
    paymentMethodId: 2,
    methodName: "JazzCash",
    accountDetails: "0300-1234567",
  });
  assert.equal(pending.status, "pending");
  const wallet = await user.wallet.get();
  assert.equal(wallet.balance, "225.00");
});

test("withdrawals.reject marks the request rejected", async () => {
  const withdrawal = await user.withdrawals.create({ amount: 10, methodName: "EasyPaisa", accountDetails: "0300-1" });
  const rejected = await adminApi.withdrawals.reject({ id: withdrawal.id, note: "Incomplete details" });
  assert.equal(rejected.status, "rejected");
});

test("investments.create debits instantly and validates plan bounds", async () => {
  const investment = await user.investments.create({ planId: 1, amount: 100 });
  assert.equal(investment.status, "active");
  assert.equal(investment.planName, "Starter");
  const wallet = await user.wallet.get();
  assert.equal(wallet.balance, "125.00");
  await assert.rejects(
    () => user.investments.create({ planId: 1, amount: 5 }),
    (err: any) => err.message.includes("Minimum investment for Starter is 100.00"),
  );
  await assert.rejects(
    () => user.investments.create({ planId: 999, amount: 100 }),
    (err: any) => err.message === "Investment plan not found or inactive",
  );
});

test("admin.investments.complete credits the total return as profit", async () => {
  await adminApi.investments.complete({ id: 1 });
  const wallet = await user.wallet.get();
  assert.equal(wallet.balance, "255.00");
  const entries = await user.transactions.list();
  const profit = entries.find((e) => e.type === "profit");
  assert.ok(profit);
  assert.equal(profit.amount, "130.00");
  const notifications = await user.notifications.list();
  assert.ok(notifications.find((n) => n.title === "Investment completed"));
});

test("wallet.summary reports invested and earnings totals", async () => {
  const summary = await user.wallet.summary();
  assert.equal(summary.availableBalance, "255.00");
  assert.equal(summary.totalInvested, "0.00");
  assert.equal(summary.activeInvestments, 0);
  assert.equal(summary.totalEarnings, "130.00");
  assert.equal(summary.referralEarnings, "0.00");
});

test("notifications.markAllRead marks everything as read", async () => {
  await user.notifications.markAllRead();
  const notifications = await user.notifications.list();
  assert.ok(notifications.length >= 3);
  assert.ok(notifications.every((n) => n.isRead));
});

test("transactions.list is newest-first and covers every ledger type", async () => {
  const entries = await user.transactions.list();
  // deposit (250) + deposit (75) + withdrawal + investment + profit; rejected requests never touch the ledger.
  assert.equal(entries.length, 5);
  const types = new Set(entries.map((e) => e.type));
  assert.ok(types.has("deposit"));
  assert.ok(types.has("withdrawal"));
  assert.ok(types.has("investment"));
  assert.ok(types.has("profit"));
  const times = entries.map((e) => e.createdAt.getTime());
  for (let i = 1; i < times.length; i++) {
    assert.ok(times[i - 1]! >= times[i]!, "ledger is sorted newest first");
  }
});

test("transactions.byId returns any ledger entry and denies cross-user access", async () => {
  const entries = await user.transactions.list();
  const first = entries[0]!;
  const byId = await user.transactions.byId({ id: first.id });
  assert.equal(byId?.id, first.id);
  assert.equal(byId?.amount, first.amount);
  assert.equal(await otherUser.transactions.byId({ id: first.id }), undefined);
  assert.equal(await user.transactions.byId({ id: 999_999_999 }), undefined);
});

test("investments.byId returns the investment and denies cross-user access", async () => {
  const list = await user.investments.list();
  const first = list[0]!;
  const byId = await user.investments.byId({ id: first.id });
  assert.equal(byId?.id, first.id);
  assert.equal(byId?.amount, first.amount);
  assert.equal(await otherUser.investments.byId({ id: first.id }), undefined);
});

test("admin user list, stats, and payment methods work for admins", async () => {
  const people = await adminApi.users.list({ limit: 50, offset: 0 });
  assert.ok(people.length >= 2);
  const stats = await adminApi.users.stats();
  assert.ok(stats.totalUsers >= 3);
  assert.ok(Number(stats.totalApprovedDeposits) > 0);
  const methods = await adminApi.paymentMethods.list({ activeOnly: true });
  assert.ok(methods.length >= 4);
});

test("admin pending queues are empty after approvals", async () => {
  const pendingDeposits = await adminApi.deposits.listPending();
  const pendingWithdrawals = await adminApi.withdrawals.listPending();
  assert.equal(pendingDeposits.length, 0);
  assert.equal(pendingWithdrawals.length, 1); // the submission-time check leaves the earlier request pending
});

test("auth.logout clears the session cookie", async () => {
  clearedCookies.length = 0;
  const result = await user.auth.logout();
  assert.deepEqual(result, { success: true });
  assert.equal(clearedCookies.length, 1);
  assert.equal(clearedCookies[0]?.name, "app_session_id");
});

test("user data is isolated between accounts", async () => {
  const wallet = await otherUser.wallet.get();
  assert.equal(wallet.balance, "0.00");
  const summary = await otherUser.wallet.summary();
  assert.equal(summary.totalEarnings, "0.00");
  assert.equal((await otherUser.deposits.list()).length, 0);
  assert.equal((await otherUser.transactions.list()).length, 0);
});

// ---------------- Admin dashboard procedures (Phase 4) ---------------- //

test("admin admin global reads cover every record newest-first", async () => {
  const deposits = await adminApi.deposits.listAll({ limit: 50, offset: 0 });
  assert.equal(deposits.length, 4);
  assert.deepEqual(
    deposits.map((d) => d.status).sort(),
    ["approved", "approved", "rejected", "rejected"],
  );
  const withdrawals = await adminApi.withdrawals.listAll({ limit: 50, offset: 0 });
  assert.equal(withdrawals.length, 3);
  assert.deepEqual(
    withdrawals.map((w) => w.status).sort(),
    ["approved", "pending", "rejected"],
  );
  const investments = await adminApi.investments.listAll({ limit: 50, offset: 0 });
  assert.equal(investments.length, 1);
  assert.equal(investments[0]?.status, "completed");
  const txns = await adminApi.transactions.listAll({ limit: 50, offset: 0 });
  assert.equal(txns.length, 5);
  const times = txns.map((t) => t.createdAt.getTime());
  for (let i = 1; i < times.length; i++) {
    assert.ok(times[i - 1]! >= times[i]!, "ledger is sorted newest first");
  }
  const allNotifications = await adminApi.notifications.listAll({ limit: 50, offset: 0 });
  assert.equal(allNotifications.length, 12);
  assert.ok(
    allNotifications.find((n) => n.title === "Investment completed"),
    "every notification is listed for admins",
  );
});

test("admin.users.byId returns wallet and financial history", async () => {
  const detail = await adminApi.users.byId({ id: 1 });
  assert.equal(detail?.user.openId, "e2e-user");
  assert.equal(detail?.user.role, "user");
  assert.equal(detail?.wallet?.balance, "255.00");
  assert.equal(detail?.deposits.length, 4);
  assert.equal(detail?.withdrawals.length, 3);
  assert.equal(detail?.investments.length, 1);
  assert.equal(detail?.transactions.length, 5);
});

test("admin.users.stats includes dashboard aggregates", async () => {
  const stats = await adminApi.users.stats();
  assert.ok(stats.totalUsers >= 3);
  assert.ok(Number(stats.totalApprovedDeposits) >= 250);
  assert.ok(Number(stats.totalApprovedWithdrawals) >= 100);
  assert.equal(stats.activeInvestments.count, 0);
  assert.ok(Number(stats.activeInvestments.total) >= 0);
  assert.ok(Number(stats.totalProfitsPaid) >= 130);
  assert.equal(stats.totalReferrals, 0);
});

test("admin.referrals.list returns the referral catalog", async () => {
  const referrals = await adminApi.referrals.list();
  assert.ok(Array.isArray(referrals));
  assert.equal(referrals.length, 0);
});

test("every new admin procedure denies non-admin callers", async () => {
  const forbidden = (err: any) => err.code === "FORBIDDEN";
  await assert.rejects(() => user.admin.users.byId({ id: 1 }), forbidden);
  await assert.rejects(() => user.admin.deposits.listAll(), forbidden);
  await assert.rejects(() => user.admin.withdrawals.listAll(), forbidden);
  await assert.rejects(() => user.admin.investments.listAll(), forbidden);
  await assert.rejects(() => user.admin.transactions.listAll(), forbidden);
  await assert.rejects(() => user.admin.notifications.listAll(), forbidden);
  await assert.rejects(() => user.admin.referrals.list(), forbidden);
  await assert.rejects(
    () =>
      user.admin.plans.create({
        name: "E2E Plan",
        minAmount: 100,
        maxAmount: 200,
        dailyRate: 1,
        durationDays: 30,
      }),
    forbidden,
  );
  await assert.rejects(() => user.admin.plans.update({ id: 1, name: "x" }), forbidden);
  await assert.rejects(() => user.admin.plans.toggle({ id: 1, isActive: false }), forbidden);
  await assert.rejects(
    () => user.admin.paymentMethods.create({ name: "E2E Method", type: "bank" }),
    forbidden,
  );
  await assert.rejects(
    () => user.admin.paymentMethods.update({ id: 1, accountDetails: "x" }),
    forbidden,
  );
  await assert.rejects(
    () => user.admin.paymentMethods.toggle({ id: 1, isActive: false }),
    forbidden,
  );
  await assert.rejects(() => user.admin.notifications.send({ title: "x" }), forbidden);
  await assert.rejects(() => user.admin.settings.get(), forbidden);
  await assert.rejects(() => user.admin.settings.set({ key: "k", value: "v" }), forbidden);
});

test("admin.plans CRUD: create validates bounds, update edits, toggle hides and restores", async () => {
  await assert.rejects(
    () =>
      adminApi.plans.create({
        name: "E2E Plan",
        minAmount: 500,
        maxAmount: 100,
        dailyRate: 1,
        durationDays: 30,
      }),
    (err: any) => err.message === "Maximum amount must be greater than or equal to the minimum amount",
  );

  const created = await adminApi.plans.create({
    name: "E2E Plan",
    description: "Test plan",
    minAmount: 500,
    maxAmount: 2000,
    dailyRate: 1.5,
    durationDays: 45,
    isActive: true,
  });
  assert.equal(created.name, "E2E Plan");
  assert.equal(created.minAmount, "500.00");
  assert.equal(created.maxAmount, "2000.00");
  assert.equal(created.dailyRate, "1.5000");
  assert.equal(created.durationDays, 45);

  const updated = await adminApi.plans.update({
    id: created.id,
    minAmount: 600,
    description: "Updated",
  });
  assert.equal(updated?.minAmount, "600.00");
  assert.equal(updated?.description, "Updated");

  const hidden = await adminApi.plans.toggle({ id: created.id, isActive: false });
  assert.equal(hidden?.isActive, false);
  const activePlans = await user.plans.list({ activeOnly: true });
  assert.ok(!activePlans.find((p) => p.name === "E2E Plan"));
  const allPlans = await adminApi.plans.list();
  assert.ok(allPlans.find((p) => p.name === "E2E Plan"));

  const restored = await adminApi.plans.toggle({ id: created.id, isActive: true });
  assert.equal(restored?.isActive, true);
});

test("admin.paymentMethods CRUD: create, edit and toggle", async () => {
  const created = await adminApi.paymentMethods.create({
    name: "E2E Method",
    type: "bank",
    accountDetails: "E2E details",
  });
  assert.equal(created.isActive, true);

  const updated = await adminApi.paymentMethods.update({
    id: created.id,
    accountDetails: "E2E details updated",
  });
  assert.equal(updated?.accountDetails, "E2E details updated");

  const hidden = await adminApi.paymentMethods.toggle({ id: created.id, isActive: false });
  assert.equal(hidden?.isActive, false);
  const visible = await user.paymentMethods.list({ activeOnly: true });
  assert.ok(!visible.find((m) => m.name === "E2E Method"));

  const restored = await adminApi.paymentMethods.toggle({ id: created.id, isActive: true });
  assert.equal(restored?.isActive, true);
});

test("admin.notifications.send targets a single user or broadcasts to all", async () => {
  const direct = await adminApi.notifications.send({
    userId: 1,
    title: "E2E Direct Message",
    body: "Hello user 1",
  });
  assert.equal(direct.count, 1);
  const list = await user.notifications.list();
  assert.ok(list.find((n) => n.title === "E2E Direct Message"));

  const broadcast = await adminApi.notifications.send({
    title: "E2E Broadcast",
    body: "To everyone",
  });
  assert.ok(broadcast.count >= 3);
  const otherList = await otherUser.notifications.list();
  assert.ok(otherList.find((n) => n.title === "E2E Broadcast"));
});

test("admin.settings set/get roundtrip across runs", async () => {
  await adminApi.settings.set({ key: "e2e_test_setting", value: "hello" });
  let settings = await adminApi.settings.get();
  assert.ok(settings.find((s) => s.key === "e2e_test_setting" && s.value === "hello"));

  await adminApi.settings.set({ key: "e2e_test_setting", value: "world" });
  settings = await adminApi.settings.get();
  assert.ok(settings.find((s) => s.key === "e2e_test_setting" && s.value === "world"));
});

test("admin.deposits.approve cannot be repeated", async () => {
  const deposit = await user.deposits.create({
    amount: 30,
    paymentMethodId: 2,
    transactionId: "E2E-DOUBLE-TX",
    reference: "E2E-DOUBLE",
  });
  await adminApi.deposits.approve({ id: deposit.id });
  await assert.rejects(
    () => adminApi.deposits.approve({ id: deposit.id }),
    (err: any) => err.message === "Deposit is already approved",
  );
  const approvedDeposit = await adminApi.deposits.listAll({ limit: 50, offset: 0 });
  assert.equal(approvedDeposit.filter((d) => d.reference === "E2E-DOUBLE").length, 1);
});

test("admin.withdrawals.approve cannot be repeated", async () => {
  const withdrawal = await user.withdrawals.create({
    amount: 5,
    paymentMethodId: 2,
    methodName: "JazzCash",
    accountDetails: "0300-E2E",
  });
  await adminApi.withdrawals.approve({ id: withdrawal.id });
  await assert.rejects(
    () => adminApi.withdrawals.approve({ id: withdrawal.id }),
    (err: any) => err.message === "Withdrawal is already approved",
  );
});

test("admin.investments.complete cannot be repeated", async () => {
  await assert.rejects(
    () => adminApi.investments.complete({ id: 1 }),
    (err: any) => err.message === "Investment is not active",
  );
});

test("admin deposit/withdrawal approvals respect wallet limits", async () => {
  const before = await user.wallet.get();
  const amount = 99999999;
  const deposit = await user.deposits.create({
    amount,
    paymentMethodId: 1,
    transactionId: "E2E-BIG-1",
  });
  await adminApi.deposits.reject({ id: deposit.id, note: "Too large for E2E" });
  const otherWallet = await otherUser.wallet.get();
  assert.equal(otherWallet.balance, "0.00");

  // Over-balance withdrawals are rejected at submission (never reaches admin
  // review). The approval-time "Insufficient balance" backstop is covered by
  // the "two simultaneous withdrawals" concurrency test below.
  await assert.rejects(
    () =>
      user.withdrawals.create({
        amount,
        methodName: "Bank Transfer",
        accountDetails: "E2E",
      }),
    (err: any) => err.message === "Insufficient balance for this withdrawal",
  );
  assert.equal((await user.wallet.get()).balance, before.balance);
  assert.notEqual(before.balance, "0.00");
});

test("withdrawal min/max limits from system settings are enforced", async () => {
  // Ensure no limits linger from a previous run, then restore afterwards so
  // later tests keep their baseline behavior.
  await adminApi.settings.set({ key: "withdrawal_min_amount", value: "0" });
  await adminApi.settings.set({ key: "withdrawal_max_amount", value: "0" });
  try {
    await adminApi.settings.set({ key: "withdrawal_min_amount", value: "50" });
    await adminApi.settings.set({ key: "withdrawal_max_amount", value: "100" });

    await assert.rejects(
      () =>
        user.withdrawals.create({
          amount: 49.99,
          methodName: "JazzCash",
          accountDetails: "0300-LIM",
        }),
      (err: any) => err.message === "Minimum withdrawal amount is 50.00",
    );
    await assert.rejects(
      () =>
        user.withdrawals.create({
          amount: 100.01,
          methodName: "JazzCash",
          accountDetails: "0300-LIM",
        }),
      (err: any) => err.message === "Maximum withdrawal amount is 100.00",
    );

    const ok = await user.withdrawals.create({
      amount: 75,
      methodName: "JazzCash",
      accountDetails: "0300-LIM",
    });
    assert.equal(ok.amount, "75.00");
    assert.equal(ok.paymentMethodId, null);
    assert.equal(ok.methodName, "JazzCash");
  } finally {
    await adminApi.settings.set({ key: "withdrawal_min_amount", value: "0" });
    await adminApi.settings.set({ key: "withdrawal_max_amount", value: "0" });
  }
});

test("withdrawal limits unset again once cleared", async () => {
  const settings = await adminApi.settings.get();
  assert.equal(settings.find((s) => s.key === "withdrawal_min_amount")?.value, "0");
  assert.equal(settings.find((s) => s.key === "withdrawal_max_amount")?.value, "0");
});

test("withdrawals cannot use an inactive or unknown payment method", async () => {
  const off = await adminApi.paymentMethods.create({
    name: "E2E-OFF-W",
    type: "bank",
    accountTitle: "E2E",
    accountNumber: "0000",
    isActive: false,
  });
  await assert.rejects(
    () =>
      user.withdrawals.create({
        amount: 10,
        paymentMethodId: off.id,
        accountDetails: "0300-METH",
      }),
    (err: any) => err.message === "Selected payment method is not available",
  );
  await assert.rejects(
    () =>
      user.withdrawals.create({
        amount: 10,
        paymentMethodId: 999999,
        accountDetails: "0300-METH",
      }),
    (err: any) => err.message === "Selected payment method does not exist",
  );
});

test("withdrawals require payout account details", async () => {
  await assert.rejects(
    () => user.withdrawals.create({ amount: 10, paymentMethodId: 2 }),
    (err: any) => err.message === "Payout account details are required",
  );
  await assert.rejects(
    () =>
      user.withdrawals.create({
        amount: 10,
        paymentMethodId: 2,
        accountDetails: "   ",
      }),
    (err: any) => err.message === "Payout account details are required",
  );
});

// ---------------- Phase 6: concurrency, idempotency & validation ----------------

test("excessive decimal precision and non-positive amounts are rejected", async () => {
  await assert.rejects(
    () => user.deposits.create({ amount: 1.234, paymentMethodId: 1, transactionId: "E2E-PREC-1" }),
    (err: any) => err.code === "BAD_REQUEST",
  );
  await assert.rejects(
    () => user.withdrawals.create({ amount: 0, methodName: "JazzCash", accountDetails: "E2E" }),
    (err: any) => err.code === "BAD_REQUEST",
  );
  await assert.rejects(
    () => user.withdrawals.create({ amount: -5, methodName: "JazzCash", accountDetails: "E2E" }),
    (err: any) => err.code === "BAD_REQUEST",
  );
  await assert.rejects(
    () => user.investments.create({ planId: 1, amount: 99.999 }),
    (err: any) => err.code === "BAD_REQUEST",
  );
  await assert.rejects(
    () => adminApi.plans.create({
      name: "E2E-BadPlan",
      minAmount: 1.234,
      maxAmount: 100,
      dailyRate: 1,
      durationDays: 30,
    }),
    (err: any) => err.code === "BAD_REQUEST",
  );
});

test("inactive payment methods are hidden from users and rejected server-side", async () => {
  const created = await adminApi.paymentMethods.create({
    name: "E2E-OFF",
    type: "bank",
    accountTitle: "E2E",
    accountNumber: "0000",
    isActive: false,
  });
  const activeCatalog = await user.paymentMethods.list({ activeOnly: true });
  assert.ok(!activeCatalog.find((m) => m.id === created.id));
  const allMethods = await adminApi.paymentMethods.list({ activeOnly: false });
  assert.ok(allMethods.find((m) => m.id === created.id && m.isActive === false));
  await assert.rejects(
    () =>
      user.deposits.create({
        amount: 10,
        paymentMethodId: created.id,
        transactionId: "E2E-OFF-TX",
      }),
    (err: any) => err.message === "Selected payment method is not available",
  );
});

test("concurrent double deposit approval credits the wallet exactly once", async () => {
  // Balance entering this block is 280.00 (255 + 30 double-approve deposit − 5 double-approve withdrawal).
  const entriesBefore = (await user.transactions.list()).length;
  const deposit = await user.deposits.create({
    amount: 20,
    paymentMethodId: 1,
    transactionId: "E2E-CONC-DEP-1",
  });
  const outcomes = await Promise.allSettled([
    adminApi.deposits.approve({ id: deposit.id }),
    adminApi.deposits.approve({ id: deposit.id }),
  ]);
  const fulfilled = outcomes.filter((o) => o.status === "fulfilled");
  assert.equal(fulfilled.length, 1, "exactly one concurrent approval wins");
  const rejected = outcomes.filter(
    (o) => o.status === "rejected" && (o.reason as { message?: string }).message === "Deposit is already approved",
  );
  assert.equal(rejected.length, 1, "the second approval must fail");
  const wallet = await user.wallet.get();
  assert.equal(wallet.balance, "300.00");
  const entries = await user.transactions.list();
  assert.equal(entries.length, entriesBefore + 1, "exactly one ledger entry for the approval");
  const credit = entries.find((e) => e.type === "deposit" && e.amount === "20.00");
  assert.ok(credit);
  assert.equal(credit!.balanceAfter, "300.00");
});

test("concurrent double withdrawal approval debits the wallet exactly once", async () => {
  const entriesBefore = (await user.transactions.list()).length;
  const withdrawal = await user.withdrawals.create({
    amount: 30,
    paymentMethodId: 2,
    methodName: "JazzCash",
    accountDetails: "0300-CONC",
  });
  const outcomes = await Promise.allSettled([
    adminApi.withdrawals.approve({ id: withdrawal.id }),
    adminApi.withdrawals.approve({ id: withdrawal.id }),
  ]);
  const fulfilled = outcomes.filter((o) => o.status === "fulfilled");
  assert.equal(fulfilled.length, 1, "exactly one concurrent approval wins");
  const rejected = outcomes.filter(
    (o) =>
      o.status === "rejected" &&
      (o.reason as { message?: string }).message === "Withdrawal is already approved",
  );
  assert.equal(rejected.length, 1);
  const wallet = await user.wallet.get();
  assert.equal(wallet.balance, "270.00");
  const entries = await user.transactions.list();
  assert.equal(entries.length, entriesBefore + 1, "exactly one ledger entry for the debit");
  assert.ok(entries.find((e) => e.type === "withdrawal" && e.amount === "30.00"));
});

test("concurrent double investment completion pays the return exactly once", async () => {
  // Balance 270.00 → invest 100 → 170.00; completion pays 130.00 once → 300.00.
  const entriesBefore = (await user.transactions.list()).length;
  const startedNotifs = (await user.notifications.list()).filter(
    (n) => n.title === "Investment completed",
  ).length;
  const investment = await user.investments.create({ planId: 1, amount: 100 });
  assert.equal((await user.wallet.get()).balance, "170.00");
  const outcomes = await Promise.allSettled([
    adminApi.investments.complete({ id: investment.id }),
    adminApi.investments.complete({ id: investment.id }),
  ]);
  const fulfilled = outcomes.filter((o) => o.status === "fulfilled");
  assert.equal(fulfilled.length, 1, "exactly one completion wins");
  const rejected = outcomes.filter(
    (o) =>
      o.status === "rejected" &&
      (o.reason as { message?: string }).message === "Investment is not active",
  );
  assert.equal(rejected.length, 1);
  const wallet = await user.wallet.get();
  assert.equal(wallet.balance, "300.00");
  const entries = await user.transactions.list();
  assert.equal(entries.length, entriesBefore + 2, "investment debit + one profit credit");
  const profits = entries.filter((e) => e.type === "profit" && e.relatedId === investment.id);
  assert.equal(profits.length, 1, "profit paid exactly once");
  assert.equal(profits[0]!.amount, "130.00");
  const completedNotifs = (await user.notifications.list()).filter(
    (n) => n.title === "Investment completed",
  );
  assert.equal(completedNotifs.length, startedNotifs + 1, "exactly one completion notification");
});

test("two simultaneous withdrawals can never exceed the available balance", async () => {
  // Balance is 300.00; two 200 requests together exceed it, so the wallet row
  // lock (FOR UPDATE) inside each approval transaction must let exactly one
  // through — the other aborts with "Insufficient balance" and stays pending.
  const entriesBefore = (await user.transactions.list()).length;
  const first = await user.withdrawals.create({
    amount: 200,
    methodName: "JazzCash",
    accountDetails: "0300-CONC",
  });
  const second = await user.withdrawals.create({
    amount: 200,
    methodName: "JazzCash",
    accountDetails: "0300-CONC",
  });
  const outcomes = await Promise.allSettled([
    adminApi.withdrawals.approve({ id: first.id }),
    adminApi.withdrawals.approve({ id: second.id }),
  ]);
  const fulfilled = outcomes.filter((o) => o.status === "fulfilled");
  assert.equal(fulfilled.length, 1, "exactly one of the two withdrawals can be paid");
  const insufficient = outcomes.filter(
    (o) =>
      o.status === "rejected" &&
      (o.reason as { message?: string }).message === "Insufficient balance",
  );
  assert.equal(insufficient.length, 1);
  const wallet = await user.wallet.get();
  assert.equal(wallet.balance, "100.00");
  assert.ok(Number(wallet.balance) >= 0, "balance must never go negative");
  const entries = await user.transactions.list();
  assert.equal(entries.length, entriesBefore + 1);
  const list = await adminApi.withdrawals.listAll({ limit: 50, offset: 0, status: "pending" });
  const stillPending = list.find((w) => w.id === first.id || w.id === second.id);
  assert.ok(stillPending, "the losing withdrawal stays pending for a later review");
  assert.equal(stillPending!.amount, "200.00");
});

test("withdrawal rejection stores the reason and never touches the balance", async () => {
  const walletBefore = (await user.wallet.get()).balance;
  const withdrawal = await user.withdrawals.create({
    amount: 5,
    methodName: "EasyPaisa",
    accountDetails: "0300-REJ",
  });
  const rejected = await adminApi.withdrawals.reject({
    id: withdrawal.id,
    note: "Account details incomplete",
  });
  assert.equal(rejected.status, "rejected");
  assert.equal(rejected.rejectionReason, "Account details incomplete");
  assert.ok(rejected.rejectedAt);
  assert.equal((await user.wallet.get()).balance, walletBefore);
  const notifications = await user.notifications.list();
  assert.ok(notifications.find((n) => n.title === "Withdrawal rejected"));
});

test("withdrawals and investments are isolated between accounts", async () => {
  assert.equal((await otherUser.withdrawals.list()).length, 0);
  assert.equal((await otherUser.investments.list()).length, 0);
  const otherNotifs = await otherUser.notifications.list();
  assert.ok(!otherNotifs.find((n) => n.title === "Deposit approved"));
  assert.ok(!otherNotifs.find((n) => n.title === "Withdrawal approved"));
  assert.ok(!otherNotifs.find((n) => n.title === "Deposit rejected"));
});

test("deposits.uploadProof persists a real image to local storage and access checks use it", async () => {
  const tinyPng = Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000151c3d9b10000000049454e44ae426082",
    "hex",
  );
  const uploaded = await user.deposits.uploadProof({
    data: tinyPng.toString("base64"),
    mimeType: "image/png",
    fileName: "e2e-proof.png",
  });
  assert.match(uploaded.key, /^proofs\/e2e-proof_[0-9a-f]{8}\.png$/);
  assert.equal(uploaded.url, `/manus-storage/${uploaded.key}`);

  const onDisk = await readFile(join(process.cwd(), ".storage", uploaded.key));
  assert.deepEqual(onDisk, tinyPng);

  const deposit = await user.deposits.create({
    amount: 12.34,
    paymentMethodId: 1,
    transactionId: "E2E-PROOF-UPLOAD",
    proofUrl: uploaded.url,
    proofKey: uploaded.key,
  });
  assert.equal(deposit.proofKey, uploaded.key);
  assert.ok(await canAccessProofKey(1, uploaded.key));
  assert.ok(await canAccessProofKey(2, uploaded.key));
  assert.equal(await canAccessProofKey(3, uploaded.key), null);
  assert.equal(await canAccessProofKey(1, "proofs/missing.png"), null);

  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.execute(sql.raw(`DELETE FROM \`deposits\` WHERE \`id\` = ${deposit.id}`));
});

(async () => {
  await wipeFinancialTables();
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
  // Leave the database in the seeded state so read-only suites (http.smoke,
  // production.smoke) can run right after without seeing leftover E2E rows.
  await wipeFinancialTables();
  console.log(`\n${tests.length - failed}/${tests.length} integration tests passed (${failed} failed)`);
  process.exit(failed > 0 ? 1 : 0);
})();