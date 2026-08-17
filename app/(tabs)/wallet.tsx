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
import { EmptyState } from "@/components/empty-state";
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

export default function WalletTab() {
  const colors = useColors();
  const walletQ = trpc.wallet.get.useQuery();
  const summaryQ = trpc.wallet.summary.useQuery();
  const txQ = trpc.transactions.list.useQuery();
  const depositsQ = trpc.deposits.list.useQuery();

  const loading = (walletQ.isPending || summaryQ.isPending) && !walletQ.data;
  const refreshing = walletQ.isRefetching || summaryQ.isRefetching || txQ.isRefetching || depositsQ.isRefetching;
  const errorMessage = walletQ.error?.message ?? summaryQ.error?.message ?? null;

  const onRefresh = () => {
    walletQ.refetch();
    summaryQ.refetch();
    txQ.refetch();
    depositsQ.refetch();
  };

  const wallet = walletQ.data;
  const summary = summaryQ.data;
  const currency = wallet?.currency ?? "USD";
  const recent = txQ.data?.slice(0, 6) ?? [];
  const hasPendingDeposits = Number(summary?.pendingDeposits ?? 0) > 0;
  const hasPendingWithdrawals = Number(summary?.pendingWithdrawals ?? 0) > 0;

  return (
    <ScreenContainer className="px-5" edges={["top", "left", "right"]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
        }
      >
        <View style={styles.header}>
          <Text style={[styles.eyebrow, { color: colors.primary }]}>WALLET</Text>
          <Text style={[styles.title, { color: colors.foreground }]}>Your money, accounted for.</Text>
        </View>

        <View style={[styles.heroCard, { backgroundColor: "#0B1220" }]}>
          <View style={styles.heroTopRow}>
            <Text style={styles.heroLabel}>AVAILABLE BALANCE</Text>
            {refreshing ? <ActivityIndicator size="small" color="#28C77A" /> : null}
          </View>
          <Text style={styles.heroAmount}>
            {loading ? "—" : formatMoney(summary?.availableBalance ?? wallet?.balance, currency)}
          </Text>
          <Text style={styles.heroCaption}>
            Every change is written to an immutable ledger entry by the server.
          </Text>
        </View>

        {errorMessage && !walletQ.data ? (
          <ErrorState message={errorMessage} onRetry={onRefresh} />
        ) : null}

        {walletQ.data && (summaryQ.error || txQ.error) ? (
          <View style={[styles.inlineError, { backgroundColor: colors.surface, borderColor: colors.warning }]}>
            <Text style={[styles.inlineErrorText, { color: colors.muted }]}>
              Some wallet data failed to refresh.
            </Text>
            <Pressable onPress={onRefresh}>
              <Text style={[styles.inlineErrorRetry, { color: colors.primary }]}>Retry</Text>
            </Pressable>
          </View>
        ) : null}

        {hasPendingDeposits || hasPendingWithdrawals ? (
          <View style={styles.pendingRow}>
            {hasPendingDeposits ? (
              <StatusPill label={`Deposits pending: ${formatMoney(summary?.pendingDeposits, currency)}`} tone="warning" />
            ) : null}
            {hasPendingWithdrawals ? (
              <StatusPill label={`Withdrawals pending: ${formatMoney(summary?.pendingWithdrawals, currency)}`} tone="warning" />
            ) : null}
          </View>
        ) : null}

        <View style={styles.actionGrid}>
          <Link href="/deposit" asChild>
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.actionButton,
                { backgroundColor: colors.primary, borderColor: colors.primary },
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.actionTextPrimary}>Deposit</Text>
              <Text style={styles.actionArrowPrimary}>↗</Text>
            </Pressable>
          </Link>
          <Link href="/withdraw" asChild>
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.actionButton,
                { backgroundColor: colors.surface, borderColor: colors.border },
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.actionText, { color: colors.foreground }]}>Withdraw</Text>
              <Text style={[styles.actionArrow, { color: colors.muted }]}>↗</Text>
            </Pressable>
          </Link>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Deposit requests</Text>
          <Link href="/deposit">
            <Text style={[styles.sectionMeta, { color: colors.primary }]}>New deposit</Text>
          </Link>
        </View>

        {depositsQ.isError ? (
          <EmptyState
            title="Could not load deposits"
            body={depositsQ.error.message}
          />
        ) : depositsQ.data?.length ? (
          <View style={[styles.listCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {depositsQ.data.slice(0, 5).map((dep, index) => (
              <View
                key={dep.id}
                style={[styles.txRow, index > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}
              >
                <View style={styles.txMain}>
                  <View style={styles.depositTop}>
                    <Text style={[styles.depositAmount, { color: colors.foreground }]}>
                      {formatMoney(dep.amount, currency)}
                    </Text>
                    <StatusPill
                      label={dep.status}
                      tone={dep.status === "approved" ? "success" : dep.status === "rejected" ? "error" : "warning"}
                    />
                  </View>
                  <Text style={[styles.txDesc, { color: colors.muted }]} numberOfLines={1}>
                    {dep.methodName ?? "Payment method"} · {dep.transactionId ?? `#${dep.id}`}
                  </Text>
                  <Text style={[styles.txDate, { color: colors.muted }]}>
                    {formatDateTime(dep.createdAt)}
                  </Text>
                  {dep.status === "rejected" && dep.rejectionReason ? (
                    <Text style={[styles.depositReason, { color: colors.error }]} numberOfLines={2}>
                      Reason: {dep.rejectionReason}
                    </Text>
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        ) : depositsQ.isPending ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : (
          <EmptyState
            title="No deposit requests"
            body="Transfers you submit for verification will appear here with their status."
          />
        )}

        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Recent ledger</Text>
          <Link href="/transactions">
            <Text style={[styles.sectionMeta, { color: colors.primary }]}>See all</Text>
          </Link>
        </View>

        {recent.length === 0 ? (
          txQ.isPending ? (
            <View style={styles.center}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : (
            <EmptyState
              title="No entries yet"
              body="Deposits, investments, earnings, and withdrawals will appear here as verified ledger entries."
            />
          )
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
  content: { paddingTop: 20, paddingBottom: 32, gap: 20 },
  header: { gap: 6 },
  eyebrow: { fontSize: 12, fontWeight: "800", letterSpacing: 2 },
  title: { fontSize: 30, lineHeight: 36, fontWeight: "800" },
  heroCard: { borderRadius: 24, padding: 22, minHeight: 168 },
  heroTopRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  heroLabel: { color: "#91A0B5", fontSize: 11, fontWeight: "800", letterSpacing: 1.5 },
  heroAmount: { color: "#F4F7FB", fontSize: 40, lineHeight: 48, fontWeight: "800", marginTop: 16 },
  heroCaption: { color: "#91A0B5", fontSize: 13, lineHeight: 19, marginTop: 10 },
  pendingRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  depositTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  depositAmount: { fontSize: 15, fontWeight: "800" },
  depositReason: { fontSize: 12, fontWeight: "700", marginTop: 2 },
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
  actionGrid: { flexDirection: "row", gap: 10 },
  actionButton: {
    flex: 1,
    minHeight: 54,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  actionText: { fontSize: 14, fontWeight: "800" },
  actionArrow: { fontSize: 17 },
  actionTextPrimary: { color: "#07150E", fontSize: 14, fontWeight: "800" },
  actionArrowPrimary: { color: "#07150E", fontSize: 17 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginTop: 2 },
  sectionTitle: { fontSize: 18, fontWeight: "800" },
  sectionMeta: { fontSize: 12, fontWeight: "700" },
  center: { alignItems: "center", paddingVertical: 30 },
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