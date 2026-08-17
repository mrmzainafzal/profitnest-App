import { useMemo } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
} from "react-native";
import { useColors } from "@/hooks/use-colors";

export function PrimaryButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  tone = "primary",
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  tone?: "primary" | "danger";
}) {
  const colors = useColors();
  const isDisabled = disabled || loading;
  const backgroundColor = useMemo(() => {
    if (tone === "danger") return colors.error;
    return colors.primary;
  }, [colors, tone]);
  return (
    <Pressable
      disabled={isDisabled}
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        { backgroundColor },
        isDisabled && styles.disabled,
        pressed && !isDisabled && styles.pressed,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={tone === "danger" ? "#FFFFFF" : "#07150E"} />
      ) : (
        <Text style={[styles.text, { color: tone === "danger" ? "#FFFFFF" : "#07150E" }]}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: 16,
    minHeight: 54,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  text: { fontSize: 15, fontWeight: "800" },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.8, transform: [{ scale: 0.99 }] },
});