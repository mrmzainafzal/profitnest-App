import { useMemo } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/use-colors";
import { trpc } from "@/lib/trpc";

export type SelectedMethod = {
  id: number;
  name: string;
  type: string;
  accountTitle: string | null;
  accountNumber: string | null;
  iban: string | null;
  accountDetails: string | null;
  instructions: string | null;
};

export function MethodPicker({
  selectedId,
  onSelect,
}: {
  selectedId: number | null;
  onSelect: (method: SelectedMethod) => void;
}) {
  const colors = useColors();
  const methodsQ = trpc.paymentMethods.list.useQuery({ activeOnly: true });
  const selected = useMemo(
    () => methodsQ.data?.find((m) => m.id === selectedId) ?? null,
    [methodsQ.data, selectedId],
  );

  if (methodsQ.isPending) {
    return (
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <ActivityIndicator size="small" color={colors.primary} />
        <Text style={[styles.loadingText, { color: colors.muted }]}>Loading payment methods…</Text>
      </View>
    );
  }

  if (methodsQ.error) {
    return (
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.errorText, { color: colors.error }]}>{methodsQ.error.message}</Text>
        <Pressable accessibilityRole="button" onPress={() => methodsQ.refetch()}>
          <Text style={[styles.retryText, { color: colors.primary }]}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  if (methodsQ.data.length === 0) {
    return (
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.errorText, { color: colors.muted }]}>
          No payment methods are configured yet.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.stack}>
      {methodsQ.data.map((method) => {
        const isSelected = method.id === selectedId;
        return (
          <Pressable
            key={method.id}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            onPress={() =>
              onSelect({
                id: method.id,
                name: method.name,
                type: method.type,
                accountTitle: method.accountTitle,
                accountNumber: method.accountNumber,
                iban: method.iban,
                accountDetails: method.accountDetails,
                instructions: method.instructions,
              })
            }
            style={({ pressed }) => [
              styles.option,
              {
                backgroundColor: colors.surface,
                borderColor: isSelected ? colors.primary : colors.border,
                borderWidth: isSelected ? 1.5 : 1,
              },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.optionMain}>
              <Text style={[styles.optionName, { color: colors.foreground }]}>{method.name}</Text>
              <Text style={[styles.optionType, { color: colors.muted }]}>{method.type}</Text>
            </View>
            <View
              style={[
                styles.radio,
                {
                  borderColor: isSelected ? colors.primary : colors.border,
                  backgroundColor: isSelected ? colors.primary : "transparent",
                },
              ]}
            />
          </Pressable>
        );
      })}
      {selected?.accountDetails ? (
        <Text style={[styles.hint, { color: colors.muted }]}>
          Instructions: {selected.accountDetails}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 10, alignItems: "center" },
  loadingText: { fontSize: 12, fontWeight: "700" },
  errorText: { fontSize: 13, lineHeight: 19, textAlign: "center" },
  retryText: { fontSize: 13, fontWeight: "800" },
  stack: { gap: 8 },
  option: {
    borderRadius: 15,
    paddingHorizontal: 14,
    paddingVertical: 13,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  optionMain: { flex: 1, gap: 2 },
  optionName: { fontSize: 14, fontWeight: "800" },
  optionType: { fontSize: 12 },
  radio: { width: 19, height: 19, borderRadius: 10, borderWidth: 1.5 },
  hint: { fontSize: 12, lineHeight: 17 },
  pressed: { opacity: 0.8, transform: [{ scale: 0.99 }] },
});