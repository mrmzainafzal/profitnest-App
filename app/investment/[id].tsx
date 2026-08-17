import { Link, useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { ScreenHeader } from "@/components/screen-header";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { PrimaryButton } from "@/components/primary-button";
import { StatusPill } from "@/components/status-pill";
import { useColors } from "@/hooks/use-colors";
import { trpc } from "@/lib/trpc";
import {
  formatDate,
  formatDateTime,
  formatMoney,
  INVESTMENT_STATUS_LABELS,
  pendingTone,
} from "@/lib/format";

export default function InvestmentDetailsScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const numId = Number(params.id);
  const validId = Number.isInteger(numId) && numId > 0;
  const detailQ = trpc.investments.byId.useQuery({ id: numId }, { enabled: validId });
  const investmentsQ = trpc.investments.list.useQuery();
  const fromList = useMemo(
    () => investmentsQ.data?.find((i) => String(i.id) === params.id) ?? null,
    [investmentsQ.data, params.id],
  );
  const investment = detailQ.data ?? fromList;
  const pending = !investment && (detailQ.isPending || investmentsQ.isPending);
  const error = !investment ? detailQ.error ?? investmentsQ.error : null;

  if (pending) {
    return (
      <ScreenContainer className="px-5" edges={["top", "left", "right"]}>
        <ScrollView contentContainerStyle={styles.content}>
          <ScreenHeader eyebrow="INVESTMENT" title="Loading…" backHref="/investments" />
        </ScrollView>
      </ScreenContainer>
    );
  }

  if (error) {
    return (
      <ScreenContainer className="px-5" edges={["top", "left", "right"]}>
        <ScrollView contentContainerStyle={styles.content}>
          <ScreenHeader eyebrow="INVESTMENT" title="Unavailable" backHref="/investments" />
          <ErrorState message={error.message} onRetry={() => { detailQ.refetch(); investmentsQ.refetch(); }} />
        </ScrollView>
      </ScreenContainer>
    );
  }

  if (!investment) {
    return (
      <ScreenContainer className="px-5" edges={["top", "left", "right"]}>
        <ScrollView contentContainerStyle={styles.content}>
          <ScreenHeader eyebrow="INVESTMENT" title="Not found" backHref="/investments" />
          <EmptyState
            title="Investment not found"
            body="This record may have been removed. Check your investment list again."
          />
          <Link href="/investments" asChild>
            <PrimaryButton label="Back to investments" onPress={() => {}} />
          </Link>
        </ScrollView>
      </ScreenContainer>
    );
  }

  const rows: [string, string][] = [
    ["Amount invested", formatMoney(investment.amount)],
    ["Plan", investment.planName],
    ["Daily rate", `${investment.dailyRate}% per day`],
    ["Duration", `${investment.durationDays} days`],
    ["Started", formatDate(investment.startAt)],
    ["Ends", formatDate(investment.endAt)],
    ["Created", formatDateTime(investment.createdAt)],
  ];
  if (investment.completedAt) {
    rows.push(["Completed", formatDateTime(investment.completedAt)]);
  }

  return (
    <ScreenContainer className="px-5" edges={["top", "left", "right"]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <ScreenHeader eyebrow="INVESTMENT" title={investment.planName} backHref="/investments" />

        <View style={[styles.summaryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <StatusPill
            label={INVESTMENT_STATUS_LABELS[investment.status] ?? investment.status}
            tone={pendingTone(investment.status)}
          />
          <Text style={[styles.amount, { color: colors.foreground }]}>
            {formatMoney(investment.amount)}
          </Text>
          <Text style={[styles.caption, { color: colors.muted }]}>
            {investment.status === "active"
              ? "Returns are calculated and credited by the server when this investment completes."
              : "This record is final and managed by the server."}
          </Text>
        </View>

        <View style={[styles.detailCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {rows.map(([label, value]) => (
            <View key={label} style={styles.detailRow}>
              <Text style={[styles.detailLabel, { color: colors.muted }]}>{label}</Text>
              <Text style={[styles.detailValue, { color: colors.foreground }]}>{value}</Text>
            </View>
          ))}
        </View>

        <Link href="/investments" asChild>
          <PrimaryButton label="Back to investments" onPress={() => {}} />
        </Link>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 20, paddingBottom: 36, gap: 16 },
  summaryCard: { borderRadius: 20, borderWidth: 1, padding: 20, gap: 10 },
  amount: { fontSize: 34, lineHeight: 40, fontWeight: "800" },
  caption: { fontSize: 13, lineHeight: 19 },
  detailCard: { borderRadius: 18, borderWidth: 1, padding: 18, gap: 13 },
  detailRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  detailLabel: { fontSize: 13, fontWeight: "700" },
  detailValue: { fontSize: 14, fontWeight: "800", flexShrink: 1, textAlign: "right" },
});