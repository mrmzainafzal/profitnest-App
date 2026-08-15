import { useLocalSearchParams } from "expo-router";
import { FeatureScreen } from "@/components/feature-screen";

const content: Record<string, { eyebrow: string; title: string; description: string; items: string[] }> = {
  wallet: { eyebrow: "WALLET", title: "Your money, accounted for.", description: "View available, pending, referral, invested, and earnings balances from the server-backed wallet ledger.", items: ["Immutable ledger entries for every financial change", "Deposit and withdrawal actions remain server-authoritative", "Transaction references and statuses are preserved"] },
  transactions: { eyebrow: "TRANSACTIONS", title: "A clear activity trail.", description: "Review deposits, investments, earnings, withdrawals, referrals, and adjustments with pagination and status details.", items: ["Date, type, amount, status, and reference", "Friendly empty and error states", "No balance changes without a corresponding ledger entry"] },
  notifications: { eyebrow: "NOTIFICATIONS", title: "Stay in the loop.", description: "Important account events and system announcements will appear in one focused notification center.", items: ["Unread count and read state", "Deposit, withdrawal, investment, and referral events", "Push delivery can be connected through the backend"] },
  deposit: { eyebrow: "DEPOSIT", title: "Add funds securely.", description: "Create a payment order through the backend, then complete the configured provider-hosted checkout. The app never credits your balance directly.", items: ["Payment-provider abstraction", "Pending, successful, failed, and cancelled states", "Verified callback/webhook before wallet credit"] },
  withdraw: { eyebrow: "WITHDRAWAL", title: "Request a withdrawal.", description: "Submit a payout request using configured methods, limits, fees, and required details supplied by the backend.", items: ["Available balance and net amount review", "Duplicate-request and limit validation", "Pending, processing, completed, rejected, and failed statuses"] },
  referrals: { eyebrow: "REFERRALS", title: "Grow your network.", description: "View your server-generated referral code, link, history, and earnings without hard-coded commission rules.", items: ["Referral code and shareable link", "Total referrals and referral earnings", "Rules controlled by the backend"] },
  profile: { eyebrow: "PROFILE", title: "Your account, your control.", description: "Manage profile information, password, support access, legal documents, notification preferences, and logout.", items: ["Full name and mobile number", "Account status and referral code", "Secure password change and session handling"] },
};

export default function SecondaryScreen() {
  const params = useLocalSearchParams<{ screen?: string[] }>();
  const key = params.screen?.[0] ?? "profile";
  const screen = content[key] ?? content.profile;
  return <FeatureScreen {...screen} />;
}
