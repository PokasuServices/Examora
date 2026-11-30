"use client";

import * as React from "react";
import { Layers, Plus, Trash2 } from "lucide-react";
import { ApiError, useAuth } from "@examora/auth-client";
import type { FeeItem, FeePlanInstalment, FeePlanView } from "@examora/types";
import { Button, FieldError, Input, Label } from "@examora/ui";
import { ItemsEditor, money, sum, useAsync } from "@/components/fees-ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { SelectField } from "@/components/ui/select-field";
import { Skeleton } from "@/components/ui/skeleton";
import { useFeesApi } from "@/lib/fees-api";

const cell =
  "h-9 w-full rounded-md border border-neutral-200 bg-white px-2 text-sm text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 dark:border-neutral-800 dark:bg-neutral-900 dark:text-white/90";

const whenLabel = (days: number) =>
  days === 0
    ? "on joining"
    : days % 30 === 0
      ? `${days / 30} month${days === 30 ? "" : "s"} after joining`
      : `${days} days after joining`;

function PlanEditor({
  plan,
  centres,
  gstEnabled,
  headOffice,
  onSaved,
  onCancel,
}: {
  plan: FeePlanView | null;
  centres: { id: string; name: string }[];
  gstEnabled: boolean;
  headOffice: boolean;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const api = useFeesApi();
  const [name, setName] = React.useState(plan?.name ?? "");
  const [description, setDescription] = React.useState(plan?.description ?? "");
  const [instituteId, setInstituteId] = React.useState(plan?.instituteId ?? "");
  const [items, setItems] = React.useState<FeeItem[]>(
    plan?.items.map((i) => ({ ...i })) ?? [
      { label: "Tuition", amount: 0 },
      { label: "Study material", amount: 0 },
    ],
  );
  const [parts, setParts] = React.useState<FeePlanInstalment[]>(
    plan?.instalments.map((i) => ({ ...i })) ?? [
      { label: "On admission", amount: 0, dueAfterDays: 0 },
    ],
  );
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const total = sum(items);
  const partsTotal = sum(parts);
  const set = (i: number, patch: Partial<FeePlanInstalment>) =>
    setParts((p) => p.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  async function save() {
    setSaving(true);
    setError(null);
    const body = {
      name,
      description: description || null,
      instituteId: instituteId || null,
      items,
      instalments: parts,
      isActive: plan?.isActive ?? true,
    };
    try {
      if (plan) await api.updatePlan(plan.id, body);
      else await api.createPlan(body);
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save the plan");
      setSaving(false);
    }
  }

  return (
    <Card className="flex flex-col gap-5 border-primary-300 dark:border-primary-500/40">
      <h2 className="text-base font-semibold text-neutral-800 dark:text-white/90">
        {plan ? `Change ${plan.name}` : "New fee plan"}
      </h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="plan-name">Name</Label>
          <Input
            id="plan-name"
            value={name}
            placeholder="e.g. NID 2027 – Classroom"
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        {headOffice ? (
          <SelectField
            id="plan-centre"
            label="Offered at"
            value={instituteId}
            onChange={setInstituteId}
            options={[
              { value: "", label: "Every centre" },
              ...centres.map((c) => ({ value: c.id, label: c.name })),
            ]}
          />
        ) : null}
        <div className="sm:col-span-2">
          <Label htmlFor="plan-desc">Description (optional)</Label>
          <Input
            id="plan-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
      </div>
      <div>
        <p className="mb-2 text-xs font-medium text-neutral-500 dark:text-neutral-400">Fee heads</p>
        <ItemsEditor items={items} onChange={setItems} showGst={gstEnabled} />
      </div>
      <div>
        <p className="mb-2 text-xs font-medium text-neutral-500 dark:text-neutral-400">
          Instalments · dates are worked out from each student&rsquo;s start date
        </p>
        <div className="flex flex-col gap-2">
          {parts.map((x, i) => (
            <div key={i} className="grid grid-cols-[1fr_7rem_8rem_2.25rem] items-center gap-2">
              <input
                aria-label={`Instalment ${i + 1} name`}
                className={cell}
                value={x.label}
                onChange={(e) => set(i, { label: e.target.value })}
              />
              <div className="flex items-center gap-1">
                <input
                  aria-label={`Instalment ${i + 1}: days after joining`}
                  className={`${cell} text-right tabular-nums`}
                  inputMode="numeric"
                  value={x.dueAfterDays}
                  onChange={(e) =>
                    set(i, { dueAfterDays: Math.max(0, Math.round(Number(e.target.value) || 0)) })
                  }
                />
                <span className="text-xs text-neutral-500">days</span>
              </div>
              <input
                aria-label={`Instalment ${i + 1} amount`}
                className={`${cell} text-right tabular-nums`}
                inputMode="numeric"
                value={x.amount || ""}
                onChange={(e) =>
                  set(i, { amount: Math.round(Number(e.target.value.replace(/[^0-9]/g, "")) || 0) })
                }
              />
              <Button
                type="button"
                variant="ghost"
                size="xs"
                aria-label={`Remove instalment ${i + 1}`}
                disabled={parts.length === 1}
                onClick={() => setParts((p) => p.filter((_, j) => j !== i))}
              >
                <Trash2 size={15} aria-hidden="true" />
              </Button>
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() =>
                setParts((p) => [
                  ...p,
                  {
                    label: `Instalment ${p.length + 1}`,
                    amount: Math.max(0, total - partsTotal),
                    dueAfterDays: (p[p.length - 1]?.dueAfterDays ?? 0) + 30,
                  },
                ])
              }
            >
              <Plus size={15} aria-hidden="true" /> Instalment
            </Button>
            <p
              className={
                partsTotal === total
                  ? "text-sm tabular-nums text-success-700 dark:text-success-400"
                  : "text-sm font-medium tabular-nums text-danger-700 dark:text-danger-400"
              }
            >
              {money(partsTotal)} of {money(total)}
              {partsTotal === total ? " ✓" : ""}
            </p>
          </div>
        </div>
      </div>
      {error ? <FieldError>{error}</FieldError> : null}
      <div className="flex justify-end gap-2">
        <Button variant="normal" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          size="sm"
          loading={saving}
          disabled={!name.trim() || total <= 0 || partsTotal !== total}
          onClick={() => void save()}
        >
          Save plan
        </Button>
      </div>
    </Card>
  );
}

function PlansContent() {
  const api = useFeesApi();
  const { user } = useAuth();
  const headOffice = !user?.institute;
  const { data, status, reload } = useAsync(() => api.plans(true), []);
  const options = useAsync(() => api.options(), []);
  const [editing, setEditing] = React.useState<FeePlanView | "new" | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function toggle(p: FeePlanView) {
    setError(null);
    try {
      await api.updatePlan(p.id, {
        name: p.name,
        description: p.description,
        instituteId: p.instituteId,
        items: p.items,
        instalments: p.instalments,
        isActive: !p.isActive,
      });
      reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't change the plan");
    }
  }

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Fee plans"
        subtitle={
          headOffice
            ? "Fee structures your centres apply to students: fee heads and an instalment schedule. Each student's copy can still be adjusted."
            : "Fee structures for your centre, and the ones head office offers at every centre."
        }
        actions={
          editing ? undefined : (
            <Button size="sm" onClick={() => setEditing("new")}>
              <Plus size={16} aria-hidden="true" /> New plan
            </Button>
          )
        }
      />
      {error ? <FieldError>{error}</FieldError> : null}
      {editing ? (
        <PlanEditor
          plan={editing === "new" ? null : editing}
          centres={options.data?.centres ?? []}
          gstEnabled={options.data?.gstEnabled ?? false}
          headOffice={headOffice}
          onCancel={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      ) : null}
      {status === "loading" ? (
        <Skeleton className="h-40 w-full" />
      ) : status === "error" || !data ? (
        <RetryInline message="Couldn't load fee plans" onRetry={reload} />
      ) : data.length === 0 ? (
        <Card>
          <EmptyState
            icon={Layers}
            heading="No fee plans yet"
            body="Create one for each programme you offer."
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.map((p) => {
            const locked = !headOffice && !p.instituteId;
            return (
              <Card key={p.id} className={p.isActive ? "" : "opacity-70"}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-semibold text-neutral-800 dark:text-white/90">{p.name}</h2>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      {p.instituteName ?? "Every centre"} · {p.accounts} student
                      {p.accounts === 1 ? "" : "s"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {p.isActive ? null : <Chip tone="neutral">Retired</Chip>}
                    <p className="text-lg font-semibold tabular-nums text-neutral-800 dark:text-white/90">
                      {money(p.total)}
                    </p>
                  </div>
                </div>
                {p.description ? (
                  <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
                    {p.description}
                  </p>
                ) : null}
                <p className="mt-3 text-xs text-neutral-500 dark:text-neutral-400">
                  {p.items.map((i) => `${i.label} ${money(i.amount)}`).join(" · ")}
                </p>
                <ol className="mt-3 flex flex-col gap-1 text-sm">
                  {p.instalments.map((i, n) => (
                    <li key={n} className="flex justify-between gap-2">
                      <span className="text-neutral-700 dark:text-neutral-300">
                        {i.label}{" "}
                        <span className="text-xs text-neutral-500">
                          · {whenLabel(i.dueAfterDays)}
                        </span>
                      </span>
                      <span className="tabular-nums">{money(i.amount)}</span>
                    </li>
                  ))}
                </ol>
                <div className="mt-4 flex justify-end gap-2 border-t border-neutral-100 pt-3 dark:border-neutral-800">
                  {locked ? (
                    <p className="text-xs text-neutral-500">Set by head office</p>
                  ) : (
                    <>
                      <Button size="xs" variant="ghost" onClick={() => void toggle(p)}>
                        {p.isActive ? "Retire" : "Offer again"}
                      </Button>
                      <Button size="xs" variant="normal" onClick={() => setEditing(p)}>
                        Change
                      </Button>
                    </>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </main>
  );
}

export default function FeePlansPage() {
  return (
    <RequirePermission permission="fees:configure">
      <PlansContent />
    </RequirePermission>
  );
}
