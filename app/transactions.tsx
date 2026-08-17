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
import { ScreenHeader } from "@/components/screen-header";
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

export default function TransactionsScreen() {
  const colors = useColors();
  const txQ = trpc.transactions.list.useQuery();
  const walletQ = trpc.wallet.get.useQuery();
  const currency = walletQ.data?.currency ?? "USD";

  return (
    <ScreenContainer className="px-5" edges={["top", "left", "right"]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={txQ.isRefetching} onRefresh={() => txQ.refetch()} tintColor={colors.primary} />
        }
      >
        <ScreenHeader
          eyebrow="TRANSACTIONS"
          title="A clear activity trail."
          subtitle="Every balance change appears here as an immutable ledger entry. Amounts are never estimated."
          backHref="/wallet"
        />

        {txQ.isPending ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={[styles.centerText, { color: colors.muted }]}>Loading ledger…</Text>
          </View>
        ) : txQ.error ? (
          <ErrorState message={txQ.error.message} onRetry={() => txQ.refetch()} />
        ) : txQ.data.length === 0 ? (
          <EmptyState
            title="No transactions yet"
            body="Deposits, investments, earnings, and withdrawals will all be recorded here by the server."
          />
        ) : (
          <View style={[styles.listCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {txQ.data.map((tx, index) => {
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
                        Balance {formatMoney(tx.balanceAfter, currency)}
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
  content: { paddingTop: 20, paddingBottom: 36, gap: 16 },
  center: { alignItems: "center", gap: 12, paddingVertical: 60 },
  centerText: { fontSize: 13, fontWeight: "700" },
  listCard: { borderRadius: 18, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 4 },
  txRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 14, gap: 10 },
  txMain: { flex: 1, gap: 3 },
  txDesc: { fontSize: 12, lineHeight: 16 },
  txDate: { fontSize: 11 },
  txAmountWrap: { alignItems: "flex-end", gap: 2 },
  txAmount: { fontSize: 15, fontWeight: "800" },
  txBalance: { fontSize: 11 },
  pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
});