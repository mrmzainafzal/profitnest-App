import { z } from "zod";
import { publicProcedure, router } from "../_core/trpc";
import { listPlans } from "../features";

export const plansRouter = router({
  /** Public: list available investment plans. */
  list: publicProcedure
    .input(z.object({ activeOnly: z.boolean().default(true) }).optional())
    .query(({ input }) => listPlans(input?.activeOnly ?? true)),
});