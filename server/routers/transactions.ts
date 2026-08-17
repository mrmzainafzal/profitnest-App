import { z } from "zod";
import { protectedProcedure, router } from "../_core/trpc";
import { getTransactionById, listTransactions } from "../features";

export const transactionsRouter = router({
  /** Protected: wallet ledger (deposits, withdrawals, investments, profits...). */
  list: protectedProcedure.query(({ ctx }) => listTransactions(ctx.user.id)),

  /** Protected: a single ledger entry by id (mirrors list row shape). */
  byId: protectedProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .query(({ ctx, input }) => getTransactionById(ctx.user.id, input.id)),
});