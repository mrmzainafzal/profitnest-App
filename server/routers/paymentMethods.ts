import { z } from "zod";
import { publicProcedure, router } from "../_core/trpc";
import { listPaymentMethods } from "../features";

export const paymentMethodsRouter = router({
  /** Public: catalog of active payment methods for deposits and withdrawals. */
  list: publicProcedure
    .input(z.object({ activeOnly: z.boolean().default(true) }).optional())
    .query(({ input }) => listPaymentMethods(input?.activeOnly ?? true)),
});