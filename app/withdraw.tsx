import { Link } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { ScreenHeader } from "@/components/screen-header";
import { FormInput } from "@/components/form-input";
import { PrimaryButton } from "@/components/primary-button";
import { StatusPill } from "@/components/status-pill";
import { MethodPicker, type SelectedMethod } from "@/components/method-picker";
import { useColors } from "@/hooks/use-colors";
import { trpc } from "@/lib/trpc";
import { formatMoney } from "@/lib/format";
function roundTwo(value: string): number | null {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Number(num.toFixed(2));
}
export default function WithdrawScreen() {
  const colors = useColors();
  const utils = trpc.useUtils();
  const walletQ = trpc.wallet.get.useQuery();
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<SelectedMethod | null>(null);
  const [accountDetails, setAccountDetails] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const balance = walletQ.data?.balance;
  const currency = walletQ.data?.currency ?? "USD";
  const create = trpc.withdrawals.create.useMutation({
    onSuccess: () => {
      setSubmitted(true);
      utils.wallet.summary.invalidate();
      utils.wallet.get.invalidate();
      utils.withdrawals.list.invalidate();
      utils.transactions.list.invalidate();
      utils.notifications.list.invalidate();
    },
    onError: (err) => setServerError(err.message),
  });
  const submit = () => {
    setServerError(null);
    const value = roundTwo(amount);
    if (value === null) {
      setFieldError("Enter an amount greater than zero.");
      return;
    }
    if (Number(value) > Number(balance ?? 0)) {
      setFieldError(
        `Amount exceeds your available balance (${formatMoney(balance, currency)}).`,
      );
      return;
    }
    if (!method) {
      setFieldError(null);
      setServerError("Select a payment method.");
      return;
    }
    if (!accountDetails.trim()) {
      setFieldError(null);
      setServerError("Enter your payout account details.");
      return;
    }
    setFieldError(null);
    create.mutate({
      amount: value,
      paymentMethodId: method.id,
      methodName: method.name,
      accountDetails: accountDetails.trim(),
    });
  };
  return (
    <ScreenContainer className="px-5" edges={["top", "left", "right"]}>
      {" "}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        {" "}
        <ScreenHeader
          eyebrow="WITHDRAWAL"
          title="Request a withdrawal."
          subtitle="Your request is validated by the server. The amount is deducted from your balance only after an administrator approves it."
          backHref="/wallet"
        />{" "}
        <View
          style={[
            styles.balanceCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {" "}
          <Text style={[styles.balanceLabel, { color: colors.muted }]}>
            AVAILABLE BALANCE
          </Text>{" "}
          <Text style={[styles.balanceValue, { color: colors.foreground }]}>
            {" "}
            {walletQ.data
              ? formatMoney(balance, currency)
              : walletQ.isPending
                ? "—"
                : "Unavailable"}{" "}
          </Text>{" "}
        </View>{" "}
        {submitted && create.data ? (
          <View
            style={[
              styles.successCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {" "}
            <StatusPill label="REQUEST SUBMITTED" tone="warning" />{" "}
            <Text style={[styles.successTitle, { color: colors.foreground }]}>
              Pending approval
            </Text>{" "}
            <Text style={[styles.successBody, { color: colors.muted }]}>
              {" "}
              Your withdrawal of {formatMoney(create.data.amount)} via{" "}
              {create.data.methodName ?? "your selected method"} has been
              submitted for review. Your balance will be debited only if an
              administrator approves the request.{" "}
            </Text>{" "}
            <View style={styles.successRows}>
              {" "}
              <View style={styles.detailRow}>
                {" "}
                <Text style={[styles.detailLabel, { color: colors.muted }]}>
                  Request
                </Text>{" "}
                <Text
                  style={[styles.detailValue, { color: colors.foreground }]}
                >
                  #{create.data.id}
                </Text>{" "}
              </View>{" "}
              <View style={styles.detailRow}>
                {" "}
                <Text style={[styles.detailLabel, { color: colors.muted }]}>
                  Status
                </Text>{" "}
                <Text style={[styles.detailValue, { color: colors.warning }]}>
                  Pending
                </Text>{" "}
              </View>{" "}
            </View>{" "}
            <Link href="/wallet" asChild>
              {" "}
              <PrimaryButton label="Back to wallet" onPress={() => {}} />{" "}
            </Link>{" "}
          </View>
        ) : (
          <>
            {" "}
            <View style={styles.formCard}>
              {" "}
              <FormInput
                label="Amount"
                value={amount}
                onChangeText={(value) => {
                  setAmount(value.replace(/[^0-9.]/g, ""));
                  setFieldError(null);
                  setServerError(null);
                }}
                placeholder="0.00"
                keyboardType="decimal-pad"
                error={fieldError}
              />{" "}
              <Text style={[styles.sectionLabel, { color: colors.foreground }]}>
                Payment method
              </Text>{" "}
              <MethodPicker
                selectedId={method?.id ?? null}
                onSelect={(m) => setMethod(m)}
              />{" "}
              <FormInput
                label="Payout details"
                value={accountDetails}
                onChangeText={(value) => {
                  setAccountDetails(value);
                  setServerError(null);
                }}
                placeholder="Account number, wallet address, or instructions for your selected method"
                multiline
              />{" "}
              {serverError ? (
                <Text style={[styles.serverError, { color: colors.error }]}>
                  {serverError}
                </Text>
              ) : null}{" "}
              <PrimaryButton
                label="Submit withdrawal request"
                loading={create.isPending}
                onPress={submit}
              />{" "}
            </View>{" "}
            <View
              style={[
                styles.noticeCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              {" "}
              <Text style={[styles.noticeTitle, { color: colors.foreground }]}>
                Important
              </Text>{" "}
              <Text style={[styles.noticeBody, { color: colors.muted }]}>
                {" "}
                Withdrawals are processed by an administrator. Duplicate
                requests and amounts exceeding your balance are rejected by the
                server.{" "}
              </Text>{" "}
            </View>{" "}
          </>
        )}{" "}
      </ScrollView>{" "}
    </ScreenContainer>
  );
}
const styles = StyleSheet.create({
  content: { paddingTop: 20, paddingBottom: 36, gap: 16 },
  balanceCard: { borderRadius: 18, borderWidth: 1, padding: 17, gap: 4 },
  balanceLabel: { fontSize: 11, fontWeight: "800", letterSpacing: 1.2 },
  balanceValue: { fontSize: 26, lineHeight: 33, fontWeight: "800" },
  formCard: { gap: 14 },
  sectionLabel: { fontSize: 13, fontWeight: "800" },
  serverError: { fontSize: 13, fontWeight: "700", lineHeight: 19 },
  noticeCard: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 5 },
  noticeTitle: { fontSize: 14, fontWeight: "800" },
  noticeBody: { fontSize: 12, lineHeight: 19 },
  successCard: { borderRadius: 20, borderWidth: 1, padding: 20, gap: 10 },
  successTitle: { fontSize: 20, fontWeight: "800" },
  successBody: { fontSize: 14, lineHeight: 21 },
  successRows: { gap: 10 },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  detailLabel: { fontSize: 13, fontWeight: "700" },
  detailValue: { fontSize: 14, fontWeight: "800" },
});
