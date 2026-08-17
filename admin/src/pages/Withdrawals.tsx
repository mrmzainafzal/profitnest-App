import { useState } from "react";
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  errMsg,
  ErrorBanner,
  NoteInput,
  PageHeader,
  SpinnerOverlay,
  StatusFilter,
  SuccessBanner,
  TableWrap,
  Td,
  TdActions,
  Th,
} from "../components/ui";
import { trpc } from "../lib/trpc";
import { fmtDate, fmtMoney } from "../lib/format";

type Status = "all" | "pending" | "approved" | "rejected";

export function WithdrawalsPage() {
  const utils = trpc.useUtils();
  const [status, setStatus] = useState<Status>("all");
  const [action, setAction] = useState<{ kind: "approve" | "reject"; id: number } | null>(null);
  const [note, setNote] = useState("");
  const [flash, setFlash] = useState<string | null>(null);

  const withdrawals = trpc.admin.withdrawals.listAll.useQuery({ limit: 100, offset: 0 });

  const approve = trpc.admin.withdrawals.approve.useMutation({
    onSuccess: async () => {
      setFlash("Withdrawal approved — the balance was debited and paid out.");
      setAction(null);
      setNote("");
      await utils.admin.withdrawals.invalidate();
      await utils.admin.users.stats.invalidate();
    },
  });
  const reject = trpc.admin.withdrawals.reject.useMutation({
    onSuccess: async () => {
      setFlash("Withdrawal rejected — the user was notified.");
      setAction(null);
      setNote("");
      await utils.admin.withdrawals.invalidate();
      await utils.admin.users.stats.invalidate();
    },
  });

  if (withdrawals.isError)
    return <ErrorBanner message={withdrawals.error.message} onRetry={() => withdrawals.refetch()} />;
  if (withdrawals.isLoading) return <SpinnerOverlay label="Loading withdrawals…" />;

  const rows = (withdrawals.data ?? []).filter((w) => status === "all" || w.status === status);
  const pendingCount = (withdrawals.data ?? []).filter((w) => w.status === "pending").length;

  return (
    <div>
      <PageHeader
        title="Withdrawals"
        subtitle={`${pendingCount} awaiting review. Approving debits the user's wallet — rejected requests never touch balances.`}
      />

      <div className="mb-4">
        <StatusFilter values={["all", "pending", "approved", "rejected"] as const} active={status} onChange={setStatus} />
      </div>

      {flash ? <div className="mb-4"><SuccessBanner message={flash} /></div> : null}
      {(approve.isError || reject.isError) && (
        <div className="mb-4">
          <ErrorBanner message={errMsg(approve.isError ? approve.error : reject.error)} />
        </div>
      )}

      {rows.length ? (
        <TableWrap>
          <thead>
            <tr>
              <Th>ID</Th>
              <Th>User</Th>
              <Th>Amount</Th>
              <Th>Method</Th>
              <Th>Account details</Th>
              <Th>Status</Th>
              <Th>Created</Th>
              <Th />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((w) => (
              <tr key={w.id}>
                <Td>{w.id}</Td>
                <Td>
                  <a href={`/users/${w.userId}`} className="text-indigo-600 hover:underline">
                    #{w.userId}
                  </a>
                  {w.userName ? <span className="ml-1 text-slate-500">{w.userName}</span> : null}
                </Td>
                <Td className="font-medium">{fmtMoney(w.amount)}</Td>
                <Td>{w.methodName ?? "—"}</Td>
                <Td className="max-w-[200px] truncate">{w.accountDetails ?? "—"}</Td>
                <Td>
                  <Badge value={w.status} />
                  {w.status === "rejected" && w.rejectionReason ? (
                    <p className="mt-1 max-w-[220px] truncate text-xs font-medium text-red-600" title={w.rejectionReason}>
                      {w.rejectionReason}
                    </p>
                  ) : null}
                </Td>
                <Td>{fmtDate(w.createdAt)}</Td>
                <TdActions>
                  {w.status === "pending" ? (
                    <div className="flex justify-end gap-2">
                      <Button variant="success" onClick={() => { setAction({ kind: "approve", id: w.id }); setNote(""); }}>
                        Approve
                      </Button>
                      <Button variant="secondary" onClick={() => { setAction({ kind: "reject", id: w.id }); setNote(""); }}>
                        Reject
                      </Button>
                    </div>
                  ) : null}
                </TdActions>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      ) : (
        <EmptyState label="No withdrawals match this filter." />
      )}

      {action ? (
        <ConfirmDialog
          title={action.kind === "approve" ? "Approve withdrawal" : "Reject withdrawal"}
          message={`${action.kind === "approve" ? "Approve" : "Reject"} withdrawal #${action.id}? ${
            action.kind === "approve"
              ? "The amount will be debited from the user's wallet. The user must have sufficient balance."
              : "A rejection reason is required and shown to the user."
          }`}
          confirmLabel={action.kind === "approve" ? "Approve" : "Reject"}
          tone={action.kind === "approve" ? "success" : "danger"}
          loading={approve.isPending || reject.isPending}
          onConfirm={() => {
            const trimmed = note.trim();
            if (action.kind === "reject" && !trimmed) return;
            if (action.kind === "approve") approve.mutate({ id: action.id, note: trimmed || undefined });
            else reject.mutate({ id: action.id, note: trimmed });
          }}
          onCancel={() => setAction(null)}
        >
          <div className="mt-4">
            {action.kind === "reject" ? (
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">Rejection reason *</span>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={3}
                  maxLength={500}
                  placeholder="Explain why the withdrawal is being rejected (shown to the user)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100"
                />
              </label>
            ) : (
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">Admin note (optional)</span>
                <NoteInput value={note} onChange={setNote} placeholder="Verification note" />
              </label>
            )}
          </div>
        </ConfirmDialog>
      ) : null}
    </div>
  );
}