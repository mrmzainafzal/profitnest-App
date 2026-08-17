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
import { formatDate, formatMoney, INVESTMENT_STATUS_LABELS, pendingTone } from "@/lib/format";

export default function InvestmentsTab() {
  const colors = useColors();
  const investmentsQ = trpc.investments.list.useQuery();

  return (
    <ScreenContainer className="px-5" edges={["top", "left", "right"]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={investmentsQ.isRefetching} onRefresh={() => investmentsQ.refetch()} tintColor={colors.primary} />
        }
      >
        <View style={styles.header}>
          <Text style={[styles.eyebrow, { color: colors.primary }]}>MY INVESTMENTS</Text>
          <Text style={[styles.title, { color: colors.foreground }]}>Track what is active.</Text>
          <Text style={[styles.subtitle, { color: colors.muted }]}>
            Statuses, dates, and amounts are recorded by the server at the time of purchase.
          </Text>
        </View>

        {investmentsQ.isPending ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={[styles.centerText, { color: colors.muted }]}>Loading investments…</Text>
          </View>
        ) : investmentsQ.error ? (
          <ErrorState message={investmentsQ.error.message} onRetry={() => investmentsQ.refetch()} />
        ) : investmentsQ.data.length === 0 ? (
          <EmptyState
            title="No investments yet"
            body="Start with an active plan to see your investments here. Your balance is debited only when a plan is confirmed."
          />
        ) : (
          <View style={styles.stack}>
            {investmentsQ.data.map((investment) => (
              <Link key={investment.id} href={`/investment/${investment.id}`} asChild>
                <Pressable
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.card,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.topRow}>
                    <Text style={[styles.name, { color: colors.foreground }]}>{investment.planName}</Text>
                    <StatusPill
                      label={INVESTMENT_STATUS_LABELS[investment.status] ?? investment.status}
                      tone={pendingTone(investment.status)}
                    />
                  </View>
                  <View style={styles.amountRow}>
                    <Text style={[styles.amount, { color: colors.foreground }]}>
                      {formatMoney(investment.amount)}
                    </Text>
                    <Text style={[styles.rate, { color: colors.muted }]}>
                      {investment.dailyRate}% daily · {investment.durationDays} days
                    </Text>
                  </View>
                  <View style={styles.datesRow}>
                    <Text style={[styles.date, { color: colors.muted }]}>Start {formatDate(investment.startAt)}</Text>
                    <Text style={[styles.date, { color: colors.muted }]}>End {formatDate(investment.endAt)}</Text>
                  </View>
                </Pressable>
              </Link>
            ))}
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
  subtitle: { fontSize: 14, lineHeight: 21 },
  center: { alignItems: "center", gap: 12, paddingVertical: 60 },
  centerText: { fontSize: 13, fontWeight: "700" },
  stack: { gap: 12 },
  card: { borderRadius: 19, borderWidth: 1, padding: 17, gap: 9 },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  name: { fontSize: 16, fontWeight: "800", flex: 1 },
  amountRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
  amount: { fontSize: 22, lineHeight: 28, fontWeight: "800" },
  rate: { fontSize: 12, fontWeight: "700" },
  datesRow: { flexDirection: "row", justifyContent: "space-between" },
  date: { fontSize: 11 },
  pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
});