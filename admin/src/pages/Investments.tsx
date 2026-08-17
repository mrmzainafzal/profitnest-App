import { useState } from "react";
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  PageHeader,
  SpinnerOverlay,
  SuccessBanner,
  TableWrap,
  Td,
  TdActions,
  Th,
} from "../components/ui";
import { trpc } from "../lib/trpc";
import { fmtDate, fmtMoney } from "../lib/format";

export function InvestmentsPage() {
  const utils = trpc.useUtils();
  const [completeId, setCompleteId] = useState<number | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const investments = trpc.admin.investments.listAll.useQuery({ limit: 100, offset: 0 });
  const complete = trpc.admin.investments.complete.useMutation({
    onSuccess: async () => {
      setFlash("Investment completed — the total return was credited to the user.");
      setCompleteId(null);
      await utils.admin.investments.invalidate();
      await utils.admin.users.stats.invalidate();
      await utils.admin.transactions.invalidate();
    },
  });

  if (investments.isError)
    return <ErrorBanner message={investments.error.message} onRetry={() => investments.refetch()} />;
  if (investments.isLoading) return <SpinnerOverlay label="Loading investments…" />;

  const rows = investments.data ?? [];
  const activeCount = rows.filter((i) => i.status === "active").length;

  return (
    <div>
      <PageHeader
        title="Investments"
        subtitle={`${activeCount} active. Completing an investment credits the projected return (amount × (1 + rate × days)) as profit.`}
      />

      {flash ? <div className="mb-4"><SuccessBanner message={flash} /></div> : null}
      {complete.isError && (
        <div className="mb-4">
          <ErrorBanner message={complete.error.message} />
        </div>
      )}

      {rows.length ? (
        <TableWrap>
          <thead>
            <tr>
              <Th>ID</Th>
              <Th>User</Th>
              <Th>Plan</Th>
              <Th>Amount</Th>
              <Th>Daily rate</Th>
              <Th>Days</Th>
              <Th>Status</Th>
              <Th>Start</Th>
              <Th>End</Th>
              <Th />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((i) => (
              <tr key={i.id}>
                <Td>{i.id}</Td>
                <Td>
                  <a href={`/users/${i.userId}`} className="text-indigo-600 hover:underline">
                    #{i.userId}
                  </a>
                </Td>
                <Td>{i.planName}</Td>
                <Td className="font-medium">{fmtMoney(i.amount)}</Td>
                <Td>{i.dailyRate}%</Td>
                <Td>{i.durationDays}</Td>
                <Td>
                  <Badge value={i.status} />
                </Td>
                <Td>{fmtDate(i.startAt)}</Td>
                <Td>{fmtDate(i.endAt)}</Td>
                <TdActions>
                  {i.status === "active" ? (
                    <Button variant="success" onClick={() => setCompleteId(i.id)}>
                      Complete
                    </Button>
                  ) : null}
                </TdActions>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      ) : (
        <EmptyState label="No investments yet." />
      )}

      {completeId != null ? (
        <ConfirmDialog
          title="Complete investment"
          message={`Complete investment #${completeId}? The projected return will be credited to the user's wallet as profit and they will be notified. This cannot be undone.`}
          confirmLabel="Complete"
          tone="success"
          loading={complete.isPending}
          onConfirm={() => complete.mutate({ id: completeId })}
          onCancel={() => setCompleteId(null)}
        />
      ) : null}
    </div>
  );
}