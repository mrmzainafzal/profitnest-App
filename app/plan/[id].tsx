import { Link, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { ScreenHeader } from "@/components/screen-header";
import { ErrorState } from "@/components/error-state";
import { EmptyState } from "@/components/empty-state";
import { FormInput } from "@/components/form-input";
import { PrimaryButton } from "@/components/primary-button";
import { StatusPill } from "@/components/status-pill";
import { useColors } from "@/hooks/use-colors";
import { trpc } from "@/lib/trpc";
import { formatMoney } from "@/lib/format";

type Step = "form" | "confirm" | "success";

function roundTwo(value: string): number | null {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Number(num.toFixed(2));
}

export default function PlanDetailsScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const utils = trpc.useUtils();
  const plansQ = trpc.plans.list.useQuery({ activeOnly: true });
  const plan = useMemo(
    () => plansQ.data?.find((p) => String(p.id) === params.id) ?? null,
    [plansQ.data, params.id],
  );

  const [step, setStep] = useState<Step>("form");
  const [amount, setAmount] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const invest = trpc.investments.create.useMutation({
    onSuccess: () => {
      setStep("success");
      utils.wallet.get.invalidate();
      utils.wallet.summary.invalidate();
      utils.investments.list.invalidate();
      utils.plans.list.invalidate();
      utils.transactions.list.invalidate();
      utils.notifications.list.invalidate();
    },
    onError: (err) => {
      setServerError(err.message);
      setStep("form");
    },
  });

  if (plansQ.isPending) {
    return (
      <ScreenContainer className="px-5" edges={["top", "left", "right"]}>
        <ScrollView contentContainerStyle={styles.content}>
          <ScreenHeader eyebrow="PLAN" title="Loading plan…" />
        </ScrollView>
      </ScreenContainer>
    );
  }

  if (plansQ.error) {
    return (
      <ScreenContainer className="px-5" edges={["top", "left", "right"]}>
        <ScrollView contentContainerStyle={styles.content}>
          <ScreenHeader eyebrow="PLAN" title="Plan unavailable" />
          <ErrorState message={plansQ.error.message} onRetry={() => plansQ.refetch()} />
        </ScrollView>
      </ScreenContainer>
    );
  }

  if (!plan) {
    return (
      <ScreenContainer className="px-5" edges={["top", "left", "right"]}>
        <ScrollView contentContainerStyle={styles.content}>
          <ScreenHeader eyebrow="PLAN" title="Plan not found" />
          <EmptyState title="This plan is no longer available" body="It may have been unpublished by your administrator." />
          <Link href="/plans" asChild>
            <PrimaryButton label="View plans" onPress={() => {}} />
          </Link>
        </ScrollView>
      </ScreenContainer>
    );
  }

  const minAmount = Number(plan.minAmount);
  const maxAmount = Number(plan.maxAmount);
  const hasMax = maxAmount > 0;

  const beginReview = () => {
    setServerError(null);
    setFieldError(null);
    const value = roundTwo(amount);
    if (value === null) {
      setFieldError("Enter an amount greater than zero.");
      return;
    }
    if (value < minAmount) {
      setFieldError(`Minimum investment is ${formatMoney(plan.minAmount)}.`);
      return;
    }
    if (hasMax && value > maxAmount) {
      setFieldError(`Maximum investment is ${formatMoney(plan.maxAmount)}.`);
      return;
    }
    setStep("confirm");
  };

  const confirmInvestment = () => {
    const value = roundTwo(amount);
    if (value === null) return;
    setServerError(null);
    invest.mutate({ planId: plan.id, amount: value });
  };

  return (
    <ScreenContainer className="px-5" edges={["top", "left", "right"]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <ScreenHeader eyebrow="PLAN DETAILS" title={plan.name} backHref="/plans" />

        {step === "success" ? (
          <View style={[styles.successCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <StatusPill label="INVESTMENT ACTIVE" tone="success" />
            <Text style={[styles.successTitle, { color: colors.foreground }]}>
              Investment started
            </Text>
            <Text style={[styles.successBody, { color: colors.muted }]}>
              Your {plan.name} investment of {formatMoney(invest.data?.amount ?? amount)} was
              debited from your wallet and is now active. Returns are credited by the server when
              your investment completes.
            </Text>
            <View style={styles.successActions}>
              <Link href="/investments" asChild>
                <PrimaryButton label="View my investments" onPress={() => {}} />
              </Link>
              <Link href="/(tabs)" asChild>
                <PrimaryButton label="Back to home" onPress={() => {}} tone="danger" />
              </Link>
            </View>
          </View>
        ) : (
          <>
            <View style={[styles.detailCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.description, { color: colors.muted }]}>
                {plan.description ?? "Terms are provided by your administrator."}
              </Text>
              <View style={[styles.detailRow]}>
                <Text style={[styles.detailLabel, { color: colors.muted }]}>Minimum</Text>
                <Text style={[styles.detailValue, { color: colors.foreground }]}>{formatMoney(plan.minAmount)}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={[styles.detailLabel, { color: colors.muted }]}>Maximum</Text>
                <Text style={[styles.detailValue, { color: colors.foreground }]}>
                  {hasMax ? formatMoney(plan.maxAmount) : "No limit"}
                </Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={[styles.detailLabel, { color: colors.muted }]}>Daily rate</Text>
                <Text style={[styles.detailValue, { color: colors.foreground }]}>{plan.dailyRate}% per day</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={[styles.detailLabel, { color: colors.muted }]}>Duration</Text>
                <Text style={[styles.detailValue, { color: colors.foreground }]}>{plan.durationDays} days</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={[styles.detailLabel, { color: colors.muted }]}>Availability</Text>
                <Text style={[styles.detailValue, { color: colors.success }]}>Active</Text>
              </View>
            </View>

            <View style={[styles.noticeCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.noticeTitle, { color: colors.foreground }]}>Before you invest</Text>
              <Text style={[styles.noticeBody, { color: colors.muted }]}>
                Your investment amount is debited from your wallet immediately. The daily rate is
                informational; the server calculates and credits returns when your investment completes.
                Returns are never guaranteed.
              </Text>
            </View>

            {step === "form" ? (
              <View style={styles.formCard}>
                <FormInput
                  label={`Investment amount (${formatMoney(plan.minAmount)} minimum)`}
                  value={amount}
                  onChangeText={(value) => {
                    setAmount(value.replace(/[^0-9.]/g, ""));
                    setFieldError(null);
                  }}
                  placeholder="0.00"
                  keyboardType="decimal-pad"
                  error={fieldError ?? serverError}
                />
                <PrimaryButton label="Review investment" onPress={beginReview} />
              </View>
            ) : (
              <View style={styles.formCard}>
                <View style={[styles.confirmRow, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  <Text style={[styles.confirmLabel, { color: colors.muted }]}>Investing</Text>
                  <Text style={[styles.confirmValue, { color: colors.foreground }]}>{formatMoney(amount)}</Text>
                </View>
                {serverError ? (
                  <Text style={[styles.serverError, { color: colors.error }]}>{serverError}</Text>
                ) : null}
                <PrimaryButton
                  label="Confirm investment"
                  loading={invest.isPending}
                  onPress={confirmInvestment}
                />
                <PrimaryButton
                  label="Edit amount"
                  onPress={() => {
                    setStep("form");
                    setServerError(null);
                  }}
                  tone="danger"
                />
              </View>
            )}
          </>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 20, paddingBottom: 36, gap: 16 },
  detailCard: { borderRadius: 18, borderWidth: 1, padding: 18, gap: 12 },
  description: { fontSize: 14, lineHeight: 21 },
  detailRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  detailLabel: { fontSize: 13, fontWeight: "700" },
  detailValue: { fontSize: 14, fontWeight: "800" },
  noticeCard: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 5 },
  noticeTitle: { fontSize: 14, fontWeight: "800" },
  noticeBody: { fontSize: 12, lineHeight: 18 },
  formCard: { gap: 12 },
  confirmRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  confirmLabel: { fontSize: 13, fontWeight: "700" },
  confirmValue: { fontSize: 16, fontWeight: "800" },
  serverError: { fontSize: 13, fontWeight: "700", lineHeight: 19 },
  successCard: { borderRadius: 18, borderWidth: 1, padding: 20, gap: 10 },
  successTitle: { fontSize: 20, fontWeight: "800" },
  successBody: { fontSize: 14, lineHeight: 21 },
  successActions: { gap: 10, marginTop: 8 },
});