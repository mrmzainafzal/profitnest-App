import { Banknote, Coins, TrendingUp, Users, Wallet } from "lucide-react";
import { Badge, Card, EmptyState, ErrorBanner, PageHeader, SpinnerOverlay, StatCard, TableWrap, Td, TdActions, Th } from "../components/ui";
import { trpc } from "../lib/trpc";
import { fmtDate, fmtMoney } from "../lib/format";

export function DashboardPage() {
  const stats = trpc.admin.users.stats.useQuery();
  const pendingDeposits = trpc.admin.deposits.listPending.useQuery();
  const pendingWithdrawals = trpc.admin.withdrawals.listPending.useQuery();

  if (stats.isError) return <ErrorBanner message={stats.error.message} onRetry={() => stats.refetch()} />;
  if (stats.isLoading || pendingDeposits.isLoading || pendingWithdrawals.isLoading) {
    return <SpinnerOverlay label="Loading dashboard…" />;
  }
  const s = stats.data!;

  return (
    <div>
      <PageHeader title="Dashboard" subtitle="Live platform overview — every number is computed by the backend." />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Users" value={String(s.totalUsers)} icon={<Users className="h-5 w-5" />} to="/users" />
        <StatCard label="Available Balance" value={fmtMoney(s.totalAvailableBalance)} icon={<Wallet className="h-5 w-5" />} />
        <StatCard
          label="Pending Deposits"
          value={String(s.pendingDeposits.count)}
          hint={`${fmtMoney(s.pendingDeposits.total)} awaiting review`}
          icon={<Banknote className="h-5 w-5" />}
          to="/deposits"
        />
        <StatCard
          label="Pending Withdrawals"
          value={String(s.pendingWithdrawals.count)}
          hint={`${fmtMoney(s.pendingWithdrawals.total)} awaiting review`}
          icon={<Wallet className="h-5 w-5" />}
          to="/withdrawals"
        />
        <StatCard label="Approved Deposits" value={fmtMoney(s.totalApprovedDeposits)} icon={<Banknote className="h-5 w-5" />} />
        <StatCard label="Approved Withdrawals" value={fmtMoney(s.totalApprovedWithdrawals)} icon={<Wallet className="h-5 w-5" />} />
        <StatCard
          label="Active Investments"
          value={String(s.activeInvestments.count)}
          hint={`${fmtMoney(s.activeInvestments.total)} deployed`}
          icon={<TrendingUp className="h-5 w-5" />}
          to="/investments"
        />
        <StatCard label="Profit Paid" value={fmtMoney(s.totalProfitsPaid)} hint={`${s.totalReferrals} referrals`} icon={<Coins className="h-5 w-5" />} to="/referrals" />
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Pending deposits
            </h2>
            <a href="/deposits" className="text-sm font-medium text-indigo-600 hover:underline">
              Review all
            </a>
          </div>
          {pendingDeposits.data?.length ? (
            <ul className="divide-y divide-slate-100">
              {pendingDeposits.data.map((d) => (
                <li key={d.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      {fmtMoney(d.amount)}{" "}
                      <span className="font-normal text-slate-500">• user #{d.userId}</span>
                    </p>
                    <p className="text-xs text-slate-500">
                      {d.methodName ?? "—"} {d.reference ? `• ${d.reference}` : ""} • {fmtDate(d.createdAt)}
                    </p>
                  </div>
                  <Badge value={d.status} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState label="No pending deposits" />
          )}
        </Card>

        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Pending withdrawals
            </h2>
            <a href="/withdrawals" className="text-sm font-medium text-indigo-600 hover:underline">
              Review all
            </a>
          </div>
          {pendingWithdrawals.data?.length ? (
            <ul className="divide-y divide-slate-100">
              {pendingWithdrawals.data.map((w) => (
                <li key={w.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      {fmtMoney(w.amount)}{" "}
                      <span className="font-normal text-slate-500">• user #{w.userId}</span>
                    </p>
                    <p className="text-xs text-slate-500">
                      {w.methodName ?? "—"} • {fmtDate(w.createdAt)}
                    </p>
                  </div>
                  <Badge value={w.status} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState label="No pending withdrawals" />
          )}
        </Card>
      </div>
    </div>
  );
}