import {
  ActivityIndicator,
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
import { formatMoney } from "@/lib/format";

export default function ReferralsScreen() {
  const colors = useColors();
  const summaryQ = trpc.wallet.summary.useQuery();
  const walletQ = trpc.wallet.get.useQuery();
  const currency = walletQ.data?.currency ?? "USD";

  return (
    <ScreenContainer className="px-5" edges={["top", "left", "right"]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={summaryQ.isRefetching} onRefresh={() => summaryQ.refetch()} tintColor={colors.primary} />
        }
      >
        <ScreenHeader
          eyebrow="REFERRALS"
          title="Grow your network."
          subtitle="Referral codes and rewards are managed by server-side rules."
          backHref="/profile"
        />

        {summaryQ.isPending ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={[styles.centerText, { color: colors.muted }]}>Loading referral data…</Text>
          </View>
        ) : summaryQ.error ? (
          <ErrorState message={summaryQ.error.message} onRetry={() => summaryQ.refetch()} />
        ) : (
          <>
            <View style={[styles.earningsCard, { backgroundColor: "#0B1220" }]}>
              <Text style={styles.earningsLabel}>REFERRAL EARNINGS</Text>
              <Text style={styles.earningsValue}>
                {formatMoney(summaryQ.data.referralEarnings, currency)}
              </Text>
              <Text style={styles.earningsCaption}>
                Rewards recorded in your ledger as verified referral entries.
              </Text>
            </View>

            <EmptyState
              title="No referral history yet"
              body="When the backend registers referred users, their details and rewards will be listed here. Your unique referral code is provided by the server when referral tracking is configured."
            />
          </>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 20, paddingBottom: 36, gap: 16 },
  center: { alignItems: "center", gap: 12, paddingVertical: 60 },
  centerText: { fontSize: 13, fontWeight: "700" },
  earningsCard: { borderRadius: 22, padding: 21, gap: 8 },
  earningsLabel: { color: "#91A0B5", fontSize: 11, fontWeight: "800", letterSpacing: 1.5 },
  earningsValue: { color: "#F4F7FB", fontSize: 34, lineHeight: 41, fontWeight: "800" },
  earningsCaption: { color: "#91A0B5", fontSize: 13, lineHeight: 19 },
});