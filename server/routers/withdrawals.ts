import { z } from "zod";
import { protectedProcedure, rateLimitedProcedure, router } from "../_core/trpc";
import { createWithdrawal, listWithdrawals } from "../features";
import { moneyAmount } from "../_core/money";

const withdrawalCreateLimit = rateLimitedProcedure({ name: "withdrawals.create", limit: 10, windowMs: 60_000 });

export const withdrawalsRouter = router({
  /** Protected: request a withdrawal (balance is debited only on admin approval). */
  create: protectedProcedure
    .use(withdrawalCreateLimit)
    .input(
      z.object({
        amount: moneyAmount(),
        paymentMethodId: z.number().int().positive().optional(),
        methodName: z.string().min(1).max(100).optional(),
        accountDetails: z.string().min(1).max(2000).optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      createWithdrawal(ctx.user.id, {
        amount: input.amount.toFixed(2),
        paymentMethodId: input.paymentMethodId ?? null,
        methodName: input.methodName ?? null,
        accountDetails: input.accountDetails ?? null,
      }),
    ),

  /** Protected: current user's withdrawal history. */
  list: protectedProcedure.query(({ ctx }) => listWithdrawals(ctx.user.id)),
});