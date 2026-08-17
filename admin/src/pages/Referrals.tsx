import { Badge, EmptyState, ErrorBanner, PageHeader, SpinnerOverlay, TableWrap, Td, Th } from "../components/ui";
import { trpc } from "../lib/trpc";
import { fmtDate, fmtMoney } from "../lib/format";

export function ReferralsPage() {
  const referrals = trpc.admin.referrals.list.useQuery();

  if (referrals.isError)
    return <ErrorBanner message={referrals.error.message} onRetry={() => referrals.refetch()} />;
  if (referrals.isLoading) return <SpinnerOverlay label="Loading referrals…" />;

  const rows = referrals.data ?? [];
  return (
    <div>
      <PageHeader
        title="Referrals"
        subtitle="Referrer → referred relationships. Rewards are paid out through the wallet ledger."
      />

      {rows.length ? (
        <TableWrap>
          <thead>
            <tr>
              <Th>ID</Th>
              <Th>Referrer</Th>
              <Th>Referred user</Th>
              <Th>Code</Th>
              <Th>Reward</Th>
              <Th>Status</Th>
              <Th>Created</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.id}>
                <Td>{r.id}</Td>
                <Td>
                  <a href={`/users/${r.referrerUserId}`} className="text-indigo-600 hover:underline">
                    {r.referrerName ?? `#${r.referrerUserId}`}
                  </a>
                </Td>
                <Td>
                  <a href={`/users/${r.referredUserId}`} className="text-indigo-600 hover:underline">
                    {r.referredName ?? `#${r.referredUserId}`}
                  </a>
                </Td>
                <Td className="font-mono text-xs">{r.referralCode}</Td>
                <Td>{fmtMoney(r.rewardAmount)}</Td>
                <Td>
                  <Badge value={r.status} />
                </Td>
                <Td>{fmtDate(r.createdAt)}</Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      ) : (
        <EmptyState label="No referrals yet." />
      )}
    </div>
  );
}