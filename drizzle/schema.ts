import {
  boolean,
  decimal,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable(
  "users",
  {
    /**
     * Surrogate primary key. Auto-incremented numeric value managed by the database.
     * Use this for relations between tables.
     */
    id: int("id").autoincrement().primaryKey(),
    /** Unique per user. For email/password accounts this is `local:<email>` (lowercased). */
    openId: varchar("openId", { length: 64 }).notNull().unique(),
    name: text("name"),
    email: varchar("email", { length: 320 }),
    /** True when the account email has been verified. Local accounts verify at registration. */
    emailVerified: boolean("emailVerified").notNull().default(false),
    /** bcrypt hash of the account password. NULL for accounts without a password. */
    passwordHash: varchar("passwordHash", { length: 255 }),
    loginMethod: varchar("loginMethod", { length: 64 }),
    role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
    lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
  },
  (table) => ({
    /** One account per email. MySQL unique indexes allow multiple NULLs. */
    emailUniqueIdx: uniqueIndex("users_email_unique").on(table.email),
  }),
);

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Mobile user wallet. One row per user; created lazily on first access.
 * All monetary values are DECIMAL(18,2) and returned as strings by the API.
 */
export const wallets = mysqlTable("wallets", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" })
    .unique(),
  balance: decimal("balance", { precision: 18, scale: 2 }).notNull().default("0.00"),
  currency: varchar("currency", { length: 8 }).notNull().default("USD"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Wallet = typeof wallets.$inferSelect;
export type InsertWallet = typeof wallets.$inferInsert;

/** Investment plans offered to users (admin-created). */
export const investmentPlans = mysqlTable("investmentPlans", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 100 }).notNull().unique(),
  description: text("description"),
  minAmount: decimal("minAmount", { precision: 18, scale: 2 }).notNull().default("0.00"),
  maxAmount: decimal("maxAmount", { precision: 18, scale: 2 }).notNull().default("0.00"),
  /** Daily return rate in percent, e.g. 1.5 = 1.5% per day. */
  dailyRate: decimal("dailyRate", { precision: 8, scale: 4 }).notNull().default("0.0000"),
  durationDays: int("durationDays").notNull().default(30),
  isActive: boolean("isActive").notNull().default(true),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type InvestmentPlan = typeof investmentPlans.$inferSelect;
export type InsertInvestmentPlan = typeof investmentPlans.$inferInsert;

/** A user's investment, snapshotting the plan at purchase time. */
export const investments = mysqlTable(
  "investments",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    planId: int("planId")
      .notNull()
      .references(() => investmentPlans.id, { onDelete: "restrict" }),
    planName: varchar("planName", { length: 100 }).notNull(),
    amount: decimal("amount", { precision: 18, scale: 2 }).notNull(),
    dailyRate: decimal("dailyRate", { precision: 8, scale: 4 }).notNull(),
    durationDays: int("durationDays").notNull(),
    status: mysqlEnum("status", ["active", "completed", "cancelled"]).notNull().default("active"),
    startAt: timestamp("startAt").defaultNow().notNull(),
    endAt: timestamp("endAt").notNull(),
    completedAt: timestamp("completedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    statusIdx: index("investments_status_idx").on(table.status),
  }),
);

export type Investment = typeof investments.$inferSelect;
export type InsertInvestment = typeof investments.$inferInsert;

/** Payment methods available for deposits/withdrawals (e.g. bank, JazzCash, EasyPaisa, USDT). */
export const paymentMethods = mysqlTable("paymentMethods", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 100 }).notNull().unique(),
  type: varchar("type", { length: 32 }).notNull(),
  /** Displayed to users as the account holder name for manual transfers. */
  accountTitle: varchar("accountTitle", { length: 200 }),
  /** The bank/wallet account number users must transfer money to. */
  accountNumber: varchar("accountNumber", { length: 100 }),
  /** Optional IBAN for international bank transfers. */
  iban: varchar("iban", { length: 34 }),
  accountDetails: text("accountDetails"),
  /** Step-by-step transfer instructions shown on the deposit screen. */
  instructions: text("instructions"),
  isActive: boolean("isActive").notNull().default(true),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type PaymentMethod = typeof paymentMethods.$inferSelect;
export type InsertPaymentMethod = typeof paymentMethods.$inferInsert;

/** User deposit requests. Balance only changes when approved by an admin. */
export const deposits = mysqlTable(
  "deposits",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    amount: decimal("amount", { precision: 18, scale: 2 }).notNull(),
    paymentMethodId: int("paymentMethodId").references(() => paymentMethods.id, {
      onDelete: "set null",
    }),
    methodName: varchar("methodName", { length: 100 }),
    /** The user's payment reference/transaction ID from their own banking app. */
    transactionId: varchar("transactionId", { length: 100 }),
    reference: varchar("reference", { length: 255 }),
    /** Optional sender name the user provides (bank account name). */
    senderName: varchar("senderName", { length: 200 }),
    /** Optional sender account number the user provides. */
    senderAccountNumber: varchar("senderAccountNumber", { length: 100 }),
    /** URL used to view the uploaded payment proof. */
    proofUrl: varchar("proofUrl", { length: 500 }),
    /** Storage key of the uploaded payment proof (used for authorized access). */
    proofKey: varchar("proofKey", { length: 500 }),
    status: mysqlEnum("status", ["pending", "approved", "rejected"]).notNull().default("pending"),
    adminNote: text("adminNote"),
    /** Reason stored when an admin rejects the deposit. */
    rejectionReason: text("rejectionReason"),
    approvedAt: timestamp("approvedAt"),
    rejectedAt: timestamp("rejectedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  (table) => ({
    statusIdx: index("deposits_status_idx").on(table.status),
    txDupIdx: index("deposits_tx_dup_idx").on(table.paymentMethodId, table.transactionId),
  }),
);

export type Deposit = typeof deposits.$inferSelect;
export type InsertDeposit = typeof deposits.$inferInsert;

/** User withdrawal requests. Balance is deducted when approved by an admin. */
export const withdrawals = mysqlTable(
  "withdrawals",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    amount: decimal("amount", { precision: 18, scale: 2 }).notNull(),
    paymentMethodId: int("paymentMethodId").references(() => paymentMethods.id, {
      onDelete: "set null",
    }),
    methodName: varchar("methodName", { length: 100 }),
    accountDetails: text("accountDetails"),
    status: mysqlEnum("status", ["pending", "approved", "rejected"]).notNull().default("pending"),
    adminNote: text("adminNote"),
    /** Reason stored when an admin rejects the withdrawal. */
    rejectionReason: text("rejectionReason"),
    rejectedAt: timestamp("rejectedAt"),
    processedAt: timestamp("processedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  (table) => ({
    statusIdx: index("withdrawals_status_idx").on(table.status),
  }),
);

export type Withdrawal = typeof withdrawals.$inferSelect;
export type InsertWithdrawal = typeof withdrawals.$inferInsert;

/**
 * Immutable wallet ledger. Every balance mutation writes a row:
 * deposit / withdrawal / investment / profit / referral / adjustment.
 */
export const walletTransactions = mysqlTable(
  "walletTransactions",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: mysqlEnum("type", [
      "deposit",
      "withdrawal",
      "investment",
      "profit",
      "referral",
      "adjustment",
    ])
      .notNull(),
    /** Positive number. Direction is implied by type. */
    amount: decimal("amount", { precision: 18, scale: 2 }).notNull(),
    balanceAfter: decimal("balanceAfter", { precision: 18, scale: 2 }).notNull(),
    description: varchar("description", { length: 255 }),
    relatedType: varchar("relatedType", { length: 32 }),
    relatedId: int("relatedId"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    userCreatedIdx: index("walletTransactions_user_created_idx").on(
      table.userId,
      table.createdAt,
    ),
  }),
);

export type WalletTransaction = typeof walletTransactions.$inferSelect;
export type InsertWalletTransaction = typeof walletTransactions.$inferInsert;

/** Per-user in-app notifications. */
export const notifications = mysqlTable(
  "notifications",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 200 }).notNull(),
    body: text("body"),
    isRead: boolean("isRead").notNull().default(false),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    userReadIdx: index("notifications_user_read_idx").on(table.userId, table.isRead),
  }),
);

export type Notification = typeof notifications.$inferSelect;
export type InsertNotification = typeof notifications.$inferInsert;

/**
 * Role catalog. NOTE: authentication continues to use the users.role enum
 * (user/admin) — this table is a reference catalog kept in sync with it.
 */
export const roles = mysqlTable("roles", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 32 }).notNull().unique(),
  description: varchar("description", { length: 255 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Role = typeof roles.$inferSelect;
export type InsertRole = typeof roles.$inferInsert;

/** Referral relationships: referrer <-> referred user. */
export const referrals = mysqlTable(
  "referrals",
  {
    id: int("id").autoincrement().primaryKey(),
    referrerUserId: int("referrerUserId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    referredUserId: int("referredUserId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    referralCode: varchar("referralCode", { length: 32 }).notNull(),
    rewardAmount: decimal("rewardAmount", { precision: 18, scale: 2 }).notNull().default("0.00"),
    status: mysqlEnum("status", ["pending", "paid"]).notNull().default("pending"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    referredUserIdx: uniqueIndex("referrals_referredUser_unique").on(table.referredUserId),
  }),
);

export type Referral = typeof referrals.$inferSelect;
export type InsertReferral = typeof referrals.$inferInsert;

/** Key/value system settings shared with the admin dashboard. */
export const systemSettings = mysqlTable("systemSettings", {
  id: int("id").autoincrement().primaryKey(),
  key: varchar("key", { length: 100 }).notNull().unique(),
  value: text("value").notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type SystemSetting = typeof systemSettings.$inferSelect;
export type InsertSystemSetting = typeof systemSettings.$inferInsert;
