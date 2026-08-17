import { StyleSheet, Text, View } from "react-native";
import type { PillTone } from "@/lib/format";

const TONES: Record<PillTone, { bg: string; fg: string }> = {
  success: { bg: "rgba(40,199,122,0.14)", fg: "#28C77A" },
  warning: { bg: "rgba(230,183,90,0.16)", fg: "#E6B75A" },
  error: { bg: "rgba(232,106,106,0.15)", fg: "#E86A6A" },
  brand: { bg: "rgba(25,179,107,0.14)", fg: "#19B36B" },
  neutral: { bg: "rgba(145,160,181,0.14)", fg: "#91A0B5" },
};

export function StatusPill({ label, tone = "neutral" }: { label: string; tone?: PillTone }) {
  const palette = TONES[tone] ?? TONES.neutral;
  return (
    <View style={[styles.pill, { backgroundColor: palette.bg, borderColor: palette.fg, borderWidth: 0 }]}>
      <View style={[styles.dot, { backgroundColor: palette.fg }]} />
      <Text style={[styles.text, { color: palette.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    alignSelf: "flex-start",
  },
  dot: { width: 5, height: 5, borderRadius: 3 },
  text: { fontSize: 11, fontWeight: "800", letterSpacing: 0.2 },
});