import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useAuthGate } from "@/components/auth-gate";
import { FormInput } from "@/components/form-input";
import { PrimaryButton } from "@/components/primary-button";
import { ScreenContainer } from "@/components/screen-container";
import { useColors } from "@/hooks/use-colors";

export default function RegisterScreen() {
  const colors = useColors();
  const router = useRouter();
  const { register, error } = useAuthGate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);

  const onRegister = async () => {
    if (submitting) return;
    const trimmedEmail = email.trim();
    const trimmedName = name.trim();
    if (!trimmedEmail || !password) {
      setFieldError("Email and password are required.");
      return;
    }
    if (password.length < 8) {
      setFieldError("Password must be at least 8 characters.");
      return;
    }
    setFieldError(null);
    setSubmitting(true);
    try {
      await register(trimmedName, trimmedEmail, password);
      router.replace("/(tabs)");
    } catch (err) {
      setFieldError(err instanceof Error ? err.message : "Registration failed");
      setSubmitting(false);
    }
  };

  return (
    <ScreenContainer edges={["top", "left", "right"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.content}>
          <View style={styles.header}>
            <Text style={[styles.eyebrow, { color: colors.primary }]}>PROFITNEST</Text>
            <Text style={[styles.title, { color: colors.foreground }]}>Create your account</Text>
            <Text style={[styles.body, { color: colors.muted }]}>
              A few details and you can start investing.
            </Text>
          </View>

          <FormInput
            label="Name"
            value={name}
            onChangeText={setName}
            placeholder="Your name (optional)"
            autoCapitalize="words"
          />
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
            placeholder="At least 8 characters"
            secureTextEntry
            autoCapitalize="none"
          />

          {fieldError || error ? (
            <Text style={[styles.error, { color: colors.error }]}>
              {(fieldError ?? error?.message ?? "").toString()}
            </Text>
          ) : null}

          <PrimaryButton label="Create account" loading={submitting} onPress={onRegister} />

          <Pressable onPress={() => router.back()} accessibilityRole="button">
            <Text style={[styles.backLink, { color: colors.primary }]}>
              Already have an account? Sign in
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flex: 1, justifyContent: "center", padding: 24, gap: 14 },
  header: { gap: 6, marginBottom: 8 },
  eyebrow: { fontSize: 12, fontWeight: "800", letterSpacing: 2.2 },
  title: { fontSize: 30, lineHeight: 37, fontWeight: "800" },
  body: { fontSize: 14, lineHeight: 21 },
  error: { fontSize: 13, fontWeight: "700", textAlign: "center", marginTop: 8 },
  backLink: { fontSize: 13, fontWeight: "800", textAlign: "center", marginTop: 6 },
});
