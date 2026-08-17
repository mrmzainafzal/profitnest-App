import { StyleSheet, Text, View } from "react-native";
import { useColors } from "@/hooks/use-colors";

export function EmptyState({
  title,
  body,
}: {
  title: string;
  body?: string;
}) {
  const colors = useColors();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={[styles.iconRow, { backgroundColor: colors.background }]}>
        <View style={[styles.iconDot, { backgroundColor: colors.border }]} />
      </View>
      <Text style={[styles.title, { color: colors.foreground }]}>{title}</Text>
      {body ? <Text style={[styles.body, { color: colors.muted }]}>{body}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, borderWidth: 1, padding: 20, alignItems: "center" },
  iconRow: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", marginBottom: 12 },
  iconDot: { width: 12, height: 12, borderRadius: 6 },
  title: { fontSize: 15, fontWeight: "800", textAlign: "center" },
  body: { fontSize: 13, lineHeight: 19, marginTop: 6, textAlign: "center" },
});