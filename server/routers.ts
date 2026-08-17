import { COOKIE_NAME } from "../shared/const.js";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { adminRouter } from "./routers/admin";
import { depositsRouter } from "./routers/deposits";
import { investmentsRouter } from "./routers/investments";
import { notificationsRouter } from "./routers/notifications";
import { paymentMethodsRouter } from "./routers/paymentMethods";
import { plansRouter } from "./routers/plans";
import { transactionsRouter } from "./routers/transactions";
import { walletRouter } from "./routers/wallet";
import { withdrawalsRouter } from "./routers/withdrawals";

export const appRouter = router({
  // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  wallet: walletRouter,
  plans: plansRouter,
  paymentMethods: paymentMethodsRouter,
  deposits: depositsRouter,
  withdrawals: withdrawalsRouter,
  investments: investmentsRouter,
  transactions: transactionsRouter,
  notifications: notificationsRouter,
  admin: adminRouter,
});

export type AppRouter = typeof appRouter;
