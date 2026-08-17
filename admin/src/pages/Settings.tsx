import { Plus } from "lucide-react";
import { useState } from "react";
import {
  Button,
  Card,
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
import { fmtDate } from "../lib/format";

const inputCls =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

export function SettingsPage() {
  const utils = trpc.useUtils();
  const [editing, setEditing] = useState<{ key: string; value: string } | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const settings = trpc.admin.settings.get.useQuery();
  const save = trpc.admin.settings.set.useMutation({
    onSuccess: async () => {
      setFlash("Setting saved.");
      setEditing(null);
      await utils.admin.settings.invalidate();
    },
  });

  if (settings.isError)
    return <ErrorBanner message={settings.error.message} onRetry={() => settings.refetch()} />;
  if (settings.isLoading) return <SpinnerOverlay label="Loading settings…" />;

  const rows = settings.data ?? [];

  return (
    <div>
      <PageHeader
        title="Settings"
        subtitle="Key/value configuration shared with the backend (systemSettings table)."
        actions={
          <Button onClick={() => setEditing({ key: "", value: "" })}>
            <Plus className="h-4 w-4" />
            Add setting
          </Button>
        }
      />

      {flash ? <div className="mb-4"><SuccessBanner message={flash} /></div> : null}
      {save.isError && (
        <div className="mb-4">
          <ErrorBanner message={save.error.message} />
        </div>
      )}

      {rows.length ? (
        <TableWrap>
          <thead>
            <tr>
              <Th>Key</Th>
              <Th>Value</Th>
              <Th>Updated</Th>
              <Th />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((s) => (
              <tr key={s.id}>
                <Td className="font-mono text-xs font-medium">{s.key}</Td>
                <Td className="max-w-[420px] break-all whitespace-normal">{s.value}</Td>
                <Td>{fmtDate(s.updatedAt)}</Td>
                <TdActions>
                  <Button variant="secondary" onClick={() => setEditing({ key: s.key, value: s.value })}>
                    Edit
                  </Button>
                </TdActions>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      ) : (
        <EmptyState label="No settings yet. Add the first key/value pair." />
      )}

      {editing ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          onClick={() => setEditing(null)}
        >
          <Card className="w-full max-w-lg">
            <div onClick={(e) => e.stopPropagation()}>
              <h2 className="text-lg font-semibold text-slate-900">
                {editing.key ? `Edit setting` : "Add setting"}
              </h2>
              <div className="mt-4 space-y-3">
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-slate-600">Key *</span>
                  <input
                    className={inputCls}
                    maxLength={100}
                    value={editing.key}
                    disabled={Boolean(editing.key)}
                    onChange={(e) => setEditing({ ...editing, key: e.target.value })}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-slate-600">Value *</span>
                  <textarea
                    className={inputCls}
                    rows={4}
                    maxLength={5000}
                    value={editing.value}
                    onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                  />
                </label>
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setEditing(null)} disabled={save.isPending}>
                  Cancel
                </Button>
                <Button
                  loading={save.isPending}
                  disabled={!editing.key.trim() || editing.value.trim().length === 0}
                  onClick={() => save.mutate({ key: editing.key.trim(), value: editing.value })}
                >
                  Save
                </Button>
              </div>
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}