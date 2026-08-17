import { createContext, useCallback, useContext } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useAuth } from "@/hooks/use-auth";
import { useColors } from "@/hooks/use-colors";
import { startOAuthLogin } from "@/constants/oauth";
import { PrimaryButton } from "@/components/primary-button";
import { ScreenContainer } from "@/components/screen-container";

const AuthGateContext = createContext<{ refresh: () => void }>({ refresh: () => {} });

export function useAuthGate() {
  return useContext(AuthGateContext);
}

export function AuthGate({ children }: { children: React.ReactNode }) {
  const colors = useColors();
  const { loading, isAuthenticated, error, refresh } = useAuth();
  const refreshAuth = useCallback(() => {
    refresh();
  }, [refresh]);

  if (loading) {
    return (
      <ScreenContainer edges={["top", "left", "right"]}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.muted }]}>
            Loading your account…
          </Text>
        </View>
      </ScreenContainer>
    );
  }

  if (!isAuthenticated) {
    return (
      <ScreenContainer edges={["top", "left", "right"]}>
        <View style={styles.login}>
          <View style={styles.loginCard}>
            <Text style={[styles.eyebrow, { color: colors.primary }]}>PROFITNEST</Text>
            <Text style={[styles.title, { color: colors.foreground }]}>
              Your wealth, clearly.
            </Text>
            <Text style={[styles.body, { color: colors.muted }]}>
              Sign in with your ProfitNest account to view balances, invest in plans, and track
              every verified transaction.
            </Text>
            <PrimaryButton
              label="Continue to sign in"
              onPress={() => {
                startOAuthLogin().catch(() => {});
              }}
            />
            {error ? (
              <Pressable onPress={refreshAuth} accessibilityRole="button">
                <Text style={[styles.error, { color: colors.error }]}>
                  {error.message} — Tap to retry
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </ScreenContainer>
    );
  }

  return (
    <AuthGateContext.Provider value={{ refresh: refreshAuth }}>
      {children}
    </AuthGateContext.Provider>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14, padding: 24 },
  loadingText: { fontSize: 13, fontWeight: "700" },
  login: { flex: 1, justifyContent: "center", padding: 24 },
  loginCard: { gap: 14 },
  eyebrow: { fontSize: 12, fontWeight: "800", letterSpacing: 2.2 },
  title: { fontSize: 30, lineHeight: 37, fontWeight: "800" },
  body: { fontSize: 14, lineHeight: 21, marginBottom: 8 },
  error: { fontSize: 13, fontWeight: "700", textAlign: "center", marginTop: 14 },
});