import { Search } from "lucide-react";
import { useState } from "react";
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  errMsg,
  ErrorBanner,
  PageHeader,
  SpinnerOverlay,
  StatusFilter,
  SuccessBanner,
  TableWrap,
  Td,
  TdActions,
  Th,
} from "../components/ui";
import { ProofImage } from "../components/proof-image";
import { trpc } from "../lib/trpc";
import { fmtDate, fmtMoney } from "../lib/format";

type Status = "all" | "pending" | "approved" | "rejected";

export function DepositsPage() {
  const utils = trpc.useUtils();
  const [status, setStatus] = useState<Status>("pending");
  const [methodId, setMethodId] = useState<number>(0);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [action, setAction] = useState<{ kind: "approve" | "reject"; id: number } | null>(null);
  const [note, setNote] = useState("");
  const [flash, setFlash] = useState<string | null>(null);

  const methodsQ = trpc.admin.paymentMethods.list.useQuery({ activeOnly: false });
  const depositsQ = trpc.admin.deposits.listAll.useQuery({
    limit: 100,
    offset: 0,
    status: status === "all" ? undefined : status,
    paymentMethodId: methodId > 0 ? methodId : undefined,
    search: appliedSearch || undefined,
  });

  const approve = trpc.admin.deposits.approve.useMutation({
    onSuccess: async () => {
      setFlash("Deposit approved — the wallet and ledger were updated exactly once.");
      setAction(null);
      setNote("");
      await utils.admin.deposits.invalidate();
      await utils.admin.users.stats.invalidate();
    },
  });
  const reject = trpc.admin.deposits.reject.useMutation({
    onSuccess: async () => {
      setFlash("Deposit rejected — the user was notified with the reason.");
      setAction(null);
      setNote("");
      await utils.admin.deposits.invalidate();
      await utils.admin.users.stats.invalidate();
    },
  });

  if (depositsQ.isError) return <ErrorBanner message={depositsQ.error.message} onRetry={() => depositsQ.refetch()} />;
  if (depositsQ.isLoading) return <SpinnerOverlay label="Loading deposits…" />;

  const rows = depositsQ.data ?? [];
  const pendingCount = rows.filter((d) => d.status === "pending").length;
  const selected = action ? rows.find((d) => d.id === action.id) : null;

  return (
    <div>
      <PageHeader
        title="Deposits"
        subtitle={`${pendingCount} in this view awaiting review. Approving credits the wallet — rejected deposits never touch balances.`}
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <StatusFilter values={["pending", "approved", "rejected", "all"] as const} active={status} onChange={setStatus} />
        <select
          value={methodId}
          onChange={(e) => setMethodId(Number(e.target.value))}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 outline-none focus:border-indigo-500"
        >
          <option value={0}>All payment methods</option>
          {(methodsQ.data ?? []).map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") setAppliedSearch(search.trim());
            }}
            placeholder="Transaction ID, user name, user ID"
            className="w-64 rounded-lg border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-indigo-500"
          />
          <Button variant="secondary" onClick={() => setAppliedSearch(search.trim())}>
            <Search className="h-4 w-4" />
            Search
          </Button>
          {appliedSearch ? (
            <Button
              variant="secondary"
              onClick={() => {
                setSearch("");
                setAppliedSearch("");
              }}
            >
              Clear
            </Button>
          ) : null}
        </div>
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
              <Th>Transaction ID</Th>
              <Th>Sender</Th>
              <Th>Proof</Th>
              <Th>Status</Th>
              <Th>Created</Th>
              <Th />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((d) => (
              <tr key={d.id}>
                <Td>{d.id}</Td>
                <Td>
                  <a href={`/users/${d.userId}`} className="text-indigo-600 hover:underline">
                    #{d.userId}
                  </a>
                  {d.userName ? <span className="ml-1 text-slate-500">{d.userName}</span> : null}
                </Td>
                <Td className="font-medium">{fmtMoney(d.amount)}</Td>
                <Td>{d.methodName ?? "—"}</Td>
                <Td className="max-w-[160px] truncate font-mono text-xs">{d.transactionId ?? "—"}</Td>
                <Td className="max-w-[160px]">
                  {d.senderName ? (
                    <p className="truncate text-xs font-medium text-slate-800">{d.senderName}</p>
                  ) : null}
                  {d.senderAccountNumber ? (
                    <p className="truncate font-mono text-[11px] text-slate-500">{d.senderAccountNumber}</p>
                  ) : null}
                  {!d.senderName && !d.senderAccountNumber ? <span className="text-slate-400">—</span> : null}
                </Td>
                <Td>
                  {d.proofKey ? <ProofImage proofKey={d.proofKey} /> : <span className="text-slate-400">—</span>}
                </Td>
                <Td>
                  <Badge value={d.status} />
                </Td>
                <Td>{fmtDate(d.createdAt)}</Td>
                <TdActions>
                  {d.status === "pending" ? (
                    <div className="flex justify-end gap-2">
                      <Button variant="success" onClick={() => { setAction({ kind: "approve", id: d.id }); setNote(""); }}>
                        Approve
                      </Button>
                      <Button variant="secondary" onClick={() => { setAction({ kind: "reject", id: d.id }); setNote(""); }}>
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
        <EmptyState label="No deposits match this filter." />
      )}

      {action && selected ? (
        <ConfirmDialog
          title={action.kind === "approve" ? "Approve deposit?" : "Reject deposit?"}
          message={
            action.kind === "approve"
              ? "This will credit the user's wallet and write a ledger entry. This can only happen once."
              : "The user will be notified. The rejection reason is required and shown to the user."
          }
          confirmLabel={action.kind === "approve" ? "Approve" : "Reject"}
          tone={action.kind === "approve" ? "success" : "danger"}
          loading={approve.isPending || reject.isPending}
          onConfirm={() => {
            if (action.kind === "approve") approve.mutate({ id: action.id, note: note.trim() || undefined });
            else reject.mutate({ id: action.id, note: note.trim() });
          }}
          onCancel={() => setAction(null)}
        >
          <div className="mt-4 space-y-2 rounded-xl bg-slate-50 p-4 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">User</span>
              <span className="font-semibold text-slate-900">
                #{selected.userId}{selected.userName ? ` · ${selected.userName}` : ""}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Amount</span>
              <span className="font-semibold text-slate-900">{fmtMoney(selected.amount)}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Payment method</span>
              <span className="font-semibold text-slate-900">{selected.methodName ?? "—"}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Transaction ID</span>
              <span className="font-mono font-semibold text-slate-900">{selected.transactionId ?? "—"}</span>
            </div>
            {selected.proofKey ? (
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Proof</span>
                <ProofImage proofKey={selected.proofKey} label="Open proof" />
              </div>
            ) : null}
          </div>
          <div className="mt-4">
            {action.kind === "reject" ? (
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">Rejection reason *</span>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={3}
                  placeholder="Explain why the deposit is being rejected (shown to the user)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100"
                />
              </label>
            ) : (
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">Admin note (optional)</span>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Verification note"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </label>
            )}
          </div>
        </ConfirmDialog>
      ) : null}
    </div>
  );
}