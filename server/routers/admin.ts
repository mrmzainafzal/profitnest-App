import { z } from "zod";
import { adminProcedure, rateLimitedProcedure, router } from "../_core/trpc";
import { moneyAmount, nonNegativeMoney, percentRate } from "../_core/money";
import {
  approveDeposit,
  approveWithdrawal,
  completeInvestment,
  createPaymentMethod,
  createPlan,
  getAdminStats,
  getSettings,
  getUserAdminDetail,
  listAdminUsers,
  listAllDeposits,
  listAllInvestments,
  listAllNotifications,
  listAllTransactions,
  listAllWithdrawals,
  listPendingDeposits,
  listPendingWithdrawals,
  listPaymentMethods,
  listPlans,
  listReferrals,
  rejectDeposit,
  rejectWithdrawal,
  sendNotification,
  setPaymentMethodActive,
  setPlanActive,
  updatePaymentMethod,
  updatePlan,
  upsertSetting,
} from "../features";

const idNote = z.object({
  id: z.number().int().positive(),
  note: z.string().min(0).max(500).optional(),
});

const paginationBase = z.object({
  limit: z.number().int().min(1).max(100).default(50),
  offset: z.number().int().min(0).default(0),
});

const pagination = paginationBase.optional();

const planInput = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().max(1000).optional().nullable(),
  minAmount: nonNegativeMoney(),
  maxAmount: nonNegativeMoney(),
  dailyRate: percentRate,
  durationDays: z.number().int().min(1).max(3650),
  isActive: z.boolean().optional(),
});

const planUpdateInput = planInput
  .partial()
  .refine((v) => Object.keys(v).length > 0, "At least one field is required");

const planIdInput = z.object({ id: z.number().int().positive() });

const paymentMethodInput = z.object({
  name: z.string().trim().min(1).max(100),
  type: z.string().trim().min(1).max(32),
  accountTitle: z.string().max(200).optional().nullable(),
  accountNumber: z.string().max(100).optional().nullable(),
  iban: z
    .string()
    .max(34)
    .refine((v) => /^[A-Za-z0-9]*$/.test(v), "IBAN may only contain letters and digits")
    .optional()
    .nullable(),
  accountDetails: z.string().max(2000).optional().nullable(),
  instructions: z.string().max(2000).optional().nullable(),
  isActive: z.boolean().optional(),
});

const paymentMethodUpdateInput = paymentMethodInput
  .partial()
  .refine((v) => Object.keys(v).length > 0, "At least one field is required");

// Harden the money-moving admin actions against runaway/compromised clients.
const approveLimit = rateLimitedProcedure({ name: "admin.approve", limit: 60, windowMs: 60_000 });
const rejectLimit = rateLimitedProcedure({ name: "admin.reject", limit: 60, windowMs: 60_000 });

export const adminRouter = router({
  /** Admin: list users. */
  users: {
    list: adminProcedure
      .input(pagination)
      .query(({ input }) => listAdminUsers(input?.limit ?? 50, input?.offset ?? 0)),
    stats: adminProcedure.query(() => getAdminStats()),
    /** Admin: detail view for one user (wallet + financial history). */
    byId: adminProcedure
      .input(planIdInput)
      .query(({ input }) => getUserAdminDetail(input.id)),
  },

  deposits: {
    listPending: adminProcedure.query(() => listPendingDeposits()),
    /**
     * Admin: every deposit request, pending first, newest inside each group.
     * Supports status / payment method / free-text search (transaction ID,
     * user name, user id).
     */
    listAll: adminProcedure
      .input(
        paginationBase
          .extend({
            status: z.enum(["pending", "approved", "rejected"]).optional(),
            paymentMethodId: z.number().int().positive().optional(),
            search: z.string().trim().max(100).optional(),
          })
          .optional(),
      )
      .query(({ input }) =>
        listAllDeposits({
          limit: input?.limit ?? 50,
          offset: input?.offset ?? 0,
          status: input?.status,
          paymentMethodId: input?.paymentMethodId,
          search: input?.search || undefined,
        }),
      ),
    approve: adminProcedure
      .use(approveLimit)
      .input(idNote)
      .mutation(({ input }) => approveDeposit(input.id, input.note)),
    /** Rejection requires a reason: it is stored and shown to the user. */
    reject: adminProcedure
      .use(rejectLimit)
      .input(
        z.object({
          id: z.number().int().positive(),
          note: z.string().trim().min(1).max(500),
        }),
      )
      .mutation(({ input }) => rejectDeposit(input.id, input.note)),
  },

  withdrawals: {
    listPending: adminProcedure.query(() => listPendingWithdrawals()),
    /**
     * Admin: every withdrawal request, pending first, newest inside each group.
     * Supports an optional status filter.
     */
    listAll: adminProcedure
      .input(
        paginationBase
          .extend({
            status: z.enum(["pending", "approved", "rejected"]).optional(),
          })
          .optional(),
      )
      .query(({ input }) =>
        listAllWithdrawals({
          limit: input?.limit ?? 50,
          offset: input?.offset ?? 0,
          status: input?.status,
        }),
      ),
    approve: adminProcedure
      .use(approveLimit)
      .input(idNote)
      .mutation(({ input }) => approveWithdrawal(input.id, input.note)),
    /** Rejection requires a reason: it is stored and shown to the user. */
    reject: adminProcedure
      .use(rejectLimit)
      .input(
        z.object({
          id: z.number().int().positive(),
          note: z.string().trim().min(1).max(500),
        }),
      )
      .mutation(({ input }) => rejectWithdrawal(input.id, input.note)),
  },

  investments: {
    /** Admin: every investment, newest first. */
    listAll: adminProcedure
      .input(pagination)
      .query(({ input }) => listAllInvestments(input?.limit ?? 50, input?.offset ?? 0)),
    complete: adminProcedure
      .input(planIdInput)
      .mutation(({ input }) => completeInvestment(input.id)),
  },

  transactions: {
    /** Admin: full wallet ledger, newest first. */
    listAll: adminProcedure
      .input(pagination)
      .query(({ input }) => listAllTransactions(input?.limit ?? 50, input?.offset ?? 0)),
  },

  referrals: {
    /** Admin: referral relationships with user names. */
    list: adminProcedure.query(() => listReferrals()),
  },

  plans: {
    /** Admin: all plans, including inactive ones. */
    list: adminProcedure.query(() => listPlans(false)),
    create: adminProcedure.input(planInput).mutation(({ input }) =>
      createPlan({
        name: input.name,
        description: input.description ?? null,
        minAmount: input.minAmount.toFixed(2),
        maxAmount: input.maxAmount.toFixed(2),
        dailyRate: input.dailyRate.toFixed(4),
        durationDays: input.durationDays,
        isActive: input.isActive ?? true,
      }),
    ),
    update: adminProcedure
      .input(planIdInput.merge(planUpdateInput))
      .mutation(({ input }) =>
        updatePlan(input.id, {
          name: input.name,
          description: input.description,
          minAmount: input.minAmount !== undefined ? input.minAmount.toFixed(2) : undefined,
          maxAmount: input.maxAmount !== undefined ? input.maxAmount.toFixed(2) : undefined,
          dailyRate: input.dailyRate !== undefined ? input.dailyRate.toFixed(4) : undefined,
          durationDays: input.durationDays,
          isActive: input.isActive,
        }),
      ),
    toggle: adminProcedure
      .input(planIdInput.extend({ isActive: z.boolean() }))
      .mutation(({ input }) => setPlanActive(input.id, input.isActive)),
  },

  paymentMethods: {
    list: adminProcedure
      .input(z.object({ activeOnly: z.boolean().default(true) }).optional())
      .query(({ input }) => listPaymentMethods(input?.activeOnly ?? true)),
    create: adminProcedure.input(paymentMethodInput).mutation(({ input }) => createPaymentMethod(input)),
    update: adminProcedure
      .input(planIdInput.merge(paymentMethodUpdateInput))
      .mutation(({ input }) => updatePaymentMethod(input.id, input)),
    toggle: adminProcedure
      .input(planIdInput.extend({ isActive: z.boolean() }))
      .mutation(({ input }) => setPaymentMethodActive(input.id, input.isActive)),
  },

  notifications: {
    /** Admin: every notification, newest first. */
    listAll: adminProcedure
      .input(pagination)
      .query(({ input }) => listAllNotifications(input?.limit ?? 50, input?.offset ?? 0)),
    /** Admin: send to one user, or to every user when userId is omitted. */
    send: adminProcedure
      .input(
        z.object({
          userId: z.number().int().positive().optional().nullable(),
          title: z.string().trim().min(1).max(200),
          body: z.string().max(2000).optional().nullable(),
        }),
      )
      .mutation(({ input }) =>
        sendNotification({
          userId: input.userId ?? null,
          title: input.title,
          body: input.body ?? null,
        }),
      ),
  },

  settings: {
    get: adminProcedure.query(() => getSettings()),
    set: adminProcedure
      .input(
        z.object({
          key: z.string().trim().min(1).max(100),
          value: z.string().max(5000),
        }),
      )
      .mutation(({ input }) => upsertSetting(input.key, input.value)),
  },
});