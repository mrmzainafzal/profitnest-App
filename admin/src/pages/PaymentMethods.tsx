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
  TableWrap,
  Td,
  TdActions,
  Th,
} from "../components/ui";
import { trpc } from "../lib/trpc";
import { fmtDate } from "../lib/format";

type MethodForm = {
  name: string;
  type: string;
  accountTitle: string;
  accountNumber: string;
  iban: string;
  accountDetails: string;
  instructions: string;
  isActive: boolean;
};

type MethodRow = {
  name: string;
  type: string;
  accountTitle: string | null;
  accountNumber: string | null;
  iban: string | null;
  accountDetails: string | null;
  instructions: string | null;
  isActive: boolean;
};

const emptyForm = (): MethodForm => ({
  name: "",
  type: "",
  accountTitle: "",
  accountNumber: "",
  iban: "",
  accountDetails: "",
  instructions: "",
  isActive: true,
});
const fromMethod = (m: MethodRow): MethodForm => ({
  name: m.name,
  type: m.type,
  accountTitle: m.accountTitle ?? "",
  accountNumber: m.accountNumber ?? "",
  iban: m.iban ?? "",
  accountDetails: m.accountDetails ?? "",
  instructions: m.instructions ?? "",
  isActive: m.isActive,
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

export function PaymentMethodsPage() {
  const utils = trpc.useUtils();
  const [editing, setEditing] = useState<{ id: number | null; form: MethodForm } | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const methods = trpc.admin.paymentMethods.list.useQuery({ activeOnly: false });
  const createMethod = trpc.admin.paymentMethods.create.useMutation({
    onSuccess: async () => {
      setFlash("Payment method created.");
      setEditing(null);
      await utils.admin.paymentMethods.invalidate();
      await utils.paymentMethods.invalidate();
    },
  });
  const updateMethod = trpc.admin.paymentMethods.update.useMutation({
    onSuccess: async () => {
      setFlash("Payment method updated.");
      setEditing(null);
      await utils.admin.paymentMethods.invalidate();
      await utils.paymentMethods.invalidate();
    },
  });
  const toggleMethod = trpc.admin.paymentMethods.toggle.useMutation({
    onSuccess: async () => {
      await utils.admin.paymentMethods.invalidate();
      await utils.paymentMethods.invalidate();
    },
  });

  if (methods.isError) return <ErrorBanner message={methods.error.message} onRetry={() => methods.refetch()} />;
  if (methods.isLoading) return <SpinnerOverlay label="Loading payment methods…" />;

  const rows = methods.data ?? [];
  const mutating = createMethod.isPending || updateMethod.isPending || toggleMethod.isPending;
  const err = createMethod.error ?? updateMethod.error ?? toggleMethod.error;

  const save = () => {
    if (!editing) return;
    const f = editing.form;
    if (editing.id == null) {
      createMethod.mutate({
        name: f.name,
        type: f.type,
        accountTitle: f.accountTitle || undefined,
        accountNumber: f.accountNumber || undefined,
        iban: f.iban || undefined,
        accountDetails: f.accountDetails || undefined,
        instructions: f.instructions || undefined,
        isActive: f.isActive,
      });
    } else {
      updateMethod.mutate({
        id: editing.id,
        name: f.name || undefined,
        type: f.type || undefined,
        accountTitle: f.accountTitle || undefined,
        accountNumber: f.accountNumber || undefined,
        iban: f.iban || undefined,
        accountDetails: f.accountDetails || undefined,
        instructions: f.instructions || undefined,
        isActive: f.isActive,
      });
    }
  };

  return (
    <div>
      <PageHeader
        title="Payment Methods"
        subtitle="Shown to users when placing deposits and withdrawals. Inactive methods are hidden."
        actions={
          <Button onClick={() => setEditing({ id: null, form: emptyForm() })}>
            <Plus className="h-4 w-4" />
            New method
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
              <Th>Type</Th>
              <Th>Account title</Th>
              <Th>Account number</Th>
              <Th>IBAN</Th>
              <Th>Status</Th>
              <Th>Created</Th>
              <Th />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((m) => (
              <tr key={m.id}>
                <Td>
                  <p className="font-medium text-slate-900">{m.name}</p>
                </Td>
                <Td>{m.type}</Td>
                <Td>{m.accountTitle || "—"}</Td>
                <Td className="font-mono text-xs">{m.accountNumber || "—"}</Td>
                <Td className="font-mono text-xs">{m.iban || "—"}</Td>
                <Td>
                  <Badge value={m.isActive ? "active" : "cancelled"} />
                </Td>
                <Td>{fmtDate(m.createdAt)}</Td>
                <TdActions>
                  <div className="flex justify-end gap-2">
                    <Button variant="secondary" onClick={() => setEditing({ id: m.id, form: fromMethod(m) })}>
                      <Pencil className="h-4 w-4" />
                      Edit
                    </Button>
                    <Button
                      variant={m.isActive ? "secondary" : "success"}
                      onClick={() => toggleMethod.mutate({ id: m.id, isActive: !m.isActive })}
                      disabled={mutating}
                    >
                      {m.isActive ? "Deactivate" : "Activate"}
                    </Button>
                  </div>
                </TdActions>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      ) : (
        <EmptyState label="No payment methods yet." />
      )}

      {editing ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          onClick={() => setEditing(null)}
        >
          <Card className="w-full max-w-lg">
            <div onClick={(e) => e.stopPropagation()}>
              <h2 className="text-lg font-semibold text-slate-900">
                {editing.id == null ? "New payment method" : `Edit: ${editing.form.name || editing.id}`}
              </h2>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <Field label="Name *">
                  <input
                    className={inputCls}
                    value={editing.form.name}
                    onChange={(e) => setEditing({ ...editing, form: { ...editing.form, name: e.target.value } })}
                  />
                </Field>
                <Field label="Type * (bank / wallet / crypto / …)">
                  <input
                    className={inputCls}
                    value={editing.form.type}
                    onChange={(e) => setEditing({ ...editing, form: { ...editing.form, type: e.target.value } })}
                  />
                </Field>
                <div className="col-span-2">
                  <Field label="Account title">
                    <input
                      className={inputCls}
                      value={editing.form.accountTitle}
                      onChange={(e) =>
                        setEditing({ ...editing, form: { ...editing.form, accountTitle: e.target.value } })
                      }
                    />
                  </Field>
                </div>
                <div className="col-span-2">
                  <Field label="Account number (shown to users for the transfer)">
                    <input
                      className={inputCls}
                      value={editing.form.accountNumber}
                      onChange={(e) =>
                        setEditing({ ...editing, form: { ...editing.form, accountNumber: e.target.value } })
                      }
                    />
                  </Field>
                </div>
                <div className="col-span-2">
                  <Field label="IBAN (shown to users for the transfer)">
                    <input
                      className={inputCls}
                      value={editing.form.iban}
                      onChange={(e) =>
                        setEditing({ ...editing, form: { ...editing.form, iban: e.target.value } })
                      }
                    />
                  </Field>
                </div>
                <div className="col-span-2">
                  <Field label="Instructions (shown to users on the deposit screen)">
                    <textarea
                      className={inputCls}
                      rows={3}
                      value={editing.form.instructions}
                      onChange={(e) =>
                        setEditing({ ...editing, form: { ...editing.form, instructions: e.target.value } })
                      }
                    />
                  </Field>
                </div>
                <div className="col-span-2">
                  <Field label="Legacy account details (optional, free text)">
                    <textarea
                      className={inputCls}
                      rows={2}
                      value={editing.form.accountDetails}
                      onChange={(e) =>
                        setEditing({ ...editing, form: { ...editing.form, accountDetails: e.target.value } })
                      }
                    />
                  </Field>
                </div>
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
                  {editing.id == null ? "Create method" : "Save changes"}
                </Button>
              </div>
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}