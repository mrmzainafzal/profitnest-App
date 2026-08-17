import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import type { ReactNode } from "react";
import {
  BrowserRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { AuthGate } from "./auth/AuthGate";
import { AppShell } from "./components/AppShell";
import { createTRPCClient, trpc } from "./lib/trpc";
import { DashboardPage } from "./pages/Dashboard";
import { DepositsPage } from "./pages/Deposits";
import { InvestmentsPage } from "./pages/Investments";
import { NotificationsPage } from "./pages/Notifications";
import { PaymentMethodsPage } from "./pages/PaymentMethods";
import { PlansPage } from "./pages/Plans";
import { ReferralsPage } from "./pages/Referrals";
import { SettingsPage } from "./pages/Settings";
import { TransactionsPage } from "./pages/Transactions";
import { UserDetailPage } from "./pages/UserDetail";
import { UsersPage } from "./pages/Users";
import { WithdrawalsPage } from "./pages/Withdrawals";

function Shell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { data: me } = trpc.auth.me.useQuery();
  return (
    <AppShell pathname={location.pathname} onNavigate={navigate} adminName={me?.name ?? null}>
      {children}
    </AppShell>
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<DashboardPage />} />
      <Route path="/users" element={<UsersPage />} />
      <Route path="/users/:id" element={<UserDetailPage />} />
      <Route path="/deposits" element={<DepositsPage />} />
      <Route path="/withdrawals" element={<WithdrawalsPage />} />
      <Route path="/investments" element={<InvestmentsPage />} />
      <Route path="/plans" element={<PlansPage />} />
      <Route path="/payment-methods" element={<PaymentMethodsPage />} />
      <Route path="/transactions" element={<TransactionsPage />} />
      <Route path="/notifications" element={<NotificationsPage />} />
      <Route path="/referrals" element={<ReferralsPage />} />
      <Route path="/settings" element={<SettingsPage />} />
    </Routes>
  );
}

export default function App() {
  const [queryClient] = useState(() => new QueryClient());
  const [trpcClient] = useState(() => createTRPCClient());

  return (
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AuthGate>
            <Shell>
              <AppRoutes />
            </Shell>
          </AuthGate>
        </BrowserRouter>
      </QueryClientProvider>
    </trpc.Provider>
  );
}