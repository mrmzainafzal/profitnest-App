import { Link } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { useColors } from "@/hooks/use-colors";

export function FeatureScreen({ title, eyebrow, description, actionLabel, actionHref, items = [] }: { title: string; eyebrow: string; description: string; actionLabel?: string; actionHref?: string; items?: string[] }) {
  const colors = useColors();
  return (
    <ScreenContainer className="px-5" edges={["top", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Link href="/(tabs)" asChild>
          <Pressable><Text style={[styles.back, { color: colors.primary }]}>← Home</Text></Pressable>
        </Link>
        <Text style={[styles.eyebrow, { color: colors.primary }]}>{eyebrow}</Text>
        <Text style={[styles.title, { color: colors.foreground }]}>{title}</Text>
        <Text style={[styles.description, { color: colors.muted }]}>{description}</Text>
        {actionLabel && actionHref ? <Link href={actionHref as never} asChild><Pressable style={({ pressed }) => [styles.primaryButton, { backgroundColor: colors.primary }, pressed && styles.pressed]}><Text style={styles.primaryText}>{actionLabel}</Text></Pressable></Link> : null}
        <View style={styles.stack}>
          {items.map((item) => <View key={item} style={[styles.item, { backgroundColor: colors.surface, borderColor: colors.border }]}><View style={[styles.itemDot, { backgroundColor: colors.primary }]} /><Text style={[styles.itemText, { color: colors.foreground }]}>{item}</Text></View>)}
        </View>
        <View style={[styles.empty, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={[styles.emptyTitle, { color: colors.foreground }]}>Connected data will appear here</Text><Text style={[styles.emptyBody, { color: colors.muted }]}>This screen is ready for server-backed records. No financial values are invented on the client.</Text></View>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({ content: { paddingTop: 20, paddingBottom: 36, gap: 16 }, back: { fontSize: 14, fontWeight: "800", marginBottom: 20 }, eyebrow: { fontSize: 12, fontWeight: "800", letterSpacing: 2 }, title: { fontSize: 32, lineHeight: 38, fontWeight: "800" }, description: { fontSize: 15, lineHeight: 22, marginBottom: 8 }, primaryButton: { borderRadius: 16, minHeight: 54, alignItems: "center", justifyContent: "center", paddingHorizontal: 18 }, primaryText: { color: "#07150E", fontSize: 15, fontWeight: "800" }, stack: { gap: 10 }, item: { borderRadius: 16, borderWidth: 1, padding: 16, flexDirection: "row", alignItems: "center", gap: 12 }, itemDot: { width: 8, height: 8, borderRadius: 4 }, itemText: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: "700" }, empty: { borderRadius: 18, borderWidth: 1, padding: 18, marginTop: 6 }, emptyTitle: { fontSize: 15, fontWeight: "800" }, emptyBody: { fontSize: 13, lineHeight: 19, marginTop: 6 }, pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] } });
