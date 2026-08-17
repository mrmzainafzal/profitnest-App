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
  formatDateTime,
  formatMoney,
  transactionTone,
  TRANSACTION_TYPE_LABELS,
} from "@/lib/format";

const CREDIT_TYPES = new Set(["deposit", "profit", "referral", "adjustment"]);

export default function TransactionDetailsScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const numId = Number(params.id);
  const validId = Number.isInteger(numId) && numId > 0;
  const detailQ = trpc.transactions.byId.useQuery({ id: numId }, { enabled: validId });
  const listQ = trpc.transactions.list.useQuery();
  const walletQ = trpc.wallet.get.useQuery();
  const currency = walletQ.data?.currency ?? "USD";

  const fromList = useMemo(
    () => listQ.data?.find((t) => String(t.id) === params.id) ?? null,
    [listQ.data, params.id],
  );
  const tx = detailQ.data ?? fromList;
  const pending = !tx && (detailQ.isPending || listQ.isPending);
  const error = !tx ? detailQ.error ?? listQ.error : null;

  if (pending) {
    return (
      <ScreenContainer className="px-5" edges={["top", "left", "right"]}>
        <ScrollView contentContainerStyle={styles.content}>
          <ScreenHeader eyebrow="TRANSACTION" title="Loading…" backHref="/transactions" />
        </ScrollView>
      </ScreenContainer>
    );
  }

  if (error) {
    return (
      <ScreenContainer className="px-5" edges={["top", "left", "right"]}>
        <ScrollView contentContainerStyle={styles.content}>
          <ScreenHeader eyebrow="TRANSACTION" title="Unavailable" backHref="/transactions" />
          <ErrorState message={error.message} onRetry={() => { detailQ.refetch(); listQ.refetch(); }} />
        </ScrollView>
      </ScreenContainer>
    );
  }

  if (!tx) {
    return (
      <ScreenContainer className="px-5" edges={["top", "left", "right"]}>
        <ScrollView contentContainerStyle={styles.content}>
          <ScreenHeader eyebrow="TRANSACTION" title="Not found" backHref="/transactions" />
          <EmptyState title="Transaction not found" body="The record may no longer be in your ledger." />
          <Link href="/transactions" asChild>
            <PrimaryButton label="Back to transactions" onPress={() => {}} />
          </Link>
        </ScrollView>
      </ScreenContainer>
    );
  }

  const isCredit = CREDIT_TYPES.has(tx.type);

  const rows: [string, string][] = [
    ["Entry ID", `#${tx.id}`],
    ["Type", TRANSACTION_TYPE_LABELS[tx.type] ?? tx.type],
    ["Amount", `${isCredit ? "+" : "−"}${formatMoney(tx.amount, currency)}`],
    ["Balance after", formatMoney(tx.balanceAfter, currency)],
    ["Date", formatDateTime(tx.createdAt)],
    ["Description", tx.description ?? "—"],
    ["Related entry", tx.relatedType ? `${tx.relatedType} #${tx.relatedId ?? "—"}` : "—"],
  ];

  return (
    <ScreenContainer className="px-5" edges={["top", "left", "right"]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <ScreenHeader eyebrow="TRANSACTION" title="Ledger entry" backHref="/transactions" />

        <View style={[styles.summaryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <StatusPill label={TRANSACTION_TYPE_LABELS[tx.type] ?? tx.type} tone={transactionTone(tx.type)} />
          <Text style={[styles.amount, { color: isCredit ? colors.success : colors.foreground }]}>
            {isCredit ? "+" : "−"}{formatMoney(tx.amount, currency)}
          </Text>
          <Text style={[styles.caption, { color: colors.muted }]}>
            Balance after: {formatMoney(tx.balanceAfter, currency)}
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

        <Link href="/transactions" asChild>
          <PrimaryButton label="Back to transactions" onPress={() => {}} />
        </Link>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 20, paddingBottom: 36, gap: 16 },
  summaryCard: { borderRadius: 20, borderWidth: 1, padding: 20, gap: 10 },
  amount: { fontSize: 34, lineHeight: 40, fontWeight: "800" },
  caption: { fontSize: 13 },
  detailCard: { borderRadius: 18, borderWidth: 1, padding: 18, gap: 13 },
  detailRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  detailLabel: { fontSize: 13, fontWeight: "700" },
  detailValue: { fontSize: 14, fontWeight: "800", flexShrink: 1, textAlign: "right" },
});