import { createContext, useCallback, useContext, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import type { User } from "@/lib/_core/auth";
import { useAuth } from "@/hooks/use-auth";
import { useColors } from "@/hooks/use-colors";
import { PrimaryButton } from "@/components/primary-button";
import { ScreenContainer } from "@/components/screen-container";
import { FormInput } from "@/components/form-input";

export type AuthContextValue = {
  user: User | null;
  loading: boolean;
  error: Error | null;
  isAuthenticated: boolean;
  refresh: () => Promise<void>;
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
};

const AuthGateContext = createContext<AuthContextValue | null>(null);

export function useAuthGate(): AuthContextValue {
  const value = useContext(AuthGateContext);
  if (!value) {
    throw new Error("useAuthGate must be used inside <AuthProvider>");
  }
  return value;
}

/**
 * Provides the single source of auth truth for the whole app. Mount once at
 * the root; any screen can read or change the session via useAuthGate().
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const auth = useAuth();
  return <AuthGateContext.Provider value={auth}>{children}</AuthGateContext.Provider>;
}

function LoginForm() {
  const colors = useColors();
  const router = useRouter();
  const { login, error } = useAuthGate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);

  const onLogin = useCallback(async () => {
    if (submitting) return;
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setFieldError("Enter your email and password.");
      return;
    }
    setFieldError(null);
    setSubmitting(true);
    try {
      await login(trimmedEmail, password);
    } catch (err) {
      setFieldError(err instanceof Error ? err.message : "Login failed");
      setSubmitting(false);
    }
  }, [email, password, submitting, login]);

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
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

          <FormInput
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <FormInput
            label="Password"
            value={password}
            onChangeText={setPassword}
            placeholder="Your password"
            secureTextEntry
            autoCapitalize="none"
          />

          {fieldError || error ? (
            <Pressable
              onPress={() => setFieldError(null)}
              accessibilityRole="button"
            >
              <Text style={[styles.error, { color: colors.error }]}>
                {(fieldError ?? error?.message ?? "").toString()}
              </Text>
            </Pressable>
          ) : null}

          <PrimaryButton
            label="Sign in"
            loading={submitting}
            onPress={onLogin}
          />
          <Pressable
            onPress={() => router.push("/auth/register")}
            accessibilityRole="button"
          >
            <Text style={[styles.registerLink, { color: colors.primary }]}>
              New here? Create an account
            </Text>
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

export function AuthGate({ children }: { children: React.ReactNode }) {
  const colors = useColors();
  const { loading, isAuthenticated, error, refresh } = useAuthGate();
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
        <LoginForm />
        {error ? (
          <Pressable onPress={refreshAuth} accessibilityRole="button">
            <Text style={[styles.error, { color: colors.error }]}>
              {error.message} — Tap to retry
            </Text>
          </Pressable>
        ) : null}
      </ScreenContainer>
    );
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14, padding: 24 },
  loadingText: { fontSize: 13, fontWeight: "700" },
  login: { flex: 1, justifyContent: "center", padding: 24 },
  loginCard: { gap: 14 },
  eyebrow: { fontSize: 12, fontWeight: "800", letterSpacing: 2.2 },
  title: { fontSize: 30, lineHeight: 37, fontWeight: "800" },
  body: { fontSize: 14, lineHeight: 21, marginBottom: 8 },
  error: { fontSize: 13, fontWeight: "700", textAlign: "center", marginTop: 14 },
  registerLink: { fontSize: 13, fontWeight: "800", textAlign: "center", marginTop: 6 },
});
