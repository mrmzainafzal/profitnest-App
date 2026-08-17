import { useState } from "react";
import { Badge, ErrorBanner, PageHeader, SpinnerOverlay, TableWrap, Td, Th } from "../components/ui";
import { trpc } from "../lib/trpc";
import { fmtDate, fmtMoney } from "../lib/format";

const PAGE_SIZE = 25;

export function UsersPage() {
  const [offset, setOffset] = useState(0);
  const users = trpc.admin.users.list.useQuery({ limit: PAGE_SIZE, offset });

  if (users.isError) return <ErrorBanner message={users.error.message} onRetry={() => users.refetch()} />;
  if (users.isLoading) return <SpinnerOverlay label="Loading users…" />;

  const rows = users.data ?? [];
  return (
    <div>
      <PageHeader
        title="Users"
        subtitle="Every registered account. Click a row for the full financial profile."
      />

      <TableWrap>
        <thead>
          <tr>
            <Th>ID</Th>
            <Th>OpenID</Th>
            <Th>Name</Th>
            <Th>Email</Th>
            <Th>Role</Th>
            <Th>Wallet</Th>
            <Th>Last signed in</Th>
            <Th>Joined</Th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((u) => (
            <tr
              key={u.id}
              className="cursor-pointer hover:bg-slate-50"
              onClick={() => (window.location.href = `/users/${u.id}`)}
            >
              <Td>{u.id}</Td>
              <Td className="font-mono text-xs">{u.openId}</Td>
              <Td className="font-medium text-slate-900">{u.name ?? "—"}</Td>
              <Td>{u.email ?? "—"}</Td>
              <Td>
                <Badge value={u.role} />
              </Td>
              <Td className="font-medium">{u.walletBalance != null ? fmtMoney(u.walletBalance) : "—"}</Td>
              <Td>{fmtDate(u.lastSignedIn)}</Td>
              <Td>{fmtDate(u.createdAt)}</Td>
            </tr>
          ))}
        </tbody>
      </TableWrap>

      <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
        <span>
          Page {Math.floor(offset / PAGE_SIZE) + 1} — showing {rows.length} of page size {PAGE_SIZE}
        </span>
        <div className="flex gap-2">
          <button
            className="rounded-lg bg-white px-3 py-1.5 ring-1 ring-slate-300 hover:bg-slate-50 disabled:opacity-40"
            disabled={offset === 0}
            onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
          >
            Previous
          </button>
          <button
            className="rounded-lg bg-white px-3 py-1.5 ring-1 ring-slate-300 hover:bg-slate-50 disabled:opacity-40"
            disabled={rows.length < PAGE_SIZE}
            onClick={() => setOffset(offset + PAGE_SIZE)}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}