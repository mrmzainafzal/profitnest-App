import { z } from "zod";
import { protectedProcedure, rateLimitedProcedure, router } from "../_core/trpc";
import { createInvestment, getInvestmentById, listInvestments } from "../features";
import { moneyAmount } from "../_core/money";

const investmentCreateLimit = rateLimitedProcedure({ name: "investments.create", limit: 10, windowMs: 60_000 });

export const investmentsRouter = router({
  /** Protected: start an investment in a plan (funds are debited immediately). */
  create: protectedProcedure
    .use(investmentCreateLimit)
    .input(
      z.object({
        planId: z.number().int().positive(),
        amount: moneyAmount(),
      }),
    )
    .mutation(({ ctx, input }) =>
      createInvestment(ctx.user.id, input.planId, input.amount.toFixed(2)),
    ),

  /** Protected: current user's investments. */
  list: protectedProcedure.query(({ ctx }) => listInvestments(ctx.user.id)),

  /** Protected: a single investment by id (mirrors list row shape). */
  byId: protectedProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .query(({ ctx, input }) => getInvestmentById(ctx.user.id, input.id)),
});