import { Badge, EmptyState, ErrorBanner, PageHeader, SpinnerOverlay, TableWrap, Td, Th } from "../components/ui";
import { trpc } from "../lib/trpc";
import { fmtDate, fmtMoney } from "../lib/format";

const CREDIT_TYPES = new Set(["deposit", "profit", "referral", "adjustment"]);

export function TransactionsPage() {
  const txns = trpc.admin.transactions.listAll.useQuery({ limit: 100, offset: 0 });

  if (txns.isError) return <ErrorBanner message={txns.error.message} onRetry={() => txns.refetch()} />;
  if (txns.isLoading) return <SpinnerOverlay label="Loading ledger…" />;

  const rows = txns.data ?? [];
  return (
    <div>
      <PageHeader
        title="Transactions"
        subtitle="The immutable wallet ledger. Amounts are always positive; the type determines direction."
      />

      {rows.length ? (
        <TableWrap>
          <thead>
            <tr>
              <Th>ID</Th>
              <Th>User</Th>
              <Th>Type</Th>
              <Th>Amount</Th>
              <Th>Balance after</Th>
              <Th>Related</Th>
              <Th>Description</Th>
              <Th>Created</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((t) => {
              const credit = CREDIT_TYPES.has(t.type);
              return (
                <tr key={t.id}>
                  <Td>{t.id}</Td>
                  <Td>
                    <a href={`/users/${t.userId}`} className="text-indigo-600 hover:underline">
                      #{t.userId}
                    </a>
                  </Td>
                  <Td>
                    <Badge value={t.type} />
                  </Td>
                  <Td className={credit ? "font-medium text-emerald-700" : "font-medium text-red-700"}>
                    {credit ? "+" : "−"}
                    {fmtMoney(t.amount)}
                  </Td>
                  <Td>{fmtMoney(t.balanceAfter)}</Td>
                  <Td>
                    {t.relatedType ? (
                      <span className="font-mono text-xs text-slate-500">
                        {t.relatedType} #{t.relatedId ?? "—"}
                      </span>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </Td>
                  <Td className="max-w-sm truncate">{t.description ?? "—"}</Td>
                  <Td>{fmtDate(t.createdAt)}</Td>
                </tr>
              );
            })}
          </tbody>
        </TableWrap>
      ) : (
        <EmptyState label="The ledger is empty." />
      )}
    </div>
  );
}