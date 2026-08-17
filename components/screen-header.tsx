import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useColors } from "@/hooks/use-colors";

export function ScreenHeader({
  eyebrow,
  title,
  subtitle,
  backHref = "/(tabs)",
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  backHref?: string;
}) {
  const colors = useColors();
  const router = useRouter();
  return (
    <View style={styles.header}>
      <Pressable
        onPress={() => router.replace(backHref as never)}
        accessibilityRole="button"
        hitSlop={12}
      >
        <Text style={[styles.back, { color: colors.primary }]}>← Back</Text>
      </Pressable>
      <Text style={[styles.eyebrow, { color: colors.primary }]}>{eyebrow}</Text>
      <Text style={[styles.title, { color: colors.foreground }]}>{title}</Text>
      {subtitle ? <Text style={[styles.subtitle, { color: colors.muted }]}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { marginBottom: 18 },
  back: { fontSize: 14, fontWeight: "800", marginBottom: 18 },
  eyebrow: { fontSize: 12, fontWeight: "800", letterSpacing: 2 },
  title: { fontSize: 30, lineHeight: 36, fontWeight: "800", marginTop: 6 },
  subtitle: { fontSize: 14, lineHeight: 21, marginTop: 8 },
});