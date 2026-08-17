import { NOT_ADMIN_ERR_MSG, UNAUTHED_ERR_MSG } from "../../shared/const.js";
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import type { TrpcContext } from "./context";
import { rateLimitHit } from "./rateLimit";
import type { User } from "../../drizzle/schema";

const t = initTRPC.context<TrpcContext>().create({
  transformer: superjson,
});

export const router = t.router;
export const publicProcedure = t.procedure;

const requireUser = t.middleware(async (opts) => {
  const { ctx, next } = opts;

  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }

  return next({
    ctx: {
      ...ctx,
      user: ctx.user,
    },
  });
});

export const protectedProcedure = t.procedure.use(requireUser);

export const adminProcedure = t.procedure.use(
  t.middleware(async (opts) => {
    const { ctx, next } = opts;

    if (!ctx.user || ctx.user.role !== "admin") {
      throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }

    return next({
      ctx: {
        ...ctx,
        user: ctx.user,
      },
    });
  }),
);

type AuthenticatedCtx = TrpcContext & { user: User };

/**
 * Throttle a procedure by (namespace, identity): per-user for authenticated
 * routes, per-IP as a fallback. Exceeding `limit` hits within `windowMs`
 * raises TOO_MANY_REQUESTS. Run on top of protectedProcedure/adminProcedure,
 * which already guarantee a non-null `user`.
 */
export function rateLimitedProcedure({
  name,
  limit,
  windowMs,
}: {
  name: string;
  limit: number;
  windowMs: number;
}) {
  return t.middleware<AuthenticatedCtx>(async (opts) => {
    const { ctx, next } = opts;
    const user = ctx.user!;
    const identity = `u:${user.id}`;
    if (rateLimitHit(`${name}:${identity}`, limit, windowMs)) {
      throw new TRPCError({
        code: "TOO_MANY_REQUESTS",
        message: "Too many requests — please try again in a moment.",
      });
    }
    return next({ ctx });
  });
}
