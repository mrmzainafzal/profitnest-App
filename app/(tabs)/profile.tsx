import { Link, useRouter } from "expo-router";
import { useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useQueryClient } from "@tanstack/react-query";

import { ScreenContainer } from "@/components/screen-container";
import { ErrorState } from "@/components/error-state";
import { PrimaryButton } from "@/components/primary-button";
import { StatusPill } from "@/components/status-pill";
import { useAuthGate } from "@/components/auth-gate";
import { useAuth } from "@/hooks/use-auth";
import { useColors } from "@/hooks/use-colors";
import { trpc } from "@/lib/trpc";
import { formatDateTime, formatMoney } from "@/lib/format";

export default function ProfileTab() {
  const colors = useColors();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { logout } = useAuth();
  const { refresh: refreshGate } = useAuthGate();
  const [signingOut, setSigningOut] = useState(false);

  const meQ = trpc.auth.me.useQuery();
  const walletQ = trpc.wallet.get.useQuery();

  const user = meQ.data;
  const currency = walletQ.data?.currency ?? "USD";

  const onRefresh = () => {
    meQ.refetch();
    walletQ.refetch();
  };

  const onLogout = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
      // Drop every cached query (balances, ledger, profile) so the previous
      // account's financial data can never render for the next sign-in.
      queryClient.clear();
    } finally {
      await refreshGate();
      router.replace("/(tabs)");
      setSigningOut(false);
    }
  };

  return (
    <ScreenContainer className="px-5" edges={["top", "left", "right"]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={meQ.isRefetching} onRefresh={onRefresh} tintColor={colors.primary} />
        }
      >
        <View style={styles.header}>
          <Text style={[styles.eyebrow, { color: colors.primary }]}>PROFILE</Text>
          <Text style={[styles.title, { color: colors.foreground }]}>Your account, your control.</Text>
        </View>

        {meQ.error && !user ? (
          <ErrorState message={meQ.error.message} onRetry={onRefresh} />
        ) : null}

        {walletQ.error && !walletQ.data ? (
          <ErrorState message={walletQ.error.message} onRetry={onRefresh} />
        ) : null}

        <View style={[styles.identityCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.avatarRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {(user?.name ?? user?.email ?? "U").charAt(0).toUpperCase()}
              </Text>
            </View>
            <View style={styles.identityMain}>
              <Text style={[styles.name, { color: colors.foreground }]}>
                {user?.name ?? (meQ.isPending ? "Loading…" : "ProfitNest member")}
              </Text>
              <Text style={[styles.email, { color: colors.muted }]}>
                {user?.email ?? "Email not linked"}
              </Text>
            </View>
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.identityRows}>
            <View style={styles.identityRow}>
              <Text style={[styles.label, { color: colors.muted }]}>Account status</Text>
              <StatusPill label={user?.role === "admin" ? "ADMIN" : "VERIFIED"} tone={user?.role === "admin" ? "brand" : "success"} />
            </View>
            <View style={styles.identityRow}>
              <Text style={[styles.label, { color: colors.muted }]}>Sign-in method</Text>
              <Text style={[styles.value, { color: colors.foreground }]}>{user?.loginMethod ?? "manus"}</Text>
            </View>
            <View style={styles.identityRow}>
              <Text style={[styles.label, { color: colors.muted }]}>Last sign-in</Text>
              <Text style={[styles.value, { color: colors.foreground }]}>
                {user ? formatDateTime(user.lastSignedIn) : "—"}
              </Text>
            </View>
            <View style={styles.identityRow}>
              <Text style={[styles.label, { color: colors.muted }]}>Available balance</Text>
              <Text style={[styles.value, { color: colors.foreground }]}>
                {walletQ.data ? formatMoney(walletQ.data.balance, currency) : walletQ.isPending ? "—" : "Unavailable"}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Account</Text>
        </View>
        <View style={[styles.linksCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Link href="/transactions" asChild>
            <Pressable accessibilityRole="button" style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}>
              <Text style={[styles.linkLabel, { color: colors.foreground }]}>Transactions</Text>
              <Text style={[styles.linkArrow, { color: colors.muted }]}>→</Text>
            </Pressable>
          </Link>
          <View style={[styles.linkDivider, { backgroundColor: colors.border }]} />
          <Link href="/notifications" asChild>
            <Pressable accessibilityRole="button" style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}>
              <Text style={[styles.linkLabel, { color: colors.foreground }]}>Notifications</Text>
              <Text style={[styles.linkArrow, { color: colors.muted }]}>→</Text>
            </Pressable>
          </Link>
          <View style={[styles.linkDivider, { backgroundColor: colors.border }]} />
          <Link href="/referrals" asChild>
            <Pressable accessibilityRole="button" style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}>
              <Text style={[styles.linkLabel, { color: colors.foreground }]}>Referrals</Text>
              <Text style={[styles.linkArrow, { color: colors.muted }]}>→</Text>
            </Pressable>
          </Link>
          <View style={[styles.linkDivider, { backgroundColor: colors.border }]} />
          <Link href="/wallet" asChild>
            <Pressable accessibilityRole="button" style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}>
              <Text style={[styles.linkLabel, { color: colors.foreground }]}>Wallet</Text>
              <Text style={[styles.linkArrow, { color: colors.muted }]}>→</Text>
            </Pressable>
          </Link>
        </View>

        <View style={styles.logoutWrap}>
          <PrimaryButton
            label="Sign out"
            tone="danger"
            loading={signingOut}
            onPress={onLogout}
          />
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 20, paddingBottom: 32, gap: 20 },
  header: { gap: 6 },
  eyebrow: { fontSize: 12, fontWeight: "800", letterSpacing: 2 },
  title: { fontSize: 30, lineHeight: 36, fontWeight: "800" },
  identityCard: { borderRadius: 20, borderWidth: 1, padding: 18, gap: 14 },
  avatarRow: { flexDirection: "row", alignItems: "center", gap: 13 },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#0B1220",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: "#28C77A", fontSize: 22, fontWeight: "800" },
  identityMain: { flex: 1, gap: 2 },
  name: { fontSize: 17, fontWeight: "800" },
  email: { fontSize: 13 },
  divider: { height: 1 },
  identityRows: { gap: 11 },
  identityRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  label: { fontSize: 13, fontWeight: "700" },
  value: { fontSize: 13, fontWeight: "800", flexShrink: 1, textAlign: "right" },
  sectionHeader: { marginTop: 2 },
  sectionTitle: { fontSize: 18, fontWeight: "800" },
  linksCard: { borderRadius: 18, borderWidth: 1, paddingHorizontal: 17 },
  linkRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 15 },
  linkLabel: { fontSize: 14, fontWeight: "800" },
  linkArrow: { fontSize: 16 },
  linkDivider: { height: 1 },
  logoutWrap: { alignItems: "center", gap: 8 },
  pressed: { opacity: 0.7 },
});