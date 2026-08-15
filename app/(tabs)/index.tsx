import { Link } from "expo-router";
import { ScrollView, Text, View, Pressable, StyleSheet } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { useColors } from "@/hooks/use-colors";

const quickActions = [
  { label: "Deposit", route: "/deposit" as const, tone: "primary" },
  { label: "Invest", route: "/plans" as const, tone: "dark" },
  { label: "Withdraw", route: "/withdraw" as const, tone: "dark" },
  { label: "Transactions", route: "/transactions" as const, tone: "dark" },
];

function SummaryCard({ label }: { label: string }) {
  const colors = useColors();
  return (
    <View style={[styles.summaryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.summaryLabel, { color: colors.muted }]}>{label}</Text>
      <Text style={[styles.summaryValue, { color: colors.foreground }]}>—</Text>
      <Text style={[styles.summaryHint, { color: colors.muted }]}>Awaiting account data</Text>
    </View>
  );
}

export default function HomeScreen() {
  const colors = useColors();

  return (
    <ScreenContainer className="px-5" edges={["top", "left", "right"]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.eyebrow, { color: colors.primary }]}>PROFITNEST</Text>
            <Text style={[styles.title, { color: colors.foreground }]}>Your wealth, clearly.</Text>
          </View>
          <Link href="/notifications" asChild>
            <Pressable style={({ pressed }) => [styles.notificationButton, { backgroundColor: colors.surface, borderColor: colors.border }, pressed && styles.pressed]}>
              <Text style={[styles.notificationIcon, { color: colors.foreground }]}>○</Text>
              <View style={[styles.notificationDot, { backgroundColor: colors.primary }]} />
            </Pressable>
          </Link>
        </View>

        <View style={[styles.heroCard, { backgroundColor: "#0B1220" }]}>
          <View style={styles.heroTopRow}>
            <Text style={styles.heroLabel}>AVAILABLE BALANCE</Text>
            <Text style={styles.heroStatus}>SECURE</Text>
          </View>
          <Text style={styles.heroAmount}>—</Text>
          <Text style={styles.heroCaption}>Connect your account to view live balances.</Text>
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
          <SummaryCard label="Pending balance" />
          <SummaryCard label="Total invested" />
          <SummaryCard label="Total earnings" />
          <SummaryCard label="Referral earnings" />
        </View>

        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Quick actions</Text>
        </View>
        <View style={styles.actionGrid}>
          {quickActions.map((action) => (
            <Link key={action.label} href={action.route} asChild>
              <Pressable
                style={({ pressed }) => [
                  styles.actionButton,
                  { backgroundColor: action.tone === "primary" ? colors.primary : colors.surface, borderColor: action.tone === "primary" ? colors.primary : colors.border },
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
          <View style={[styles.noticeMark, { backgroundColor: colors.warning }]} />
          <View style={styles.noticeCopy}>
            <Text style={[styles.noticeTitle, { color: colors.foreground }]}>Stay informed</Text>
            <Text style={[styles.noticeBody, { color: colors.muted }]}>Announcements and verified account updates will appear here.</Text>
          </View>
          <Link href="/notifications" asChild>
            <Pressable><Text style={[styles.noticeLink, { color: colors.primary }]}>View</Text></Pressable>
          </Link>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Recent activity</Text>
          <Link href="/transactions"><Text style={[styles.sectionMeta, { color: colors.primary }]}>See all</Text></Link>
        </View>
        <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>No activity yet</Text>
          <Text style={[styles.emptyBody, { color: colors.muted }]}>Verified deposits, investments, earnings, and withdrawals will be recorded in your ledger.</Text>
        </View>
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
  notificationDot: { position: "absolute", right: 11, top: 10, width: 7, height: 7, borderRadius: 4 },
  heroCard: { borderRadius: 24, padding: 22, minHeight: 190 },
  heroTopRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  heroLabel: { color: "#91A0B5", fontSize: 11, fontWeight: "800", letterSpacing: 1.5 },
  heroStatus: { color: "#28C77A", fontSize: 10, fontWeight: "800", letterSpacing: 1.3 },
  heroAmount: { color: "#F4F7FB", fontSize: 42, lineHeight: 50, fontWeight: "800", marginTop: 18 },
  heroCaption: { color: "#91A0B5", fontSize: 13, lineHeight: 19, maxWidth: 280 },
  heroAction: { marginTop: 18, flexDirection: "row", alignItems: "center", gap: 8 },
  heroActionText: { color: "#28C77A", fontSize: 14, fontWeight: "800" },
  heroArrow: { color: "#28C77A", fontSize: 18 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  sectionTitle: { fontSize: 18, fontWeight: "800" },
  sectionMeta: { fontSize: 12, fontWeight: "700" },
  summaryGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  summaryCard: { width: "48.4%", borderRadius: 17, borderWidth: 1, padding: 15, minHeight: 106 },
  summaryLabel: { fontSize: 12, lineHeight: 16 },
  summaryValue: { fontSize: 24, lineHeight: 30, fontWeight: "800", marginTop: 8 },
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
  emptyCard: { borderRadius: 18, borderWidth: 1, padding: 18 },
  emptyTitle: { fontSize: 15, fontWeight: "800" },
  emptyBody: { fontSize: 13, lineHeight: 19, marginTop: 6 },
  pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
});
