import { protectedProcedure, router } from "../_core/trpc";
import { listNotifications, markAllNotificationsRead } from "../features";

export const notificationsRouter = router({
  /** Protected: current user's notifications (latest first). */
  list: protectedProcedure.query(({ ctx }) => listNotifications(ctx.user.id)),

  /** Protected: mark all of the current user's notifications as read. */
  markAllRead: protectedProcedure.mutation(({ ctx }) =>
    markAllNotificationsRead(ctx.user.id),
  ),
});