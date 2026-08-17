import { Pencil, Plus } from "lucide-react";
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
  Td,
  TdActions,
  Th,
  TableWrap,
} from "../components/ui";
import { trpc } from "../lib/trpc";
import { fmtDate, fmtMoney } from "../lib/format";

type PlanForm = {
  name: string;
  description: string;
  minAmount: string;
  maxAmount: string;
  dailyRate: string;
  durationDays: string;
  isActive: boolean;
};

type PlanRow = {
  name: string;
  description: string | null;
  minAmount: string;
  maxAmount: string;
  dailyRate: string;
  durationDays: number;
  isActive: boolean;
};

const emptyForm = (): PlanForm => ({
  name: "",
  description: "",
  minAmount: "",
  maxAmount: "",
  dailyRate: "",
  durationDays: "30",
  isActive: true,
});

const fromPlan = (p: PlanRow): PlanForm => ({
  name: p.name,
  description: p.description ?? "",
  minAmount: p.minAmount,
  maxAmount: p.maxAmount,
  dailyRate: p.dailyRate,
  durationDays: String(p.durationDays),
  isActive: p.isActive,
});

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      {children}
    </label>
  );
}

const inputCls =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

export function PlansPage() {
  const utils = trpc.useUtils();
  const [editing, setEditing] = useState<{ id: number | null; form: PlanForm } | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const plans = trpc.admin.plans.list.useQuery();
  const createPlan = trpc.admin.plans.create.useMutation({
    onSuccess: async () => {
      setFlash("Plan created.");
      setEditing(null);
      await utils.admin.plans.invalidate();
      await utils.plans.invalidate();
    },
  });
  const updatePlan = trpc.admin.plans.update.useMutation({
    onSuccess: async () => {
      setFlash("Plan updated.");
      setEditing(null);
      await utils.admin.plans.invalidate();
      await utils.plans.invalidate();
    },
  });
  const togglePlan = trpc.admin.plans.toggle.useMutation({
    onSuccess: async () => {
      await utils.admin.plans.invalidate();
      await utils.plans.invalidate();
    },
  });

  if (plans.isError) return <ErrorBanner message={plans.error.message} onRetry={() => plans.refetch()} />;
  if (plans.isLoading) return <SpinnerOverlay label="Loading plans…" />;

  const rows = plans.data ?? [];
  const mutating = createPlan.isPending || updatePlan.isPending || togglePlan.isPending;

  const save = () => {
    if (!editing) return;
    const f = editing.form;
    if (editing.id == null) {
      createPlan.mutate({
        name: f.name,
        description: f.description || undefined,
        minAmount: Number(f.minAmount),
        maxAmount: Number(f.maxAmount),
        dailyRate: Number(f.dailyRate),
        durationDays: Number(f.durationDays),
        isActive: f.isActive,
      });
    } else {
      updatePlan.mutate({
        id: editing.id,
        name: f.name || undefined,
        description: f.description || undefined,
        minAmount: f.minAmount ? Number(f.minAmount) : undefined,
        maxAmount: f.maxAmount ? Number(f.maxAmount) : undefined,
        dailyRate: f.dailyRate ? Number(f.dailyRate) : undefined,
        durationDays: f.durationDays ? Number(f.durationDays) : undefined,
        isActive: f.isActive,
      });
    }
  };

  const err = createPlan.error ?? updatePlan.error ?? togglePlan.error;

  return (
    <div>
      <PageHeader
        title="Investment Plans"
        subtitle="Inactive plans are hidden from the mobile app but keep their existing investments."
        actions={
          <Button onClick={() => setEditing({ id: null, form: emptyForm() })}>
            <Plus className="h-4 w-4" />
            New plan
          </Button>
        }
      />

      {flash ? <div className="mb-4"><SuccessBanner message={flash} /></div> : null}
      {err ? (
        <div className="mb-4">
          <ErrorBanner message={err.message} />
        </div>
      ) : null}

      {rows.length ? (
        <TableWrap>
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Limits</Th>
              <Th>Daily rate</Th>
              <Th>Duration</Th>
              <Th>Status</Th>
              <Th>Created</Th>
              <Th />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((p) => (
              <tr key={p.id}>
                <Td>
                  <p className="font-medium text-slate-900">{p.name}</p>
                  <p className="max-w-[280px] truncate text-xs text-slate-500">{p.description ?? ""}</p>
                </Td>
                <Td>
                  {fmtMoney(p.minAmount)} – {Number(p.maxAmount) > 0 ? fmtMoney(p.maxAmount) : "unlimited"}
                </Td>
                <Td>{p.dailyRate}%</Td>
                <Td>{p.durationDays} days</Td>
                <Td>
                  <Badge value={p.isActive ? "active" : "cancelled"} />
                </Td>
                <Td>{fmtDate(p.createdAt)}</Td>
                <TdActions>
                  <div className="flex justify-end gap-2">
                    <Button variant="secondary" onClick={() => setEditing({ id: p.id, form: fromPlan(p) })}>
                      <Pencil className="h-4 w-4" />
                      Edit
                    </Button>
                    <Button
                      variant={p.isActive ? "secondary" : "success"}
                      onClick={() => togglePlan.mutate({ id: p.id, isActive: !p.isActive })}
                      disabled={mutating}
                    >
                      {p.isActive ? "Deactivate" : "Activate"}
                    </Button>
                  </div>
                </TdActions>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      ) : (
        <EmptyState label="No plans yet. Create the first one." />
      )}

      {editing ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          onClick={() => setEditing(null)}
        >
          <Card
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto"
          >
            <div onClick={(e) => e.stopPropagation()}>
              <h2 className="text-lg font-semibold text-slate-900">
                {editing.id == null ? "New plan" : `Edit plan: ${editing.form.name || editing.id}`}
              </h2>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <Field label="Name *">
                    <input
                      className={inputCls}
                      value={editing.form.name}
                      onChange={(e) => setEditing({ ...editing, form: { ...editing.form, name: e.target.value } })}
                    />
                  </Field>
                </div>
                <div className="col-span-2">
                  <Field label="Description">
                    <textarea
                      className={inputCls}
                      rows={2}
                      value={editing.form.description}
                      onChange={(e) =>
                        setEditing({ ...editing, form: { ...editing.form, description: e.target.value } })
                      }
                    />
                  </Field>
                </div>
                <Field label="Min amount (USD)">
                  <input
                    className={inputCls}
                    type="number"
                    min={0}
                    step="0.01"
                    value={editing.form.minAmount}
                    onChange={(e) =>
                      setEditing({ ...editing, form: { ...editing.form, minAmount: e.target.value } })
                    }
                  />
                </Field>
                <Field label="Max amount (USD, 0 = unlimited)">
                  <input
                    className={inputCls}
                    type="number"
                    min={0}
                    step="0.01"
                    value={editing.form.maxAmount}
                    onChange={(e) =>
                      setEditing({ ...editing, form: { ...editing.form, maxAmount: e.target.value } })
                    }
                  />
                </Field>
                <Field label="Daily rate (%)">
                  <input
                    className={inputCls}
                    type="number"
                    min={0}
                    step="0.0001"
                    value={editing.form.dailyRate}
                    onChange={(e) =>
                      setEditing({ ...editing, form: { ...editing.form, dailyRate: e.target.value } })
                    }
                  />
                </Field>
                <Field label="Duration (days)">
                  <input
                    className={inputCls}
                    type="number"
                    min={1}
                    max={3650}
                    step={1}
                    value={editing.form.durationDays}
                    onChange={(e) =>
                      setEditing({ ...editing, form: { ...editing.form, durationDays: e.target.value } })
                    }
                  />
                </Field>
                <label className="col-span-2 flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={editing.form.isActive}
                    onChange={(e) =>
                      setEditing({ ...editing, form: { ...editing.form, isActive: e.target.checked } })
                    }
                  />
                  Active (visible to users)
                </label>
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setEditing(null)} disabled={mutating}>
                  Cancel
                </Button>
                <Button onClick={save} loading={mutating}>
                  {editing.id == null ? "Create plan" : "Save changes"}
                </Button>
              </div>
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}