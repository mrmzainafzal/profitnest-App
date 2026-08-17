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
import { formatMoney } from "@/lib/format";

export default function PlansTab() {
  const colors = useColors();
  const plansQ = trpc.plans.list.useQuery({ activeOnly: true });

  return (
    <ScreenContainer className="px-5" edges={["top", "left", "right"]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={plansQ.isRefetching} onRefresh={() => plansQ.refetch()} tintColor={colors.primary} />
        }
      >
        <View style={styles.header}>
          <Text style={[styles.eyebrow, { color: colors.primary }]}>INVESTMENT PLANS</Text>
          <Text style={[styles.title, { color: colors.foreground }]}>Choose with clarity.</Text>
          <Text style={[styles.subtitle, { color: colors.muted }]}>
            Amounts, terms, and availability are always fetched from the secure API.
          </Text>
        </View>

        {plansQ.isPending ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={[styles.centerText, { color: colors.muted }]}>Loading plans…</Text>
          </View>
        ) : plansQ.error ? (
          <ErrorState message={plansQ.error.message} onRetry={() => plansQ.refetch()} />
        ) : plansQ.data.length === 0 ? (
          <EmptyState
            title="No active plans"
            body="Your administrator has not published any investment plans yet. Check back soon."
          />
        ) : (
          <View style={styles.stack}>
            {plansQ.data.map((plan) => (
              <Link key={plan.id} href={`/plan/${plan.id}`} asChild>
                <Pressable
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.planCard,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.planTopRow}>
                    <Text style={[styles.planName, { color: colors.foreground }]}>{plan.name}</Text>
                    <StatusPill label="Active" tone="success" />
                  </View>
                  <Text style={[styles.planDescription, { color: colors.muted }]} numberOfLines={2}>
                    {plan.description ?? "Terms are provided by your administrator."}
                  </Text>
                  <View style={styles.planStats}>
                    <View style={styles.planStat}>
                      <Text style={[styles.planStatLabel, { color: colors.muted }]}>MIN</Text>
                      <Text style={[styles.planStatValue, { color: colors.foreground }]}>{formatMoney(plan.minAmount)}</Text>
                    </View>
                    <View style={styles.planStat}>
                      <Text style={[styles.planStatLabel, { color: colors.muted }]}>MAX</Text>
                      <Text style={[styles.planStatValue, { color: colors.foreground }]}>
                        {Number(plan.maxAmount) > 0 ? formatMoney(plan.maxAmount) : "No limit"}
                      </Text>
                    </View>
                    <View style={styles.planStat}>
                      <Text style={[styles.planStatLabel, { color: colors.muted }]}>DAILY</Text>
                      <Text style={[styles.planStatValue, { color: colors.primary }]}>{plan.dailyRate}%</Text>
                    </View>
                    <View style={styles.planStat}>
                      <Text style={[styles.planStatLabel, { color: colors.muted }]}>PERIOD</Text>
                      <Text style={[styles.planStatValue, { color: colors.foreground }]}>{plan.durationDays}d</Text>
                    </View>
                  </View>
                  <View style={styles.planFooter}>
                    <Text style={[styles.planLink, { color: colors.primary }]}>View plan</Text>
                    <Text style={[styles.planArrow, { color: colors.muted }]}>→</Text>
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
  planCard: { borderRadius: 19, borderWidth: 1, padding: 17, gap: 10 },
  planTopRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  planName: { fontSize: 17, fontWeight: "800", flex: 1, marginRight: 8 },
  planDescription: { fontSize: 13, lineHeight: 19 },
  planStats: { flexDirection: "row", gap: 8, marginTop: 2 },
  planStat: { flex: 1, gap: 2 },
  planStatLabel: { fontSize: 10, fontWeight: "800", letterSpacing: 0.8 },
  planStatValue: { fontSize: 14, fontWeight: "800" },
  planFooter: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  planLink: { fontSize: 13, fontWeight: "800" },
  planArrow: { fontSize: 16 },
  pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
});