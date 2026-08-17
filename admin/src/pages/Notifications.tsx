import { Send } from "lucide-react";
import { useState } from "react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  PageHeader,
  SpinnerOverlay,
  SuccessBanner,
  TableWrap,
  Td,
  Th,
} from "../components/ui";
import { trpc } from "../lib/trpc";
import { fmtDate } from "../lib/format";

const inputCls =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      {children}
    </label>
  );
}

export function NotificationsPage() {
  const utils = trpc.useUtils();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ userId: "", title: "", body: "" });
  const [flash, setFlash] = useState<string | null>(null);

  const notifications = trpc.admin.notifications.listAll.useQuery({ limit: 100, offset: 0 });
  const send = trpc.admin.notifications.send.useMutation({
    onSuccess: async (res) => {
      setFlash(`Notification delivered to ${res.count} user${res.count === 1 ? "" : "s"}.`);
      setOpen(false);
      setForm({ userId: "", title: "", body: "" });
      await utils.admin.notifications.invalidate();
    },
  });

  if (notifications.isError)
    return <ErrorBanner message={notifications.error.message} onRetry={() => notifications.refetch()} />;
  if (notifications.isLoading) return <SpinnerOverlay label="Loading notifications…" />;

  const rows = notifications.data ?? [];
  const unread = rows.filter((n) => !n.isRead).length;

  return (
    <div>
      <PageHeader
        title="Notifications"
        subtitle={`${unread} unread across the latest ${rows.length} in-app notifications. Broadcasts reach every registered user.`}
        actions={
          <Button onClick={() => setOpen(true)}>
            <Send className="h-4 w-4" />
            Send notification
          </Button>
        }
      />

      {flash ? <div className="mb-4"><SuccessBanner message={flash} /></div> : null}
      {send.isError && (
        <div className="mb-4">
          <ErrorBanner message={send.error.message} />
        </div>
      )}

      {rows.length ? (
        <TableWrap>
          <thead>
            <tr>
              <Th>ID</Th>
              <Th>User</Th>
              <Th>Title</Th>
              <Th>Body</Th>
              <Th>Read</Th>
              <Th>Created</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((n) => (
              <tr key={n.id}>
                <Td>{n.id}</Td>
                <Td>
                  <a href={`/users/${n.userId}`} className="text-indigo-600 hover:underline">
                    #{n.userId}
                  </a>
                </Td>
                <Td className="max-w-[240px] truncate font-medium">{n.title}</Td>
                <Td className="max-w-[280px] truncate">{n.body ?? "—"}</Td>
                <Td>
                  <Badge value={n.isRead ? "paid" : "pending"} />
                </Td>
                <Td>{fmtDate(n.createdAt)}</Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      ) : (
        <EmptyState label="No notifications yet." />
      )}

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          onClick={() => setOpen(false)}
        >
          <Card className="w-full max-w-lg">
            <div onClick={(e) => e.stopPropagation()}>
              <h2 className="text-lg font-semibold text-slate-900">Send notification</h2>
              <p className="mt-1 text-sm text-slate-500">
                Leave the user ID empty to broadcast to every registered user.
              </p>
              <div className="mt-4 space-y-3">
                <Field label="User ID (optional)">
                  <input
                    className={inputCls}
                    type="number"
                    min={1}
                    placeholder="1"
                    value={form.userId}
                    onChange={(e) => setForm({ ...form, userId: e.target.value })}
                  />
                </Field>
                <Field label="Title *">
                  <input
                    className={inputCls}
                    maxLength={200}
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                  />
                </Field>
                <Field label="Body">
                  <textarea
                    className={inputCls}
                    rows={3}
                    maxLength={2000}
                    value={form.body}
                    onChange={(e) => setForm({ ...form, body: e.target.value })}
                  />
                </Field>
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setOpen(false)} disabled={send.isPending}>
                  Cancel
                </Button>
                <Button
                  loading={send.isPending}
                  disabled={!form.title.trim()}
                  onClick={() =>
                    send.mutate({
                      userId: form.userId.trim() ? Number(form.userId) : undefined,
                      title: form.title.trim(),
                      body: form.body.trim() || undefined,
                    })
                  }
                >
                  Send
                </Button>
              </div>
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}