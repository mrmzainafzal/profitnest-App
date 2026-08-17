import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { Link } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { ScreenHeader } from "@/components/screen-header";
import { FormInput } from "@/components/form-input";
import { PrimaryButton } from "@/components/primary-button";
import { StatusPill } from "@/components/status-pill";
import { MethodPicker, type SelectedMethod } from "@/components/method-picker";
import { useColors } from "@/hooks/use-colors";
import { trpc } from "@/lib/trpc";
import { formatDateTime, formatMoney } from "@/lib/format";

function roundTwo(value: string): number | null {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Number(num.toFixed(2));
}

type PickedProof = {
  uri: string;
  base64: string;
  mimeType: string;
  fileName: string | null;
};

function friendlyError(err: unknown): string | null {
  const message =
    err && typeof err === "object" && "message" in err
      ? String((err as { message: unknown }).message ?? "")
      : "";
  if (!message.trim()) return "Something went wrong. Please try again.";
  if (/invalid session/i.test(message)) return "Your session expired. Please sign in again.";
  return message;
}

export default function DepositScreen() {
  const colors = useColors();
  const utils = trpc.useUtils();
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<SelectedMethod | null>(null);
  const [transactionId, setTransactionId] = useState("");
  const [senderName, setSenderName] = useState("");
  const [senderAccountNumber, setSenderAccountNumber] = useState("");
  const [proof, setProof] = useState<PickedProof | null>(null);
  const [copied, setCopied] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const historyQ = trpc.deposits.list.useQuery();

  const upload = trpc.deposits.uploadProof.useMutation();
  const create = trpc.deposits.create.useMutation({
    onSuccess: () => {
      setSubmitted(true);
      utils.wallet.summary.invalidate();
      utils.wallet.get.invalidate();
      utils.deposits.list.invalidate();
      utils.transactions.list.invalidate();
      utils.notifications.list.invalidate();
    },
    onError: (err) => setServerError(friendlyError(err) ?? "Something went wrong. Please try again."),
  });

  const pickScreenshot = async () => {
    setServerError(null);
    setFieldError(null);
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: false,
      quality: 0.5,
      base64: true,
    });
    if (result.canceled || result.assets.length === 0) return;
    const asset = result.assets[0];
    if (!asset.base64) {
      setServerError("Could not read the screenshot. Please pick another image.");
      return;
    }
    setProof({
      uri: asset.uri,
      base64: asset.base64,
      mimeType: asset.mimeType ?? "image/jpeg",
      fileName: asset.fileName ?? null,
    });
  };

  const copyAccountNumber = async () => {
    if (!method?.accountNumber) return;
    await Clipboard.setStringAsync(method.accountNumber);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const submit = async () => {
    setServerError(null);
    const value = roundTwo(amount);
    if (value === null) {
      setFieldError("Enter an amount greater than zero.");
      return;
    }
    if (!method) {
      setFieldError(null);
      setServerError("Select a payment method.");
      return;
    }
    const txId = transactionId.trim();
    if (!txId) {
      setFieldError("Enter the transaction/reference ID of your payment.");
      return;
    }
    if (txId.length > 100) {
      setFieldError("Transaction ID is too long.");
      return;
    }
    if (!proof) {
      setFieldError(null);
      setServerError("Upload a screenshot of the payment you made.");
      return;
    }
    setFieldError(null);

    try {
      let proofUrl: string | undefined;
      let proofKey: string | undefined;
      if (proof) {
        const uploaded = await upload.mutateAsync({
          data: proof.base64,
          mimeType: proof.mimeType,
          fileName: proof.fileName,
        });
        proofUrl = uploaded.url;
        proofKey = uploaded.key;
      }
      create.mutate({
        amount: value,
        paymentMethodId: method.id,
        transactionId: txId,
        reference: txId,
        senderName: senderName.trim() || undefined,
        senderAccountNumber: senderAccountNumber.trim() || undefined,
        proofUrl,
        proofKey,
      });
    } catch (err) {
      setServerError(friendlyError(err) ?? "Upload failed. Please try again.");
    }
  };

  const busy = upload.isPending || create.isPending;
  const history = historyQ.data ?? [];

  return (
    <ScreenContainer className="px-5" edges={["top", "left", "right"]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <ScreenHeader
          eyebrow="DEPOSIT"
          title="Add funds manually."
          subtitle="Transfer the amount to the payment account shown, then submit your proof. Your wallet is credited only after an administrator approves the deposit."
          backHref="/wallet"
        />

        {submitted && create.data ? (
          <View
            style={[
              styles.successCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <StatusPill label="DEPOSIT SUBMITTED" tone="warning" />
            <Text style={[styles.successTitle, { color: colors.foreground }]}>
              Deposit submitted successfully.
            </Text>
            <Text style={[styles.successBody, { color: colors.muted }]}>
              Your payment is pending admin verification. Your wallet is not
              credited until the deposit is approved.
            </Text>
            <View style={styles.successRows}>
              <View style={styles.detailRow}>
                <Text style={[styles.detailLabel, { color: colors.muted }]}>Request ID</Text>
                <Text style={[styles.detailValue, { color: colors.foreground }]}>#{create.data.id}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={[styles.detailLabel, { color: colors.muted }]}>Amount</Text>
                <Text style={[styles.detailValue, { color: colors.foreground }]}>
                  {formatMoney(create.data.amount)}
                </Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={[styles.detailLabel, { color: colors.muted }]}>Status</Text>
                <Text style={[styles.detailValue, { color: colors.warning }]}>Pending</Text>
              </View>
            </View>
            <Link href="/wallet" asChild>
              <PrimaryButton label="Back to wallet" onPress={() => {}} />
            </Link>
          </View>
        ) : (
          <>
            <View style={styles.formCard}>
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
              />

              <View style={styles.fieldLabel}>
                <Text style={[styles.sectionLabel, { color: colors.foreground }]}>
                  Payment method
                </Text>
              </View>
              <MethodPicker
                selectedId={method?.id ?? null}
                onSelect={(m) => {
                  setMethod(m);
                  setServerError(null);
                }}
              />

              {method ? (
                <View
                  style={[
                    styles.detailsCard,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.detailsTitle, { color: colors.foreground }]}>
                    Deposit via {method.name}
                  </Text>
                  {method.accountTitle ? (
                    <View style={styles.detailLine}>
                      <Text style={[styles.detailKey, { color: colors.muted }]}>Account title</Text>
                      <Text style={[styles.detailValue2, { color: colors.foreground }]}>
                        {method.accountTitle}
                      </Text>
                    </View>
                  ) : null}
                  {method.accountNumber ? (
                    <View style={styles.detailLine}>
                      <Text style={[styles.detailKey, { color: colors.muted }]}>Account number</Text>
                      <View style={styles.accountValueRow}>
                        <Text style={[styles.detailValue2, { color: colors.foreground }]}>
                          {method.accountNumber}
                        </Text>
                        <Pressable
                          accessibilityRole="button"
                          onPress={copyAccountNumber}
                          style={[styles.copyButton, { borderColor: colors.primary }]}
                        >
                          <Text style={[styles.copyButtonText, { color: colors.primary }]}>
                            {copied ? "Copied" : "Copy"}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : null}
                  {method.iban ? (
                    <View style={styles.detailLine}>
                      <Text style={[styles.detailKey, { color: colors.muted }]}>IBAN</Text>
                      <View style={styles.accountValueRow}>
                        <Text style={[styles.detailValue2, { color: colors.foreground }]}>
                          {method.iban}
                        </Text>
                        <Pressable
                          accessibilityRole="button"
                          onPress={async () => {
                            await Clipboard.setStringAsync(method.iban ?? "");
                            setCopied(true);
                            setTimeout(() => setCopied(false), 1600);
                          }}
                          style={[styles.copyButton, { borderColor: colors.primary }]}
                        >
                          <Text style={[styles.copyButtonText, { color: colors.primary }]}>
                            {copied ? "Copied" : "Copy"}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : null}
                  {method.instructions ? (
                    <Text style={[styles.instructions, { color: colors.muted }]}>
                      {method.instructions}
                    </Text>
                  ) : null}
                </View>
              ) : null}

              <View style={styles.proofBlock}>
                <Text style={[styles.sectionLabel, { color: colors.foreground }]}>
                  Payment proof
                </Text>
                {proof ? (
                  <View
                    style={[
                      styles.proofCard,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <Image source={{ uri: proof.uri }} style={styles.preview} contentFit="cover" />
                    <View style={styles.proofActions}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={pickScreenshot}
                        style={[styles.smallButton, { borderColor: colors.primary }]}
                      >
                        <Text style={[styles.smallButtonText, { color: colors.primary }]}>
                          Replace image
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => setProof(null)}
                        style={[styles.smallButton, { borderColor: colors.error }]}
                      >
                        <Text style={[styles.smallButtonText, { color: colors.error }]}>
                          Remove
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    onPress={pickScreenshot}
                    style={[
                      styles.uploadZone,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.uploadTitle, { color: colors.foreground }]}>
                      Upload screenshot
                    </Text>
                    <Text style={[styles.uploadHint, { color: colors.muted }]}>
                      A photo of your payment receipt or transfer confirmation
                    </Text>
                  </Pressable>
                )}
              </View>

              <FormInput
                label="Transaction / reference ID *"
                value={transactionId}
                onChangeText={(value) => {
                  setTransactionId(value);
                  setFieldError(null);
                  setServerError(null);
                }}
                placeholder="Enter transaction/reference ID"
                autoCapitalize="none"
                error={fieldError}
              />
              <FormInput
                label="Sender name (optional)"
                value={senderName}
                onChangeText={setSenderName}
                placeholder="Account name used for the transfer"
              />
              <FormInput
                label="Sender account (optional)"
                value={senderAccountNumber}
                onChangeText={setSenderAccountNumber}
                placeholder="Account number used for the transfer"
                autoCapitalize="none"
                hint="Helps the admin verify your payment faster."
              />

              {serverError ? (
                <Text style={[styles.serverError, { color: colors.error }]}>{serverError}</Text>
              ) : null}
              <PrimaryButton label="Submit deposit" loading={busy} onPress={submit} />
            </View>

            <View
              style={[
                styles.noticeCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.noticeTitle, { color: colors.foreground }]}>How it works</Text>
              <Text style={[styles.noticeBody, { color: colors.muted }]}>
                1. Transfer the exact amount to the account above using your own
                payment app.{"\n"}2. Save the transaction/reference ID.{"\n"}3.
                Upload a screenshot of the payment as proof.{"\n"}4. Submit the
                deposit request — it stays pending.{"\n"}5. An administrator
                verifies the payment; approval credits your wallet.
              </Text>
            </View>

            {historyQ.isError ? (
              <Text style={[styles.serverError, { color: colors.error }]}>
                {friendlyError(historyQ.error) ?? "Could not load your deposit history."}
              </Text>
            ) : history.length > 0 ? (
              <View>
                <View style={styles.historyHeader}>
                  <Text style={[styles.sectionLabel, { color: colors.foreground }]}>
                    Your deposit requests
                  </Text>
                </View>
                <View
                  style={[
                    styles.listCard,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  {history.map((d, index) => (
                    <View
                      key={d.id}
                      style={[
                        styles.historyRow,
                        index > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                      ]}
                    >
                      <View style={styles.historyMain}>
                        <View style={styles.historyTop}>
                          <Text style={[styles.historyAmount, { color: colors.foreground }]}>
                            {formatMoney(d.amount)}
                          </Text>
                          <StatusPill label={d.status} tone={d.status === "approved" ? "success" : d.status === "rejected" ? "error" : "warning"} />
                        </View>
                        <Text style={[styles.historyMeta, { color: colors.muted }]}>
                          {d.methodName ?? "Payment method"} · {d.transactionId ?? d.reference ?? `#${d.id}`}
                        </Text>
                        <Text style={[styles.historyDate, { color: colors.muted }]}>
                          {formatDateTime(d.createdAt)}
                        </Text>
                        {d.status === "rejected" && d.rejectionReason ? (
                          <Text style={[styles.historyReason, { color: colors.error }]}>
                            Reason: {d.rejectionReason}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 20, paddingBottom: 36, gap: 16 },
  formCard: { gap: 14 },
  fieldLabel: { marginTop: 4 },
  sectionLabel: { fontSize: 13, fontWeight: "800" },
  serverError: { fontSize: 13, fontWeight: "700", lineHeight: 19 },
  detailsCard: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 10 },
  detailsTitle: { fontSize: 15, fontWeight: "800" },
  detailLine: { gap: 2 },
  detailKey: { fontSize: 11, fontWeight: "700" },
  detailValue2: { fontSize: 14, fontWeight: "800" },
  accountValueRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  copyButton: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  copyButtonText: { fontSize: 12, fontWeight: "800" },
  instructions: { fontSize: 12, lineHeight: 18 },
  proofBlock: { gap: 8 },
  proofCard: { borderRadius: 18, borderWidth: 1, padding: 12, gap: 10 },
  preview: { width: "100%", height: 180, borderRadius: 12 },
  proofActions: { flexDirection: "row", gap: 10 },
  smallButton: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 9,
    alignItems: "center",
  },
  smallButtonText: { fontSize: 13, fontWeight: "800" },
  uploadZone: {
    borderRadius: 18,
    borderWidth: 1,
    borderStyle: "dashed",
    paddingVertical: 26,
    alignItems: "center",
    gap: 4,
  },
  uploadTitle: { fontSize: 14, fontWeight: "800" },
  uploadHint: { fontSize: 12, textAlign: "center", paddingHorizontal: 20 },
  noticeCard: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 5 },
  noticeTitle: { fontSize: 14, fontWeight: "800" },
  noticeBody: { fontSize: 12, lineHeight: 19 },
  successCard: { borderRadius: 20, borderWidth: 1, padding: 20, gap: 10 },
  successTitle: { fontSize: 18, fontWeight: "800" },
  successBody: { fontSize: 14, lineHeight: 21 },
  successRows: { gap: 10 },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  detailLabel: { fontSize: 13, fontWeight: "700" },
  detailValue: { fontSize: 14, fontWeight: "800" },
  historyHeader: { marginBottom: 8 },
  listCard: { borderRadius: 18, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 4 },
  historyRow: { paddingVertical: 12, gap: 3 },
  historyMain: { flex: 1, gap: 3 },
  historyTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  historyAmount: { fontSize: 15, fontWeight: "800" },
  historyMeta: { fontSize: 12 },
  historyDate: { fontSize: 11 },
  historyReason: { fontSize: 12, fontWeight: "700", marginTop: 2 },
});