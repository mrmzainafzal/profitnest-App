import { Link } from "expo-router";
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
import { ErrorState } from "@/components/error-state";
import { StatusPill } from "@/components/status-pill";
import { useColors } from "@/hooks/use-colors";
import { trpc } from "@/lib/trpc";
import {
  formatDateTime,
  formatMoney,
  transactionTone,
  TRANSACTION_TYPE_LABELS,
} from "@/lib/format";

const CREDIT_TYPES = new Set(["deposit", "profit", "referral", "adjustment"]);

const quickActions = [
  { label: "Deposit", route: "/deposit" as const, tone: "primary" },
  { label: "Invest", route: "/plans" as const, tone: "dark" },
  { label: "Withdraw", route: "/withdraw" as const, tone: "dark" },
  { label: "Transactions", route: "/transactions" as const, tone: "dark" },
];

function SummaryCard({
  label,
  value,
  hint,
  loading,
}: {
  label: string;
  value: string;
  hint?: string;
  loading?: boolean;
}) {
  const colors = useColors();
  return (
    <View style={[styles.summaryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.summaryLabel, { color: colors.muted }]}>{label}</Text>
      <Text style={[styles.summaryValue, { color: colors.foreground }]}>
        {loading ? "—" : value}
      </Text>
      {hint ? <Text style={[styles.summaryHint, { color: colors.muted }]}>{hint}</Text> : null}
    </View>
  );
}

export default function HomeScreen() {
  const colors = useColors();
  const walletQ = trpc.wallet.get.useQuery();
  const summaryQ = trpc.wallet.summary.useQuery();
  const txQ = trpc.transactions.list.useQuery();
  const notifQ = trpc.notifications.list.useQuery();

  const hasData = Boolean(walletQ.data || summaryQ.data);
  const loading = (walletQ.isPending || summaryQ.isPending) && !hasData;
  const refreshing =
    walletQ.isRefetching || summaryQ.isRefetching || txQ.isRefetching || notifQ.isRefetching;
  const errorMessage = walletQ.error?.message ?? summaryQ.error?.message ?? null;

  const onRefresh = () => {
    walletQ.refetch();
    summaryQ.refetch();
    txQ.refetch();
    notifQ.refetch();
  };
  const onRetry = () => {
    walletQ.refetch();
    summaryQ.refetch();
  };

  const wallet = walletQ.data;
  const summary = summaryQ.data;
  const currency = wallet?.currency ?? "USD";
  const unreadCount = notifQ.data?.filter((n) => !n.isRead).length ?? 0;
  const recent = txQ.data?.slice(0, 5) ?? [];
  const latestNotification = notifQ.data?.[0] ?? null;
  const balance = summary?.availableBalance ?? wallet?.balance ?? null;

  return (
    <ScreenContainer className="px-5" edges={["top", "left", "right"]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
        }
      >
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.eyebrow, { color: colors.primary }]}>PROFITNEST</Text>
            <Text style={[styles.title, { color: colors.foreground }]}>Your wealth, clearly.</Text>
          </View>
          <Link href="/notifications" asChild>
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.notificationButton,
                { backgroundColor: colors.surface, borderColor: colors.border },
                pressed && styles.pressed,
              ]}
            >
              <View>
                <Text style={[styles.notificationIcon, { color: colors.foreground }]}>○</Text>
                {unreadCount > 0 ? (
                  <View style={[styles.badge, { backgroundColor: colors.primary }]}>
                    <Text style={styles.badgeText}>{unreadCount > 9 ? "9+" : unreadCount}</Text>
                  </View>
                ) : (
                  <View style={[styles.notificationDot, { backgroundColor: colors.primary }]} />
                )}
              </View>
            </Pressable>
          </Link>
        </View>

        {errorMessage && !hasData ? (
          <ErrorState message={errorMessage} onRetry={onRetry} />
        ) : null}

        {hasData && (txQ.error || notifQ.error) ? (
          <View style={[styles.inlineError, { backgroundColor: colors.surface, borderColor: colors.warning }]}>
            <Text style={[styles.inlineErrorText, { color: colors.muted }]}>
              Some sections failed to refresh.
            </Text>
            <Pressable onPress={onRefresh}>
              <Text style={[styles.inlineErrorRetry, { color: colors.primary }]}>Retry</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={[styles.heroCard, { backgroundColor: "#0B1220" }]}>
          <View style={styles.heroTopRow}>
            <Text style={styles.heroLabel}>AVAILABLE BALANCE</Text>
            <View style={styles.heroStatusRow}>
              {refreshing ? <ActivityIndicator size="small" color="#28C77A" /> : null}
              <Text style={styles.heroStatus}>VERIFIED</Text>
            </View>
          </View>
          <Text style={styles.heroAmount}>
            {loading ? "—" : formatMoney(balance, currency)}
          </Text>
          <Text style={styles.heroCaption}>
            {loading
              ? "Fetching your live balance…"
              : "Balances are recorded in your server-backed ledger."}
          </Text>
          <Link href="/wallet" asChild>
            <Pressable style={({ pressed }) => [styles.heroAction, pressed && styles.pressed]}>
              <Text style={styles.heroActionText}>Open wallet</Text>
              <Text style={styles.heroArrow}>→</Text>
            </Pressable>
          </Link>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Overview</Text>
          <Text style={[styles.sectionMeta, { color: colors.muted }]}>Live from API</Text>
        </View>
        <View style={styles.summaryGrid}>
          <SummaryCard label="Pending balance" value={formatMoney(summary?.pendingDeposits, currency)} loading={loading} />
          <SummaryCard label="Total invested" value={formatMoney(summary?.totalInvested, currency)} loading={loading} hint={summary ? `${summary.activeInvestments} active` : undefined} />
          <SummaryCard label="Total earnings" value={formatMoney(summary?.totalEarnings, currency)} loading={loading} />
          <SummaryCard label="Referral earnings" value={formatMoney(summary?.referralEarnings, currency)} loading={loading} />
        </View>

        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Quick actions</Text>
        </View>
        <View style={styles.actionGrid}>
          {quickActions.map((action) => (
            <Link key={action.label} href={action.route} asChild>
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.actionButton,
                  {
                    backgroundColor: action.tone === "primary" ? colors.primary : colors.surface,
                    borderColor: action.tone === "primary" ? colors.primary : colors.border,
                  },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.actionText, { color: action.tone === "primary" ? "#07150E" : colors.foreground }]}>{action.label}</Text>
                <Text style={[styles.actionArrow, { color: action.tone === "primary" ? "#07150E" : colors.muted }]}>↗</Text>
              </Pressable>
            </Link>
          ))}
        </View>

        <View style={[styles.noticeCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.noticeMark, { backgroundColor: unreadCount > 0 ? colors.primary : colors.warning }]} />
          <View style={styles.noticeCopy}>
            <Text style={[styles.noticeTitle, { color: colors.foreground }]}>
              {latestNotification ? latestNotification.title : "Stay informed"}
            </Text>
            <Text style={[styles.noticeBody, { color: colors.muted }]} numberOfLines={2}>
              {latestNotification
                ? latestNotification.body ?? "View your full notification center."
                : "Announcements and verified account updates will appear here."}
            </Text>
          </View>
          <Link href="/notifications" asChild>
            <Pressable accessibilityRole="button">
              <Text style={[styles.noticeLink, { color: colors.primary }]}>
                {unreadCount > 0 ? `${unreadCount} new` : "View"}
              </Text>
            </Pressable>
          </Link>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Recent activity</Text>
          <Link href="/transactions">
            <Text style={[styles.sectionMeta, { color: colors.primary }]}>See all</Text>
          </Link>
        </View>
        {txQ.isPending && recent.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={[styles.emptyBody, { color: colors.muted }]}>Loading your ledger…</Text>
          </View>
        ) : recent.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>No activity yet</Text>
            <Text style={[styles.emptyBody, { color: colors.muted }]}>
              Verified deposits, investments, earnings, and withdrawals will be recorded in your ledger.
            </Text>
          </View>
        ) : (
          <View style={[styles.listCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {recent.map((tx, index) => {
              const isCredit = CREDIT_TYPES.has(tx.type);
              return (
                <Link key={tx.id} href={`/transaction/${tx.id}`} asChild>
                  <Pressable
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.txRow,
                      index > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.txMain}>
                      <StatusPill label={TRANSACTION_TYPE_LABELS[tx.type] ?? tx.type} tone={transactionTone(tx.type)} />
                      <Text style={[styles.txDesc, { color: colors.muted }]} numberOfLines={1}>
                        {tx.description ?? "Ledger entry"}
                      </Text>
                      <Text style={[styles.txDate, { color: colors.muted }]}>
                        {formatDateTime(tx.createdAt)}
                      </Text>
                    </View>
                    <View style={styles.txAmountWrap}>
                      <Text style={[styles.txAmount, { color: isCredit ? colors.success : colors.foreground }]}>
                        {isCredit ? "+" : "−"}{formatMoney(tx.amount, currency)}
                      </Text>
                      <Text style={[styles.txBalance, { color: colors.muted }]}>
                        {formatMoney(tx.balanceAfter, currency)}
                      </Text>
                    </View>
                  </Pressable>
                </Link>
              );
            })}
          </View>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 20, paddingBottom: 32, gap: 22 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  eyebrow: { fontSize: 12, fontWeight: "800", letterSpacing: 2.2 },
  title: { marginTop: 5, fontSize: 26, lineHeight: 32, fontWeight: "800" },
  notificationButton: { width: 46, height: 46, borderRadius: 16, borderWidth: 1, alignItems: "center", justifyContent: "center", position: "relative" },
  notificationIcon: { fontSize: 26, lineHeight: 28 },
  notificationDot: { position: "absolute", right: 1, top: 1, width: 7, height: 7, borderRadius: 4 },
  badge: { position: "absolute", right: -8, top: -6, minWidth: 17, height: 17, borderRadius: 9, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 },
  badgeText: { color: "#FFF", fontSize: 10, fontWeight: "800" },
  heroCard: { borderRadius: 24, padding: 22, minHeight: 190 },
  heroTopRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  heroStatusRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  heroLabel: { color: "#91A0B5", fontSize: 11, fontWeight: "800", letterSpacing: 1.5 },
  heroStatus: { color: "#28C77A", fontSize: 10, fontWeight: "800", letterSpacing: 1.3 },
  heroAmount: { color: "#F4F7FB", fontSize: 42, lineHeight: 50, fontWeight: "800", marginTop: 18 },
  heroCaption: { color: "#91A0B5", fontSize: 13, lineHeight: 19, maxWidth: 300 },
  heroAction: { marginTop: 18, flexDirection: "row", alignItems: "center", gap: 8 },
  heroActionText: { color: "#28C77A", fontSize: 14, fontWeight: "800" },
  heroArrow: { color: "#28C77A", fontSize: 18 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  sectionTitle: { fontSize: 18, fontWeight: "800" },
  sectionMeta: { fontSize: 12, fontWeight: "700" },
  summaryGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  summaryCard: { width: "48.4%", borderRadius: 17, borderWidth: 1, padding: 15, minHeight: 106 },
  summaryLabel: { fontSize: 12, lineHeight: 16 },
  summaryValue: { fontSize: 22, lineHeight: 28, fontWeight: "800", marginTop: 8 },
  summaryHint: { fontSize: 10, marginTop: 4 },
  actionGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  actionButton: { width: "48.4%", minHeight: 52, borderRadius: 16, borderWidth: 1, paddingHorizontal: 15, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  actionText: { fontSize: 14, fontWeight: "800" },
  actionArrow: { fontSize: 17 },
  noticeCard: { borderRadius: 18, borderWidth: 1, padding: 16, flexDirection: "row", alignItems: "center", gap: 12 },
  noticeMark: { width: 9, height: 38, borderRadius: 5 },
  noticeCopy: { flex: 1 },
  noticeTitle: { fontSize: 14, fontWeight: "800" },
  noticeBody: { fontSize: 12, lineHeight: 18, marginTop: 3 },
  noticeLink: { fontSize: 13, fontWeight: "800" },
  emptyCard: { borderRadius: 18, borderWidth: 1, padding: 18, gap: 8 },
  inlineError: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 15,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  inlineErrorText: { fontSize: 12, lineHeight: 17, flex: 1 },
  inlineErrorRetry: { fontSize: 13, fontWeight: "800" },
  emptyTitle: { fontSize: 15, fontWeight: "800" },
  emptyBody: { fontSize: 13, lineHeight: 19, marginTop: 6 },
  listCard: { borderRadius: 18, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 4 },
  txRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 13, gap: 10 },
  txMain: { flex: 1, gap: 3 },
  txDesc: { fontSize: 12, lineHeight: 16 },
  txDate: { fontSize: 11 },
  txAmountWrap: { alignItems: "flex-end", gap: 2 },
  txAmount: { fontSize: 15, fontWeight: "800" },
  txBalance: { fontSize: 11 },
  pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
});