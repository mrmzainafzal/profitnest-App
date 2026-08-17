import { StyleSheet, Text, View } from "react-native";
import { useColors } from "@/hooks/use-colors";
import { PrimaryButton } from "@/components/primary-button";

export function ErrorState({
  message,
  onRetry,
  retryLabel = "Try again",
}: {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  const colors = useColors();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.title, { color: colors.error }]}>Something went wrong</Text>
      <Text style={[styles.body, { color: colors.muted }]}>{message}</Text>
      {onRetry ? (
        <View style={styles.action}>
          <PrimaryButton label={retryLabel} onPress={onRetry} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, borderWidth: 1, padding: 20 },
  title: { fontSize: 15, fontWeight: "800" },
  body: { fontSize: 13, lineHeight: 19, marginTop: 6 },
  action: { marginTop: 16 },
});