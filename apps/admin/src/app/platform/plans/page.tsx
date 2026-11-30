"use client";

import * as React from "react";
import Link from "next/link";
import { Layers, Plus } from "lucide-react";
import { ApiError } from "@examora/auth-client";
import { LICENCE_MODULES, type LicenceModuleKey, type PlanView } from "@examora/types";
import { Button, FieldError, ModalDefault } from "@examora/ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ModulePicker,
  NumberField,
  TextField,
  fromLimit,
  toCode,
  toLimit,
} from "@/components/platform/platform-ui";
import { formatInr, formatLimit, usePlatformApi } from "@/lib/platform-api";

type Form = {
  code: string;
  name: string;
  description: string;
  price: string;
  institutes: string;
  staff: string;
  students: string;
  messages: string;
  modules: LicenceModuleKey[];
  isActive: boolean;
};

const blank: Form = {
  code: "",
  name: "",
  description: "",
  price: "",
  institutes: "1",
  staff: "5",
  students: "150",
  messages: "",
  modules: [],
  isActive: true,
};

const toForm = (p: PlanView): Form => ({
  code: p.code,
  name: p.name,
  description: p.description ?? "",
  price: fromLimit(p.priceMonthly),
  institutes: fromLimit(p.limits.institutes),
  staff: fromLimit(p.limits.staffPerInstitute),
  students: fromLimit(p.limits.studentsPerInstitute),
  messages: fromLimit(p.limits.messagesPerMonth),
  modules: p.modules,
  isActive: p.isActive,
});

function Limit({ label, value }: { label: string; value: number | null }) {
  return (
    <div>
      <dt className="text-xs text-neutral-500 dark:text-neutral-400">{label}</dt>
      <dd className="text-sm font-medium tabular-nums text-neutral-800 dark:text-white/90">
        {formatLimit(value)}
      </dd>
    </div>
  );
}

function PlansContent() {
  const api = usePlatformApi();
  const [plans, setPlans] = React.useState<PlanView[]>([]);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const [editing, setEditing] = React.useState<PlanView | "new" | null>(null);
  const [form, setForm] = React.useState<Form>(blank);
  const [codeTouched, setCodeTouched] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(() => {
    setStatus("loading");
    api
      .plans()
      .then((rows) => {
        setPlans(rows);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => load(), [load]);

  function open(target: PlanView | "new") {
    setEditing(target);
    setForm(target === "new" ? blank : toForm(target));
    setCodeTouched(target !== "new");
    setError(null);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    const body = {
      code: form.code,
      name: form.name,
      description: form.description || null,
      priceMonthly: toLimit(form.price),
      maxInstitutes: toLimit(form.institutes),
      maxStaffPerInstitute: toLimit(form.staff),
      maxStudentsPerInstitute: toLimit(form.students),
      maxMessagesPerMonth: toLimit(form.messages),
      modules: form.modules,
      isActive: form.isActive,
    };
    try {
      if (editing === "new") await api.createPlan(body);
      else if (editing) await api.updatePlan(editing.id, body);
      setEditing(null);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save the plan");
    } finally {
      setSaving(false);
    }
  }

  const set =
    <K extends keyof Form>(key: K) =>
    (value: Form[K]) =>
      setForm((f) => ({
        ...f,
        [key]: value,
        ...(key === "name" && !codeTouched ? { code: toCode(value as string) } : {}),
      }));

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Plans"
        subtitle="What each licence includes. Changing a plan changes it for every client on it."
        actions={
          <>
            <Link href="/platform/clients">
              <Button variant="secondary">Clients</Button>
            </Link>
            <Button icon={<Plus size={16} aria-hidden="true" />} onClick={() => open("new")}>
              New plan
            </Button>
          </>
        }
      />

      {status === "loading" ? (
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      ) : status === "error" ? (
        <Card>
          <RetryInline message="Couldn't load plans" onRetry={load} />
        </Card>
      ) : plans.length === 0 ? (
        <Card>
          <EmptyState
            icon={Layers}
            heading="No plans yet"
            body="Create the first plan to license clients."
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((p) => (
            <Card key={p.id} className={p.isActive ? "flex flex-col" : "flex flex-col opacity-70"}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold text-neutral-800 dark:text-white/90">
                    {p.name}
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">{p.code}</p>
                </div>
                {p.isActive ? null : <Chip>Retired</Chip>}
              </div>
              <p className="mt-3 text-2xl font-semibold tabular-nums text-neutral-800 dark:text-white/90">
                {formatInr(p.priceMonthly)}
                <span className="text-sm font-normal text-neutral-500 dark:text-neutral-400">
                  {" "}
                  / month
                </span>
              </p>
              {p.description ? (
                <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                  {p.description}
                </p>
              ) : null}
              <dl className="mt-4 grid grid-cols-2 gap-3 border-y border-neutral-200 py-3 sm:grid-cols-4 dark:border-neutral-800">
                <Limit label="Franchisees" value={p.limits.institutes} />
                <Limit label="Staff each" value={p.limits.staffPerInstitute} />
                <Limit label="Students each" value={p.limits.studentsPerInstitute} />
                <Limit label="Texts a month" value={p.limits.messagesPerMonth} />
              </dl>
              <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Modules">
                {LICENCE_MODULES.filter((m) => p.modules.includes(m.key)).map((m) => (
                  <li key={m.key}>
                    <Chip tone="primary">{m.name}</Chip>
                  </li>
                ))}
                {p.modules.length === 0 ? (
                  <li className="text-sm text-neutral-500 dark:text-neutral-400">
                    Core features only
                  </li>
                ) : null}
              </ul>
              <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                <span className="text-sm text-neutral-500 dark:text-neutral-400">
                  {p.clientCount} client{p.clientCount === 1 ? "" : "s"}
                </span>
                <Button variant="secondary" size="xs" onClick={() => open(p)}>
                  Edit
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <ModalDefault
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "New plan" : `Edit ${form.name || "plan"}`}
        widthClassName="max-w-2xl"
      >
        <form onSubmit={save} className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="p-name" label="Name" value={form.name} onChange={set("name")} required />
            <TextField
              id="p-code"
              label="Code"
              value={form.code}
              onChange={(v) => {
                setCodeTouched(true);
                set("code")(v);
              }}
              required
            />
          </div>
          <TextField
            id="p-desc"
            label="Description"
            value={form.description}
            onChange={set("description")}
          />
          <div className="grid gap-4 sm:grid-cols-4">
            <NumberField
              id="p-price"
              label="Price / month (₹)"
              value={form.price}
              onChange={set("price")}
            />
            <NumberField
              id="p-inst"
              label="Franchisees"
              value={form.institutes}
              placeholder="Unlimited"
              onChange={set("institutes")}
            />
            <NumberField
              id="p-staff"
              label="Staff each"
              value={form.staff}
              placeholder="Unlimited"
              onChange={set("staff")}
            />
            <NumberField
              id="p-students"
              label="Students each"
              value={form.students}
              placeholder="Unlimited"
              onChange={set("students")}
            />
            <NumberField
              id="p-messages"
              label="Texts a month"
              value={form.messages}
              placeholder="Unlimited"
              onChange={set("messages")}
            />
          </div>
          <p className="-mt-2 text-xs text-neutral-500 dark:text-neutral-400">
            Leave a limit empty for no limit. Lowering one never removes anyone; it only stops new
            additions over the limit.
          </p>
          <div>
            <p className="mb-2 text-sm font-medium text-neutral-700 dark:text-neutral-300">
              Modules
            </p>
            <ModulePicker idPrefix="plan-mod" value={form.modules} onChange={set("modules")} />
          </div>
          <label className="flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300">
            <input
              type="checkbox"
              className="h-4 w-4 accent-primary-600"
              checked={form.isActive}
              onChange={(e) => set("isActive")(e.target.checked)}
            />
            Available for new clients
          </label>
          <div className="flex flex-wrap items-center justify-end gap-3">
            <FieldError>{error}</FieldError>
            <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing === "new" ? "Create plan" : "Save plan"}
            </Button>
          </div>
        </form>
      </ModalDefault>
    </main>
  );
}

export default function PlatformPlansPage() {
  return (
    <RequirePermission permission="platform:manage">
      <PlansContent />
    </RequirePermission>
  );
}
