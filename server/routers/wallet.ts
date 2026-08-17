import { protectedProcedure, router } from "../_core/trpc";
import { getWallet, getWalletSummary } from "../features";

export const walletRouter = router({
  /** Protected: current user's wallet balance. */
  get: protectedProcedure.query(async ({ ctx }) => getWallet(ctx.user.id)),

  /** Protected: server-computed dashboard summary (balances, pending, invested, earnings). */
  summary: protectedProcedure.query(async ({ ctx }) => getWalletSummary(ctx.user.id)),
});