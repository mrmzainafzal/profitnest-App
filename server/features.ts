import { and, asc, desc, eq, like, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";
import {
  deposits,
  InsertInvestment,
  investmentPlans,
  investments,
  notifications,
  paymentMethods,
  referrals,
  systemSettings,
  users,
  wallets,
  walletTransactions,
  withdrawals,
} from "../drizzle/schema";
import { getDb } from "./db";
import { storagePut } from "./storage";

const round2 = (value: number): string => value.toFixed(2);
const parseMoney = (value: string | number | null | undefined): number => Number(value ?? "0");

export type TransactionType = (typeof walletTransactions.$inferInsert)["type"];
type Db = NonNullable<Awaited<ReturnType<typeof getDb>>>;
type DbOrTx = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

type DepositRow = typeof deposits.$inferSelect;

async function requireDb(): Promise<Db> {
  const db = await getDb();
  if (!db) {
    throw new Error("Database is not available — check DATABASE_URL");
  }
  return db;
}

export async function getOrCreateWallet(userId: number) {
  const db = await requireDb();
  const existing = await db.select().from(wallets).where(eq(wallets.userId, userId)).limit(1);
  if (existing.length > 0) {
    return existing[0];
  }
  try {
    await db.insert(wallets).values({ userId });
  } catch (error) {
    // Concurrent creation for the same user: one insert wins, the other must
    // fall through to reading the row instead of exploding on the unique key.
    const duplicate = (error as { code?: string }).code;
    if (duplicate !== "ER_DUP_ENTRY" && duplicate !== "ER_DUP_ENTRY_WITH_KEY_NAME") {
      throw error;
    }
  }
  const created = await db.select().from(wallets).where(eq(wallets.userId, userId)).limit(1);
  if (created.length === 0) {
    throw new Error("Failed to create wallet");
  }
  return created[0];
}

/** Number of rows touched by a Drizzle mutation result (mysql2 header shapes differ). */
function affectedRows(result: unknown): number {
  if (Array.isArray(result)) {
    const first = result[0] as { affectedRows?: number } | undefined;
    return first?.affectedRows ?? 0;
  }
  return (result as { affectedRows?: number }).affectedRows ?? 0;
}

/**
 * Mutate a user's wallet inside `exec` (a database or transaction) and append
 * a ledger entry. Rejects if the resulting balance would go negative.
 */
async function adjustBalanceTx(
  exec: DbOrTx,
  userId: number,
  type: TransactionType,
  amount: string,
  options: { description?: string; relatedType?: string; relatedId?: number } = {},
): Promise<{ balance: string }> {
  const amountValue = parseMoney(amount);
  if (amountValue < 0) {
    throw new Error("Amount must be positive");
  }

  const [wallet] = await exec
    .select()
    .from(wallets)
    .where(eq(wallets.userId, userId))
    .for("update");

  if (!wallet) {
    throw new Error("Wallet not found");
  }

  const current = parseMoney(wallet.balance);
  const isCredit =
    type === "deposit" || type === "profit" || type === "referral" || type === "adjustment";
  const next = isCredit ? current + amountValue : current - amountValue;

  if (next < 0) {
    throw new Error("Insufficient balance");
  }

  const balanceAfter = round2(next);
  await exec.update(wallets).set({ balance: balanceAfter }).where(eq(wallets.id, wallet.id));
  await exec.insert(walletTransactions).values({
    userId,
    type,
    amount: round2(amountValue),
    balanceAfter,
    description: options.description ?? null,
    relatedType: options.relatedType ?? null,
    relatedId: options.relatedId ?? null,
  });

  return { balance: balanceAfter };
}

// ---------------- Deposits ----------------

export type CreateDepositInput = {
  amount: string;
  paymentMethodId?: number | null;
  methodName?: string | null;
  reference?: string | null;
  transactionId?: string | null;
  senderName?: string | null;
  senderAccountNumber?: string | null;
  proofUrl?: string | null;
  proofKey?: string | null;
};

/**
 * Create a pending deposit for the authenticated user.
 *
 * Server-side rules (the client is never trusted):
 * - amount must be a positive decimal (validated by the router + parseMoney here)
 * - if a paymentMethodId is supplied it must exist AND be active; the stored
 *   methodName is taken from the database row, never from the client
 * - the same (paymentMethodId, transactionId) pair may only appear on a
 *   pending/approved deposit once — resubmissions and duplicates are rejected
 * - the wallet is NOT touched; only admin approval credits the balance
 */
export async function createDeposit(userId: number, input: CreateDepositInput) {
  const db = await requireDb();
  const amountValue = parseMoney(input.amount);
  if (!Number.isFinite(amountValue) || amountValue <= 0) {
    throw new Error("Deposit amount must be a positive amount");
  }

  const transactionId = input.transactionId?.trim();
  if (transactionId != null && transactionId.length === 0) {
    throw new Error("Transaction ID is required");
  }

  let methodName: string | null = null;

  if (input.paymentMethodId != null) {
    const paymentMethodId = input.paymentMethodId;
    const created = await db.transaction(async (tx) => {
      // Lock the payment method row to serialize duplicate checks for the
      // same provider + transaction ID across concurrent submissions.
      const [method] = await tx
        .select()
        .from(paymentMethods)
        .where(eq(paymentMethods.id, paymentMethodId))
        .for("update");
      if (!method) {
        throw new Error("Selected payment method does not exist");
      }
      if (!method.isActive) {
        throw new Error("Selected payment method is not available");
      }

      if (transactionId != null) {
        const dupes = await tx
          .select({ id: deposits.id })
          .from(deposits)
          .where(
            and(
              eq(deposits.paymentMethodId, method.id),
              eq(deposits.transactionId, transactionId),
              sql`${deposits.status} in ('pending', 'approved')`,
            ),
          )
          .limit(1);
        if (dupes.length > 0) {
          throw new Error(
            "This transaction ID has already been submitted for a pending or approved deposit",
          );
        }
      }

      methodName = method.name;
      const [row] = await tx
        .insert(deposits)
        .values({
          userId,
          amount: round2(amountValue),
          paymentMethodId: method.id,
          methodName: method.name,
          reference: input.reference?.trim() || null,
          transactionId,
          senderName: input.senderName?.trim() || null,
          senderAccountNumber: input.senderAccountNumber?.trim() || null,
          proofUrl: input.proofUrl?.trim() || null,
          proofKey: input.proofKey?.trim() || null,
        })
        .$returningId();
      return row;
    });

    const result = await getDepositById(userId, created.id);
    if (!result) {
      throw new Error("Failed to create deposit");
    }

    await db.insert(notifications).values({
      userId,
      title: "Deposit submitted",
      body: `Your deposit request of ${round2(amountValue)} is pending verification.`,
    });

    return result;
  }

  // Legacy path: no payment method id (only free-text methodName).
  const [row] = await db.insert(deposits).values({
    userId,
    amount: round2(amountValue),
    paymentMethodId: null,
    methodName: input.methodName?.trim() || null,
    reference: input.reference?.trim() || null,
    transactionId,
    senderName: input.senderName?.trim() || null,
    senderAccountNumber: input.senderAccountNumber?.trim() || null,
    proofUrl: input.proofUrl?.trim() || null,
    proofKey: input.proofKey?.trim() || null,
  }).$returningId();
  const result = await getDepositById(userId, row.id);
  if (!result) {
    throw new Error("Failed to create deposit");
  }

  await db.insert(notifications).values({
    userId,
    title: "Deposit submitted",
    body: `Your deposit request of ${round2(amountValue)} is pending verification.`,
  });

  return result;
}

export async function getDepositById(userId: number, id: number) {
  const db = await requireDb();
  const rows = await db
    .select()
    .from(deposits)
    .where(and(eq(deposits.id, id), eq(deposits.userId, userId)))
    .limit(1);
  return rows[0];
}

export async function listDeposits(userId: number) {
  const db = await requireDb();
  return db
    .select()
    .from(deposits)
    .where(eq(deposits.userId, userId))
    .orderBy(desc(deposits.createdAt))
    .limit(100);
}

// ---------------- Withdrawals ----------------

export type CreateWithdrawalInput = {
  amount: string;
  paymentMethodId?: number | null;
  methodName?: string | null;
  accountDetails?: string | null;
};

export async function createWithdrawal(userId: number, input: CreateWithdrawalInput) {
  const db = await requireDb();
  const amountValue = parseMoney(input.amount);
  if (!Number.isFinite(amountValue) || amountValue <= 0) {
    throw new Error("Withdrawal amount must be a positive amount");
  }

  const accountDetails = input.accountDetails?.trim();
  if (!accountDetails || accountDetails.length === 0) {
    throw new Error("Payout account details are required");
  }

  let methodName: string | null = null;
  if (input.paymentMethodId != null) {
    const [method] = await db
      .select()
      .from(paymentMethods)
      .where(eq(paymentMethods.id, input.paymentMethodId))
      .limit(1);
    if (!method) {
      throw new Error("Selected payment method does not exist");
    }
    if (!method.isActive) {
      throw new Error("Selected payment method is not available");
    }
    // The stored method name comes from the database row, never the client.
    methodName = method.name;
  } else {
    const clientName = input.methodName?.trim();
    if (!clientName || clientName.length === 0) {
      throw new Error("Payment method is required");
    }
    methodName = clientName;
  }

  // Validate against the current balance up front. The approval-time guard
  // inside adjustBalanceTx remains the backstop for the race window between
  // request and approval.
  const wallet = await getOrCreateWallet(userId);
  if (parseMoney(wallet.balance) < amountValue) {
    throw new Error("Insufficient balance for this withdrawal");
  }

  // Optional operational limits configured by an admin in system settings.
  // 0 or an unset key means "no limit".
  const settings = await getSettings();
  const numericSetting = (key: string): number => {
    const row = settings.find((s) => s.key === key);
    if (!row?.value) return 0;
    const value = parseMoney(row.value);
    return value > 0 ? value : 0;
  };
  const minAmount = numericSetting("withdrawal_min_amount");
  const maxAmount = numericSetting("withdrawal_max_amount");
  if (minAmount > 0 && amountValue < minAmount) {
    throw new Error(`Minimum withdrawal amount is ${minAmount.toFixed(2)}`);
  }
  if (maxAmount > 0 && amountValue > maxAmount) {
    throw new Error(`Maximum withdrawal amount is ${maxAmount.toFixed(2)}`);
  }

  const [row] = await db
    .insert(withdrawals)
    .values({
      userId,
      amount: round2(amountValue),
      paymentMethodId: input.paymentMethodId ?? null,
      methodName,
      accountDetails,
    })
    .$returningId();
  const result = await getWithdrawalById(userId, row.id);
  if (!result) {
    throw new Error("Failed to create withdrawal");
  }
  return result;
}

export async function getWithdrawalById(userId: number, id: number) {
  const db = await requireDb();
  const rows = await db
    .select()
    .from(withdrawals)
    .where(and(eq(withdrawals.id, id), eq(withdrawals.userId, userId)))
    .limit(1);
  return rows[0];
}

export async function listWithdrawals(userId: number) {
  const db = await requireDb();
  return db
    .select()
    .from(withdrawals)
    .where(eq(withdrawals.userId, userId))
    .orderBy(desc(withdrawals.createdAt))
    .limit(100);
}

// ---------------- Investment plans ----------------

export async function listPlans(activeOnly: boolean) {
  const db = await requireDb();
  const query = activeOnly ? eq(investmentPlans.isActive, true) : undefined;
  return db
    .select()
    .from(investmentPlans)
    .where(query)
    .orderBy(investmentPlans.minAmount);
}

export async function getPlanById(id: number) {
  const db = await requireDb();
  const rows = await db.select().from(investmentPlans).where(eq(investmentPlans.id, id)).limit(1);
  return rows[0];
}

// ---------------- Investments ----------------

export async function createInvestment(userId: number, planId: number, amount: string): Promise<InvestmentOut> {
  const db = await requireDb();
  const plan = await getPlanById(planId);
  if (!plan || !plan.isActive) {
    throw new Error("Investment plan not found or inactive");
  }

  const amountValue = parseMoney(amount);
  if (amountValue < parseMoney(plan.minAmount)) {
    throw new Error(`Minimum investment for ${plan.name} is ${plan.minAmount}`);
  }
  if (parseMoney(plan.maxAmount) > 0 && amountValue > parseMoney(plan.maxAmount)) {
    throw new Error(`Maximum investment for ${plan.name} is ${plan.maxAmount}`);
  }

  const investment: InsertInvestment = {
    userId,
    planId: plan.id,
    planName: plan.name,
    amount: round2(amountValue),
    dailyRate: plan.dailyRate,
    durationDays: plan.durationDays,
    status: "active",
    startAt: new Date(),
    endAt: new Date(Date.now() + plan.durationDays * 24 * 60 * 60 * 1000),
  };

  const created = await db.transaction(async (tx) => {
    const [row] = await tx.insert(investments).values(investment).$returningId();
    await adjustBalanceTx(tx, userId, "investment", round2(amountValue), {
      description: `Invested in ${plan.name}`,
      relatedType: "investment",
      relatedId: row.id,
    });
    return { id: row.id, ...investment } as InvestmentOut;
  });

  await db.insert(notifications).values({
    userId,
    title: "Investment started",
    body: `Your ${plan.name} investment of ${round2(amountValue)} is active.`,
  });

  return created;
}

export async function listInvestments(userId: number) {
  const db = await requireDb();
  return db
    .select()
    .from(investments)
    .where(eq(investments.userId, userId))
    .orderBy(desc(investments.createdAt))
    .limit(100);
}

export async function getInvestmentById(userId: number, id: number) {
  const db = await requireDb();
  const rows = await db
    .select()
    .from(investments)
    .where(and(eq(investments.id, id), eq(investments.userId, userId)))
    .limit(1);
  return rows[0];
}

export function computeTotalReturn(investment: {
  amount: string;
  dailyRate: string;
  durationDays: number;
}): string {
  const amount = parseMoney(investment.amount);
  const rate = parseMoney(investment.dailyRate) / 100;
  const total = amount * (1 + rate * investment.durationDays);
  return round2(total);
}

export async function completeInvestment(investmentId: number) {
  const db = await requireDb();
  const [row] = await db
    .select()
    .from(investments)
    .where(eq(investments.id, investmentId))
    .limit(1);
  if (!row) {
    throw new Error("Investment not found");
  }
  if (row.status !== "active") {
    throw new Error("Investment is not active");
  }

  const totalReturn = computeTotalReturn(row);
  await db.transaction(async (tx) => {
    // Conditional transition: only an active investment may be completed, so
    // concurrent duplicate completions can never pay the return twice.
    const result = await tx
      .update(investments)
      .set({ status: "completed", completedAt: new Date() })
      .where(and(eq(investments.id, investmentId), eq(investments.status, "active")));
    if (affectedRows(result) === 0) {
      const [current] = await tx
        .select({ status: investments.status })
        .from(investments)
        .where(eq(investments.id, investmentId))
        .limit(1);
      // Same contract as the sequential pre-check above: callers only ever see
      // one stable message for a non-usable investment.
      throw new Error(`Investment is ${current?.status === "active" ? "not found" : "not active"}`);
    }
    await adjustBalanceTx(tx, row.userId, "profit", totalReturn, {
      description: `Completed investment: ${row.planName} (return ${totalReturn})`,
      relatedType: "investment",
      relatedId: investmentId,
    });
  });

  await db.insert(notifications).values({
    userId: row.userId,
    title: "Investment completed",
    body: `Your ${row.planName} investment returned ${totalReturn} to your wallet.`,
  });

  const updated = await getInvestmentById(row.userId, investmentId);
  return updated ?? row;
}

export type InvestmentOut = InsertInvestment & { id: number };

// ---------------- Wallet / transactions ----------------

export async function getWallet(userId: number) {
  return getOrCreateWallet(userId);
}

export async function listTransactions(userId: number) {
  const db = await requireDb();
  return db
    .select()
    .from(walletTransactions)
    .where(eq(walletTransactions.userId, userId))
    .orderBy(desc(walletTransactions.createdAt))
    .limit(100);
}

export async function getTransactionById(userId: number, id: number) {
  const db = await requireDb();
  const rows = await db
    .select()
    .from(walletTransactions)
    .where(and(eq(walletTransactions.id, id), eq(walletTransactions.userId, userId)))
    .limit(1);
  return rows[0];
}

// ---------------- Notifications ----------------

export async function listNotifications(userId: number) {
  const db = await requireDb();
  return db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(50);
}

export async function markAllNotificationsRead(userId: number) {
  const db = await requireDb();
  await db
    .update(notifications)
    .set({ isRead: true })
    .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)));
}

export type WalletSummary = {
  availableBalance: string;
  currency: string;
  pendingDeposits: string;
  pendingWithdrawals: string;
  totalInvested: string;
  activeInvestments: number;
  totalEarnings: string;
  referralEarnings: string;
};

/**
 * Authoritative dashboard summary for the current user. All values are
 * computed in the database — the client never sums balances itself.
 */
export async function getWalletSummary(userId: number): Promise<WalletSummary> {
  const db = await requireDb();
  const wallet = await getOrCreateWallet(userId);

  const [pendingDepositRow] = await db
    .select({ total: sql<string>`coalesce(sum(amount), 0)` })
    .from(deposits)
    .where(and(eq(deposits.userId, userId), eq(deposits.status, "pending")));
  const [pendingWithdrawalRow] = await db
    .select({ total: sql<string>`coalesce(sum(amount), 0)` })
    .from(withdrawals)
    .where(and(eq(withdrawals.userId, userId), eq(withdrawals.status, "pending")));
  const [investedRow] = await db
    .select({ total: sql<string>`coalesce(sum(amount), 0)` })
    .from(investments)
    .where(and(eq(investments.userId, userId), eq(investments.status, "active")));
  const [investedCount] = await db
    .select({ count: sql<number>`count(*)` })
    .from(investments)
    .where(and(eq(investments.userId, userId), eq(investments.status, "active")));
  const [earningsRow] = await db
    .select({ total: sql<string>`coalesce(sum(amount), 0)` })
    .from(walletTransactions)
    .where(and(eq(walletTransactions.userId, userId), sql`${walletTransactions.type} in ('profit', 'referral')`));
  const [referralRow] = await db
    .select({ total: sql<string>`coalesce(sum(amount), 0)` })
    .from(walletTransactions)
    .where(and(eq(walletTransactions.userId, userId), eq(walletTransactions.type, "referral")));

  return {
    availableBalance: wallet.balance,
    currency: wallet.currency,
    pendingDeposits: pendingDepositRow?.total ?? "0.00",
    pendingWithdrawals: pendingWithdrawalRow?.total ?? "0.00",
    totalInvested: investedRow?.total ?? "0.00",
    activeInvestments: Number(investedCount?.count ?? 0),
    totalEarnings: earningsRow?.total ?? "0.00",
    referralEarnings: referralRow?.total ?? "0.00",
  };
}

// ---------------- Payment methods ----------------

export async function listPaymentMethods(activeOnly = true) {
  const db = await requireDb();
  const query = activeOnly ? eq(paymentMethods.isActive, true) : undefined;
  return db.select().from(paymentMethods).where(query).orderBy(paymentMethods.name);
}

export async function getPaymentMethodById(id: number) {
  const db = await requireDb();
  const rows = await db.select().from(paymentMethods).where(eq(paymentMethods.id, id)).limit(1);
  return rows[0];
}

// ---------------- Admin operations ----------------

export async function approveDeposit(depositId: number, note?: string) {
  const db = await requireDb();
  const [row] = await db.select().from(deposits).where(eq(deposits.id, depositId)).limit(1);
  if (!row) {
    throw new Error("Deposit not found");
  }
  if (row.status !== "pending") {
    throw new Error(`Deposit is already ${row.status}`);
  }

  await db.transaction(async (tx) => {
    // Conditional transition: only a pending deposit may become approved.
    // Concurrent double-approval is prevented by the row lock — the second
    // transaction's update matches 0 rows and aborts this whole transaction,
    // so the wallet can never be credited twice.
    const result = await tx
      .update(deposits)
      .set({ status: "approved", approvedAt: new Date(), adminNote: note ?? null })
      .where(and(eq(deposits.id, depositId), eq(deposits.status, "pending")));
    if (affectedRows(result) === 0) {
      const [current] = await tx
        .select({ status: deposits.status })
        .from(deposits)
        .where(eq(deposits.id, depositId))
        .limit(1);
      throw new Error(`Deposit is already ${current?.status ?? "processed"}`);
    }
    await adjustBalanceTx(tx, row.userId, "deposit", row.amount, {
      description: `Deposit approved (${row.reference ?? row.id})`,
      relatedType: "deposit",
      relatedId: depositId,
    });
  });

  await db.insert(notifications).values({
    userId: row.userId,
    title: "Deposit approved",
    body: `Your deposit of ${row.amount} has been approved and added to your wallet.`,
  });

  return (await getDepositById(row.userId, depositId)) ?? row;
}

export async function rejectDeposit(depositId: number, note?: string) {
  const db = await requireDb();
  const [row] = await db.select().from(deposits).where(eq(deposits.id, depositId)).limit(1);
  if (!row) {
    throw new Error("Deposit not found");
  }
  if (row.status !== "pending") {
    throw new Error(`Deposit is already ${row.status}`);
  }
  await db.transaction(async (tx) => {
    const result = await tx
      .update(deposits)
      .set({
        status: "rejected",
        adminNote: note ?? null,
        rejectionReason: note ?? null,
        rejectedAt: new Date(),
      })
      .where(and(eq(deposits.id, depositId), eq(deposits.status, "pending")));
    if (affectedRows(result) === 0) {
      const [current] = await tx
        .select({ status: deposits.status })
        .from(deposits)
        .where(eq(deposits.id, depositId))
        .limit(1);
      throw new Error(`Deposit is already ${current?.status ?? "processed"}`);
    }
  });
  await db.insert(notifications).values({
    userId: row.userId,
    title: "Deposit rejected",
    body: `Your deposit of ${row.amount} was rejected.${note ? ` Reason: ${note}` : ""}`,
  });
  return (await getDepositById(row.userId, depositId)) ?? row;
}

export async function approveWithdrawal(withdrawalId: number, note?: string) {
  const db = await requireDb();
  const [row] = await db
    .select()
    .from(withdrawals)
    .where(eq(withdrawals.id, withdrawalId))
    .limit(1);
  if (!row) {
    throw new Error("Withdrawal not found");
  }
  if (row.status !== "pending") {
    throw new Error(`Withdrawal is already ${row.status}`);
  }

  await db.transaction(async (tx) => {
    const result = await tx
      .update(withdrawals)
      .set({ status: "approved", processedAt: new Date(), adminNote: note ?? null })
      .where(and(eq(withdrawals.id, withdrawalId), eq(withdrawals.status, "pending")));
    if (affectedRows(result) === 0) {
      const [current] = await tx
        .select({ status: withdrawals.status })
        .from(withdrawals)
        .where(eq(withdrawals.id, withdrawalId))
        .limit(1);
      throw new Error(`Withdrawal is already ${current?.status ?? "processed"}`);
    }
    await adjustBalanceTx(tx, row.userId, "withdrawal", row.amount, {
      description: `Withdrawal approved (${row.id})`,
      relatedType: "withdrawal",
      relatedId: withdrawalId,
    });
  });

  await db.insert(notifications).values({
    userId: row.userId,
    title: "Withdrawal approved",
    body: `Your withdrawal of ${row.amount} has been processed.`,
  });

  return (await getWithdrawalById(row.userId, withdrawalId)) ?? row;
}

export async function rejectWithdrawal(withdrawalId: number, note?: string) {
  const db = await requireDb();
  const [row] = await db
    .select()
    .from(withdrawals)
    .where(eq(withdrawals.id, withdrawalId))
    .limit(1);
  if (!row) {
    throw new Error("Withdrawal not found");
  }
  if (row.status !== "pending") {
    throw new Error(`Withdrawal is already ${row.status}`);
  }
  await db.transaction(async (tx) => {
    const result = await tx
      .update(withdrawals)
      .set({
        status: "rejected",
        adminNote: note ?? null,
        rejectionReason: note ?? null,
        rejectedAt: new Date(),
      })
      .where(and(eq(withdrawals.id, withdrawalId), eq(withdrawals.status, "pending")));
    if (affectedRows(result) === 0) {
      const [current] = await tx
        .select({ status: withdrawals.status })
        .from(withdrawals)
        .where(eq(withdrawals.id, withdrawalId))
        .limit(1);
      throw new Error(`Withdrawal is already ${current?.status ?? "processed"}`);
    }
  });
  await db.insert(notifications).values({
    userId: row.userId,
    title: "Withdrawal rejected",
    body: `Your withdrawal of ${row.amount} was rejected.${note ? ` Reason: ${note}` : ""}`,
  });
  return (await getWithdrawalById(row.userId, withdrawalId)) ?? row;
}

export async function listPendingDeposits() {
  const db = await requireDb();
  return db
    .select()
    .from(deposits)
    .where(eq(deposits.status, "pending"))
    .orderBy(deposits.createdAt);
}

export async function listPendingWithdrawals() {
  const db = await requireDb();
  return db
    .select()
    .from(withdrawals)
    .where(eq(withdrawals.status, "pending"))
    .orderBy(withdrawals.createdAt);
}

/** Admin user listing; passwordHash and emailVerified are intentionally excluded. */
export type AdminUserRow = Omit<
  typeof users.$inferSelect,
  "emailVerified" | "passwordHash"
> & {
  walletBalance: string | null;
};

export async function listAdminUsers(limit: number, offset: number): Promise<AdminUserRow[]> {
  const db = await requireDb();
  const rows = await db
    .select({
      id: users.id,
      openId: users.openId,
      name: users.name,
      email: users.email,
      loginMethod: users.loginMethod,
      role: users.role,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
      lastSignedIn: users.lastSignedIn,
      walletBalance: wallets.balance,
    })
    .from(users)
    .leftJoin(wallets, eq(wallets.userId, users.id))
    .orderBy(desc(users.createdAt))
    .limit(limit)
    .offset(offset);
  return rows;
}

export async function getAdminStats() {
  const db = await requireDb();
  const [userCount] = await db.select({ count: sql<number>`count(*)` }).from(users);
  const [pendingDeposits] = await db
    .select({ count: sql<number>`count(*)`, total: sql<string>`coalesce(sum(amount), 0)` })
    .from(deposits)
    .where(eq(deposits.status, "pending"));
  const [pendingWithdrawals] = await db
    .select({ count: sql<number>`count(*)`, total: sql<string>`coalesce(sum(amount), 0)` })
    .from(withdrawals)
    .where(eq(withdrawals.status, "pending"));
  const [totalBalance] = await db
    .select({ total: sql<string>`coalesce(sum(balance), 0)` })
    .from(wallets);
  const [approvedDeposits] = await db
    .select({ total: sql<string>`coalesce(sum(amount), 0)` })
    .from(deposits)
    .where(eq(deposits.status, "approved"));
  const [approvedWithdrawals] = await db
    .select({ total: sql<string>`coalesce(sum(amount), 0)` })
    .from(withdrawals)
    .where(eq(withdrawals.status, "approved"));
  const [activeInvestments] = await db
    .select({ count: sql<number>`count(*)`, total: sql<string>`coalesce(sum(amount), 0)` })
    .from(investments)
    .where(eq(investments.status, "active"));
  const [profitsPaid] = await db
    .select({ total: sql<string>`coalesce(sum(amount), 0)` })
    .from(walletTransactions)
    .where(eq(walletTransactions.type, "profit"));
  const [referralCount] = await db.select({ count: sql<number>`count(*)` }).from(referrals);

  return {
    totalUsers: userCount?.count ?? 0,
    pendingDeposits: {
      count: pendingDeposits?.count ?? 0,
      total: pendingDeposits?.total ?? "0.00",
    },
    pendingWithdrawals: {
      count: pendingWithdrawals?.count ?? 0,
      total: pendingWithdrawals?.total ?? "0.00",
    },
    totalAvailableBalance: totalBalance?.total ?? "0.00",
    totalApprovedDeposits: approvedDeposits?.total ?? "0.00",
    totalApprovedWithdrawals: approvedWithdrawals?.total ?? "0.00",
    activeInvestments: {
      count: activeInvestments?.count ?? 0,
      total: activeInvestments?.total ?? "0.00",
    },
    totalProfitsPaid: profitsPaid?.total ?? "0.00",
    totalReferrals: referralCount?.count ?? 0,
  };
}

// ---------------- Admin: global reads ----------------

export type AdminDepositRow = DepositRow & {
  userName: string | null;
};

export type DepositListFilters = {
  limit: number;
  offset: number;
  status?: "pending" | "approved" | "rejected";
  paymentMethodId?: number;
  search?: string;
};

/**
 * All deposits (any status) with the user's name attached, newest first.
 * Pending deposits are always listed before approved/rejected ones so an
 * admin landing on the page sees the queue first. Supports status / payment
 * method / free-text search (transaction ID, user name or user id).
 */
export async function listAllDeposits(filter: DepositListFilters): Promise<AdminDepositRow[]> {
  const db = await requireDb();
  const conditions = [];
  if (filter.status) {
    conditions.push(eq(deposits.status, filter.status));
  }
  if (filter.paymentMethodId != null && filter.paymentMethodId > 0) {
    conditions.push(eq(deposits.paymentMethodId, filter.paymentMethodId));
  }
  if (filter.search) {
    const term = `%${filter.search}%`;
    const id = Number(filter.search);
    conditions.push(
      or(
        like(deposits.transactionId, term),
        like(deposits.reference, term),
        like(users.name, term),
        Number.isFinite(id) && id > 0 ? eq(deposits.userId, id) : undefined,
      ),
    );
  }

  return db
    .select({
      id: deposits.id,
      userId: deposits.userId,
      amount: deposits.amount,
      paymentMethodId: deposits.paymentMethodId,
      methodName: deposits.methodName,
      transactionId: deposits.transactionId,
      reference: deposits.reference,
      senderName: deposits.senderName,
      senderAccountNumber: deposits.senderAccountNumber,
      proofUrl: deposits.proofUrl,
      proofKey: deposits.proofKey,
      status: deposits.status,
      adminNote: deposits.adminNote,
      rejectionReason: deposits.rejectionReason,
      approvedAt: deposits.approvedAt,
      rejectedAt: deposits.rejectedAt,
      createdAt: deposits.createdAt,
      updatedAt: deposits.updatedAt,
      userName: users.name,
    })
    .from(deposits)
    .leftJoin(users, eq(deposits.userId, users.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(
      asc(sql`FIELD(${deposits.status}, 'pending', 'approved', 'rejected')`),
      desc(deposits.createdAt),
    )
    .limit(filter.limit)
    .offset(filter.offset);
}

/** Whether `userId` may view a payment proof with storage key `proofKey`. */
export async function canAccessProofKey(userId: number, proofKey: string) {
  const db = await requireDb();
  const [deposit] = await db
    .select({ id: deposits.id, userId: deposits.userId })
    .from(deposits)
    .where(eq(deposits.proofKey, proofKey))
    .limit(1);
  if (!deposit) {
    return null;
  }
  const [userRow] = await db.select({ id: users.id, role: users.role }).from(users).where(eq(users.id, userId)).limit(1);
  if (!userRow) {
    return null;
  }
  if (userRow.role === "admin" || userRow.id === deposit.userId) {
    return deposit;
  }
  return null;
}

/**
 * Image formats the mobile proof picker can actually produce. Anything else
 * (PDF, docs, executables...) is rejected before it reaches storage.
 */
const PROOF_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  "image/bmp",
]);

/** First bytes that must match the claimed format (heic/heif/bmp excluded — no stable signature check). */
const PROOF_MAGIC_BYTES: Array<{ mime: string; offset: number; bytes: number[] }> = [
  { mime: "image/png", offset: 0, bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { mime: "image/jpeg", offset: 0, bytes: [0xff, 0xd8, 0xff] },
  { mime: "image/jpg", offset: 0, bytes: [0xff, 0xd8, 0xff] },
  { mime: "image/gif", offset: 0, bytes: [0x47, 0x49, 0x46, 0x38] },
  { mime: "image/webp", offset: 8, bytes: [0x57, 0x45, 0x42, 0x50] },
];

/**
 * Upload a payment-proof image to the configured S3-compatible storage (or
 * the local development fallback) and return its URL (served via
 * /manus-storage) and storage key. Only the URL and key are persisted — never
 * the file contents. The mime type is whitelisted, the file bytes are
 * signature checked, and the storage key never contains the original filename
 * path.
 */
export async function uploadDepositProof(input: {
  dataBase64: string;
  mimeType: string;
  fileName?: string | null;
}) {
  if (!PROOF_MIME_TYPES.has(input.mimeType)) {
    throw new Error("Proof must be a supported image (PNG, JPEG, WebP, GIF, HEIC, BMP)");
  }
  const buffer = Buffer.from(input.dataBase64, "base64");
  if (buffer.length === 0) {
    throw new Error("The uploaded proof file is empty");
  }
  if (buffer.length > 20 * 1024 * 1024) {
    throw new Error("The uploaded proof screenshot is too large (max 20 MB)");
  }

  const signature = PROOF_MAGIC_BYTES.find((s) => s.mime === input.mimeType);
  if (signature) {
    const matches = signature.bytes.every(
      (byte, i) => buffer[signature.offset + i] === byte,
    );
    if (!matches) {
      throw new Error("The uploaded file does not match its claimed image type");
    }
  }

  // Sanitize the original name down to a safe file name; the storage layer
  // appends a random hash so keys are unique and never user-controlled paths.
  const safeName = (input.fileName ?? "proof.png")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(-80);
  const { key, url } = await storagePut(`proofs/${safeName}`, buffer, input.mimeType);
  return { key, url };
}

export type AdminWithdrawalRow = typeof withdrawals.$inferSelect & {
  userName: string | null;
};

export type WithdrawalListFilters = {
  limit: number;
  offset: number;
  status?: "pending" | "approved" | "rejected";
};

/** All withdrawal requests (any status) with the user's name attached. */
export async function listAllWithdrawals(filter: WithdrawalListFilters): Promise<AdminWithdrawalRow[]> {
  const db = await requireDb();
  const rows = await db
    .select({
      id: withdrawals.id,
      userId: withdrawals.userId,
      amount: withdrawals.amount,
      paymentMethodId: withdrawals.paymentMethodId,
      methodName: withdrawals.methodName,
      accountDetails: withdrawals.accountDetails,
      status: withdrawals.status,
      adminNote: withdrawals.adminNote,
      rejectionReason: withdrawals.rejectionReason,
      rejectedAt: withdrawals.rejectedAt,
      processedAt: withdrawals.processedAt,
      createdAt: withdrawals.createdAt,
      updatedAt: withdrawals.updatedAt,
      userName: users.name,
    })
    .from(withdrawals)
    .leftJoin(users, eq(withdrawals.userId, users.id))
    .where(filter.status ? eq(withdrawals.status, filter.status) : undefined)
    .orderBy(
      asc(sql`FIELD(${withdrawals.status}, 'pending', 'approved', 'rejected')`),
      desc(withdrawals.createdAt),
    )
    .limit(filter.limit)
    .offset(filter.offset);
  return rows;
}

export async function listAllInvestments(limit: number, offset: number) {
  const db = await requireDb();
  return db.select().from(investments).orderBy(desc(investments.createdAt)).limit(limit).offset(offset);
}

export async function listAllTransactions(limit: number, offset: number) {
  const db = await requireDb();
  return db
    .select()
    .from(walletTransactions)
    .orderBy(desc(walletTransactions.createdAt))
    .limit(limit)
    .offset(offset);
}

export async function listAllNotifications(limit: number, offset: number) {
  const db = await requireDb();
  return db
    .select()
    .from(notifications)
    .orderBy(desc(notifications.createdAt))
    .limit(limit)
    .offset(offset);
}

export type AdminReferralRow = {
  id: number;
  referrerUserId: number;
  referrerName: string | null;
  referredUserId: number;
  referredName: string | null;
  referralCode: string;
  rewardAmount: string;
  status: "pending" | "paid";
  createdAt: Date;
};

export async function listReferrals(): Promise<AdminReferralRow[]> {
  const db = await requireDb();
  const referred = alias(users, "referred");
  const rows = await db
    .select({
      id: referrals.id,
      referrerUserId: referrals.referrerUserId,
      referrerName: users.name,
      referredUserId: referrals.referredUserId,
      referredName: referred.name,
      referralCode: referrals.referralCode,
      rewardAmount: referrals.rewardAmount,
      status: referrals.status,
      createdAt: referrals.createdAt,
    })
    .from(referrals)
    .leftJoin(users, eq(referrals.referrerUserId, users.id))
    .leftJoin(referred, eq(referrals.referredUserId, referred.id))
    .orderBy(desc(referrals.createdAt));
  return rows;
}

export async function getUserAdminDetail(userId: number) {
  const db = await requireDb();
  const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!userRow) {
    return null;
  }
  const [wallet] = await db.select().from(wallets).where(eq(wallets.userId, userId)).limit(1);
  return {
    user: userRow,
    wallet: wallet ?? null,
    deposits: await listDeposits(userId),
    withdrawals: await listWithdrawals(userId),
    investments: await listInvestments(userId),
    transactions: await listTransactions(userId),
  };
}

// ---------------- Admin: plan management ----------------

export type UpsertPlanInput = {
  name: string;
  description?: string | null;
  minAmount: string;
  maxAmount: string;
  dailyRate: string;
  durationDays: number;
  isActive?: boolean;
};

function assertValidPlanBounds(minAmount: string, maxAmount: string) {
  const min = parseMoney(minAmount);
  const max = parseMoney(maxAmount);
  if (min < 0) {
    throw new Error("Minimum amount cannot be negative");
  }
  if (max < 0) {
    throw new Error("Maximum amount cannot be negative");
  }
  if (max > 0 && max < min) {
    throw new Error("Maximum amount must be greater than or equal to the minimum amount");
  }
}

function assertValidRateAndDuration(dailyRate: string, durationDays: number) {
  if (parseMoney(dailyRate) < 0) {
    throw new Error("Daily rate cannot be negative");
  }
  if (durationDays < 1 || durationDays > 3650) {
    throw new Error("Duration must be between 1 and 3650 days");
  }
}

export async function createPlan(input: UpsertPlanInput) {
  const db = await requireDb();
  assertValidPlanBounds(input.minAmount, input.maxAmount);
  assertValidRateAndDuration(input.dailyRate, input.durationDays);

  const [row] = await db
    .insert(investmentPlans)
    .values({
      name: input.name,
      description: input.description ?? null,
      minAmount: Number(input.minAmount).toFixed(2),
      maxAmount: Number(input.maxAmount).toFixed(2),
      dailyRate: Number(input.dailyRate).toFixed(4),
      durationDays: input.durationDays,
      isActive: input.isActive ?? true,
    })
    .$returningId();

  const plan = await getPlanById(row.id);
  if (!plan) {
    throw new Error("Failed to create plan");
  }
  return plan;
}

export async function updatePlan(planId: number, input: Partial<UpsertPlanInput>) {
  const db = await requireDb();
  const existing = await getPlanById(planId);
  if (!existing) {
    throw new Error("Plan not found");
  }

  const minAmount = input.minAmount ?? existing.minAmount;
  const maxAmount = input.maxAmount ?? existing.maxAmount;
  assertValidPlanBounds(minAmount, maxAmount);
  if (input.dailyRate !== undefined || input.durationDays !== undefined) {
    assertValidRateAndDuration(
      input.dailyRate ?? existing.dailyRate,
      input.durationDays ?? existing.durationDays,
    );
  }

  const set: Partial<typeof investmentPlans.$inferInsert> = {};
  if (input.name !== undefined) set.name = input.name;
  if (input.description !== undefined) set.description = input.description ?? null;
  if (input.minAmount !== undefined) set.minAmount = Number(input.minAmount).toFixed(2);
  if (input.maxAmount !== undefined) set.maxAmount = Number(input.maxAmount).toFixed(2);
  if (input.dailyRate !== undefined) set.dailyRate = Number(input.dailyRate).toFixed(4);
  if (input.durationDays !== undefined) set.durationDays = input.durationDays;
  if (input.isActive !== undefined) set.isActive = input.isActive;

  if (Object.keys(set).length > 0) {
    await db.update(investmentPlans).set(set).where(eq(investmentPlans.id, planId));
  }

  return getPlanById(planId);
}

export async function setPlanActive(planId: number, isActive: boolean) {
  const db = await requireDb();
  const existing = await getPlanById(planId);
  if (!existing) {
    throw new Error("Plan not found");
  }
  await db.update(investmentPlans).set({ isActive }).where(eq(investmentPlans.id, planId));
  return getPlanById(planId);
}

// ---------------- Admin: payment method management ----------------

export type UpsertPaymentMethodInput = {
  name: string;
  type: string;
  accountTitle?: string | null;
  accountNumber?: string | null;
  iban?: string | null;
  accountDetails?: string | null;
  instructions?: string | null;
  isActive?: boolean;
};

export async function createPaymentMethod(input: UpsertPaymentMethodInput) {
  const db = await requireDb();
  const [row] = await db
    .insert(paymentMethods)
    .values({
      name: input.name,
      type: input.type,
      accountTitle: input.accountTitle?.trim() || null,
      accountNumber: input.accountNumber?.trim() || null,
      iban: input.iban?.trim() || null,
      accountDetails: input.accountDetails ?? null,
      instructions: input.instructions?.trim() || null,
      isActive: input.isActive ?? true,
    })
    .$returningId();

  const created = await getPaymentMethodById(row.id);
  if (!created) {
    throw new Error("Failed to create payment method");
  }
  return created;
}

export async function updatePaymentMethod(
  paymentMethodId: number,
  input: Partial<UpsertPaymentMethodInput>,
) {
  const db = await requireDb();
  const existing = await getPaymentMethodById(paymentMethodId);
  if (!existing) {
    throw new Error("Payment method not found");
  }

  const set: Partial<typeof paymentMethods.$inferInsert> = {};
  if (input.name !== undefined) set.name = input.name;
  if (input.type !== undefined) set.type = input.type;
  if (input.accountTitle !== undefined) set.accountTitle = input.accountTitle?.trim() || null;
  if (input.accountNumber !== undefined) set.accountNumber = input.accountNumber?.trim() || null;
  if (input.iban !== undefined) set.iban = input.iban?.trim() || null;
  if (input.accountDetails !== undefined) set.accountDetails = input.accountDetails ?? null;
  if (input.instructions !== undefined) set.instructions = input.instructions?.trim() || null;
  if (input.isActive !== undefined) set.isActive = input.isActive;

  if (Object.keys(set).length > 0) {
    await db.update(paymentMethods).set(set).where(eq(paymentMethods.id, paymentMethodId));
  }

  return getPaymentMethodById(paymentMethodId);
}

export async function setPaymentMethodActive(paymentMethodId: number, isActive: boolean) {
  const db = await requireDb();
  const existing = await getPaymentMethodById(paymentMethodId);
  if (!existing) {
    throw new Error("Payment method not found");
  }
  await db
    .update(paymentMethods)
    .set({ isActive })
    .where(eq(paymentMethods.id, paymentMethodId));
  return getPaymentMethodById(paymentMethodId);
}

// ---------------- Admin: notifications & settings ----------------

export async function sendNotification(input: {
  userId?: number | null;
  title: string;
  body?: string | null;
}) {
  const db = await requireDb();
  const { userId, title, body } = input;

  if (userId != null) {
    await db.insert(notifications).values({ userId, title, body: body ?? null });
    return { count: 1 } as const;
  }

  const allUsers = await db.select({ id: users.id }).from(users);
  if (allUsers.length === 0) {
    return { count: 0 } as const;
  }
  await db
    .insert(notifications)
    .values(allUsers.map((u) => ({ userId: u.id, title, body: body ?? null })));
  return { count: allUsers.length } as const;
}

export async function getSettings() {
  const db = await requireDb();
  return db.select().from(systemSettings).orderBy(systemSettings.key);
}

export async function upsertSetting(key: string, value: string) {
  const db = await requireDb();
  await db.insert(systemSettings).values({ key, value }).onDuplicateKeyUpdate({ set: { value } });
  const [updated] = await db.select().from(systemSettings).where(eq(systemSettings.key, key)).limit(1);
  if (!updated) {
    throw new Error("Failed to save setting");
  }
  return updated;
}