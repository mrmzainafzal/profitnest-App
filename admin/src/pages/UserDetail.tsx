import { useParams } from "react-router-dom";
import { Badge, Card, EmptyState, ErrorBanner, PageHeader, SectionTitle, SpinnerOverlay, TableWrap, Td, Th } from "../components/ui";
import { trpc } from "../lib/trpc";
import { fmtDate, fmtMoney } from "../lib/format";

export function UserDetailPage() {
  const { id } = useParams<{ id: string }>();
  const userId = Number(id);
  const detail = trpc.admin.users.byId.useQuery({ id: userId });

  if (detail.isError) return <ErrorBanner message={detail.error.message} onRetry={() => detail.refetch()} />;
  if (detail.isLoading) return <SpinnerOverlay label="Loading user…" />;
  const d = detail.data;
  if (!d) {
    return <EmptyState label="User not found." />;
  }

  return (
    <div>
      <PageHeader
        title={d.user.name ?? "User"}
        subtitle={
          <>
            <span className="font-mono">#{d.user.openId}</span> — joined {fmtDate(d.user.createdAt)}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Wallet balance</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {fmtMoney(d.wallet?.balance ?? "0.00")}
          </p>
          <p className="text-xs text-slate-500">{d.wallet?.currency ?? "USD"}</p>
        </Card>
        <Card>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Role</p>
          <p className="mt-1">
            <Badge value={d.user.role} />
          </p>
          <p className="mt-1 text-xs text-slate-500">Login: {d.user.loginMethod ?? "—"}</p>
        </Card>
        <Card>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Activity</p>
          <p className="mt-1 text-sm text-slate-700">
            {d.deposits.length} deposits • {d.withdrawals.length} withdrawals • {d.investments.length}{" "}
            investments
          </p>
          <p className="mt-1 text-xs text-slate-500">Last signed in: {fmtDate(d.user.lastSignedIn)}</p>
        </Card>
      </div>

      <div className="mt-6">
        <SectionTitle>Deposits</SectionTitle>
        {d.deposits.length ? (
          <TableWrap>
            <thead>
              <tr>
                <Th>ID</Th>
                <Th>Amount</Th>
                <Th>Method</Th>
                <Th>Transaction ID</Th>
                <Th>Status</Th>
                <Th>Note</Th>
                <Th>Created</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {d.deposits.map((x) => (
                <tr key={x.id}>
                  <Td>{x.id}</Td>
                  <Td>{fmtMoney(x.amount)}</Td>
                  <Td>{x.methodName ?? "—"}</Td>
                  <Td>{x.transactionId ?? "—"}</Td>
                  <Td>
                    <Badge value={x.status} />
                  </Td>
                  <Td className="max-w-xs truncate">{x.rejectionReason ?? x.adminNote ?? "—"}</Td>
                  <Td>{fmtDate(x.createdAt)}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        ) : (
          <EmptyState label="No deposits" />
        )}
      </div>

      <div className="mt-6">
        <SectionTitle>Withdrawals</SectionTitle>
        {d.withdrawals.length ? (
          <TableWrap>
            <thead>
              <tr>
                <Th>ID</Th>
                <Th>Amount</Th>
                <Th>Method</Th>
                <Th>Status</Th>
                <Th>Account</Th>
                <Th>Note</Th>
                <Th>Created</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {d.withdrawals.map((x) => (
                <tr key={x.id}>
                  <Td>{x.id}</Td>
                  <Td>{fmtMoney(x.amount)}</Td>
                  <Td>{x.methodName ?? "—"}</Td>
                  <Td>
                    <Badge value={x.status} />
                  </Td>
                  <Td className="max-w-xs truncate">{x.accountDetails ?? "—"}</Td>
                  <Td className="max-w-xs truncate">{x.rejectionReason ?? x.adminNote ?? "—"}</Td>
                  <Td>{fmtDate(x.createdAt)}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        ) : (
          <EmptyState label="No withdrawals" />
        )}
      </div>

      <div className="mt-6">
        <SectionTitle>Investments</SectionTitle>
        {d.investments.length ? (
          <TableWrap>
            <thead>
              <tr>
                <Th>ID</Th>
                <Th>Plan</Th>
                <Th>Amount</Th>
                <Th>Daily rate</Th>
                <Th>Status</Th>
                <Th>Start</Th>
                <Th>End</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {d.investments.map((x) => (
                <tr key={x.id}>
                  <Td>{x.id}</Td>
                  <Td>{x.planName}</Td>
                  <Td>{fmtMoney(x.amount)}</Td>
                  <Td>{x.dailyRate}%</Td>
                  <Td>
                    <Badge value={x.status} />
                  </Td>
                  <Td>{fmtDate(x.startAt)}</Td>
                  <Td>{fmtDate(x.endAt)}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        ) : (
          <EmptyState label="No investments" />
        )}
      </div>

      <div className="mt-6">
        <SectionTitle>Wallet ledger</SectionTitle>
        {d.transactions.length ? (
          <TableWrap>
            <thead>
              <tr>
                <Th>ID</Th>
                <Th>Type</Th>
                <Th>Amount</Th>
                <Th>Balance after</Th>
                <Th>Description</Th>
                <Th>Created</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {d.transactions.map((x) => (
                <tr key={x.id}>
                  <Td>{x.id}</Td>
                  <Td>
                    <Badge value={x.type} />
                  </Td>
                  <Td>{fmtMoney(x.amount)}</Td>
                  <Td>{fmtMoney(x.balanceAfter)}</Td>
                  <Td className="max-w-sm truncate">{x.description ?? "—"}</Td>
                  <Td>{fmtDate(x.createdAt)}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        ) : (
          <EmptyState label="No ledger entries" />
        )}
      </div>
    </div>
  );
}