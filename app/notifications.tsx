import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { ScreenHeader } from "@/components/screen-header";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { useColors } from "@/hooks/use-colors";
import { trpc } from "@/lib/trpc";
import { formatDateTime } from "@/lib/format";

export default function NotificationsScreen() {
  const colors = useColors();
  const utils = trpc.useUtils();
  const notifQ = trpc.notifications.list.useQuery();
  const markAllRead = trpc.notifications.markAllRead.useMutation({
    onSuccess: () => utils.notifications.list.invalidate(),
  });

  const unreadCount = notifQ.data?.filter((n) => !n.isRead).length ?? 0;

  const onMarkAllRead = () => {
    if (markAllRead.isPending || unreadCount === 0) return;
    markAllRead.mutate();
  };

  return (
    <ScreenContainer className="px-5" edges={["top", "left", "right"]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={notifQ.isRefetching} onRefresh={() => notifQ.refetch()} tintColor={colors.primary} />
        }
      >
        <ScreenHeader
          eyebrow="NOTIFICATIONS"
          title="Stay in the loop."
          subtitle={
            unreadCount > 0
              ? `${unreadCount} unread update${unreadCount === 1 ? "" : "s"}.`
              : "You are all caught up."
          }
          backHref="/(tabs)"
        />

        {unreadCount > 0 ? (
          <Pressable
            accessibilityRole="button"
            onPress={onMarkAllRead}
            disabled={markAllRead.isPending}
            style={({ pressed }) => [styles.markRow, pressed && styles.pressed]}
          >
            {markAllRead.isPending ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Text style={[styles.markText, { color: colors.primary }]}>Mark all as read</Text>
            )}
          </Pressable>
        ) : null}

        {notifQ.isPending ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={[styles.centerText, { color: colors.muted }]}>Loading notifications…</Text>
          </View>
        ) : notifQ.error ? (
          <ErrorState message={notifQ.error.message} onRetry={() => notifQ.refetch()} />
        ) : notifQ.data.length === 0 ? (
          <EmptyState
            title="No notifications yet"
            body="Deposit, withdrawal, investment, and referral updates will appear here."
          />
        ) : (
          <View style={styles.stack}>
            {notifQ.data.map((notification) => (
              <View
                key={notification.id}
                style={[
                  styles.card,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                  !notification.isRead && { borderColor: colors.primary },
                ]}
              >
                <View style={styles.cardRow}>
                  <View style={styles.cardMain}>
                    <Text style={[styles.title, { color: colors.foreground }]}>
                      {notification.title}
                    </Text>
                    <Text style={[styles.date, { color: colors.muted }]}>
                      {formatDateTime(notification.createdAt)}
                    </Text>
                    {notification.body ? (
                      <Text style={[styles.body, { color: colors.muted }]}>{notification.body}</Text>
                    ) : null}
                  </View>
                  {!notification.isRead ? (
                    <View style={[styles.unreadDot, { backgroundColor: colors.primary }]} />
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 20, paddingBottom: 36, gap: 16 },
  markRow: { alignItems: "center", paddingVertical: 4 },
  markText: { fontSize: 13, fontWeight: "800" },
  center: { alignItems: "center", gap: 12, paddingVertical: 60 },
  centerText: { fontSize: 13, fontWeight: "700" },
  stack: { gap: 10 },
  card: { borderRadius: 17, borderWidth: 1, padding: 15 },
  cardRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  cardMain: { flex: 1, gap: 4 },
  title: { fontSize: 14, fontWeight: "800" },
  date: { fontSize: 11 },
  body: { fontSize: 13, lineHeight: 19, marginTop: 2 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, marginTop: 4 },
  pressed: { opacity: 0.7 },
});