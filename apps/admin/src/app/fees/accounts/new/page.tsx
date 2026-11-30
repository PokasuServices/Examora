"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { ApiError } from "@examora/auth-client";
import type { FeeCustomValues, FeeItem, FeePlanView, FeeScheduleRow } from "@examora/types";
import { Button, FieldError, Input, Label } from "@examora/ui";
import {
  CustomFieldInputs,
  fitLast,
  ItemsEditor,
  money,
  ScheduleEditor,
  scheduleFromPlan,
  sum,
  todayIso,
  useAsync,
} from "@/components/fees-ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { SelectField } from "@/components/ui/select-field";
import { Skeleton } from "@/components/ui/skeleton";
import { useFeesApi, type FeeStudentOption } from "@/lib/fees-api";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <h2 className="mb-4 text-base font-semibold text-neutral-800 dark:text-white/90">{title}</h2>
      {children}
    </Card>
  );
}

function StudentPicker({
  value,
  onPick,
}: {
  value: FeeStudentOption | null;
  onPick: (s: FeeStudentOption | null) => void;
}) {
  const api = useFeesApi();
  const [q, setQ] = React.useState("");
  const [rows, setRows] = React.useState<FeeStudentOption[]>([]);
  React.useEffect(() => {
    if (value) return;
    const t = setTimeout(() => {
      api
        .students(q.trim())
        .then(setRows)
        .catch(() => setRows([]));
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, value]);

  if (value)
    return (
      <div className="flex items-center justify-between gap-3 rounded-md border border-primary-200 bg-primary-50 px-4 py-3 dark:border-primary-500/30 dark:bg-primary-500/10">
        <div>
          <p className="font-medium text-neutral-800 dark:text-white/90">{value.name}</p>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            {value.email}
            {value.instituteName ? ` · ${value.instituteName}` : ""}
            {value.batches.length ? ` · ${value.batches.map((b) => b.name).join(", ")}` : ""}
          </p>
          {value.accounts ? (
            <p className="mt-1 text-xs font-medium text-warning-700 dark:text-warning-400">
              Already has {value.accounts} open fee account{value.accounts === 1 ? "" : "s"}.
            </p>
          ) : null}
        </div>
        <Button type="button" variant="ghost" size="xs" onClick={() => onPick(null)}>
          <X size={15} aria-hidden="true" /> Change
        </Button>
      </div>
    );

  return (
    <div>
      <div className="relative">
        <Search
          size={16}
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
        />
        <Input
          aria-label="Find a student"
          placeholder="Find a student by name or email"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="pl-9"
        />
      </div>
      <ul className="mt-2 max-h-72 divide-y divide-neutral-100 overflow-y-auto rounded-md border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
        {rows.length === 0 ? (
          <li className="px-4 py-3 text-sm text-neutral-500">No students found.</li>
        ) : (
          rows.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => onPick(s)}
                className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-neutral-50 focus-visible:bg-neutral-50 focus-visible:outline-none dark:hover:bg-white/5"
              >
                <span>
                  <span className="block text-sm font-medium text-neutral-800 dark:text-white/90">
                    {s.name}
                  </span>
                  <span className="block text-xs text-neutral-500 dark:text-neutral-400">
                    {s.batches.map((b) => b.name).join(", ") || s.email}
                  </span>
                </span>
                {s.accounts ? (
                  <span className="text-xs text-neutral-500">{s.accounts} fee open</span>
                ) : null}
              </button>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}

function NewAccountContent() {
  const api = useFeesApi();
  const router = useRouter();
  const options = useAsync(() => api.options(), []);
  const [student, setStudent] = React.useState<FeeStudentOption | null>(null);
  const [planId, setPlanId] = React.useState("");
  const [cohortId, setCohortId] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [startDate, setStartDate] = React.useState(todayIso());
  const [items, setItems] = React.useState<FeeItem[]>([{ label: "Tuition", amount: 0 }]);
  const [discount, setDiscount] = React.useState(0);
  const [discountReason, setDiscountReason] = React.useState("");
  const [schedule, setSchedule] = React.useState<FeeScheduleRow[]>([
    { label: "On admission", amount: 0, dueDate: todayIso() },
  ]);
  const [custom, setCustom] = React.useState<FeeCustomValues>({});
  const [notes, setNotes] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const plans = (options.data?.plans ?? []).filter(
    (p) => !student || !p.instituteId || p.instituteId === student.instituteId,
  );
  const batches = (options.data?.batches ?? []).filter(
    (b) => !student?.instituteId || b.instituteId === student.instituteId,
  );
  const gross = sum(items);
  const net = Math.max(0, gross - discount);

  function applyPlan(plan: FeePlanView | undefined, start = startDate, disc = discount) {
    if (!plan) return;
    setTitle(plan.name);
    setItems(plan.items.map((i) => ({ ...i })));
    setSchedule(scheduleFromPlan(plan, start, disc));
  }

  function pickStudent(s: FeeStudentOption | null) {
    setStudent(s);
    if (s?.batches[0]) setCohortId(s.batches[0].id);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!student) return setError("Pick a student first");
    setSaving(true);
    setError(null);
    try {
      const a = await api.createAccount({
        studentId: student.id,
        planId: planId || null,
        cohortId: cohortId || null,
        title: title.trim() || "Course fee",
        items,
        discount,
        discountReason: discountReason || null,
        startDate,
        instalments: schedule,
        customFields: custom,
        notes: notes || null,
      });
      router.push(`/fees/accounts/${a.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save the fee");
      setSaving(false);
    }
  }

  if (options.status === "loading") return <Skeleton className="h-64 w-full" />;
  if (options.status === "error" || !options.data)
    return <RetryInline message="Couldn't load fee plans" onRetry={options.reload} />;

  return (
    <form onSubmit={save} className="flex flex-col gap-6">
      <Section title="1. Student">
        <StudentPicker value={student} onPick={pickStudent} />
      </Section>

      <Section title="2. Fee">
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            id="fee-plan"
            label="Fee plan"
            value={planId}
            onChange={(v) => {
              setPlanId(v);
              applyPlan(plans.find((p) => p.id === v));
            }}
            options={[
              { value: "", label: "A fee of its own (no plan)" },
              ...plans.map((p) => ({ value: p.id, label: `${p.name} · ${money(p.total)}` })),
            ]}
          />
          <SelectField
            id="fee-batch"
            label="Batch"
            value={cohortId}
            onChange={setCohortId}
            options={[
              { value: "", label: "No batch" },
              ...batches.map((b) => ({ value: b.id, label: b.name })),
            ]}
          />
          <div>
            <Label htmlFor="fee-title">Name on the receipt</Label>
            <Input
              id="fee-title"
              value={title}
              placeholder="e.g. NID 2027 – Classroom"
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="fee-start">Starts on</Label>
            <Input
              id="fee-start"
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                applyPlan(
                  plans.find((p) => p.id === planId),
                  e.target.value,
                );
              }}
            />
          </div>
        </div>
        <div className="mt-5">
          <p className="mb-2 text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Fee heads
          </p>
          <ItemsEditor
            items={items}
            showGst={options.data?.gstEnabled}
            onChange={(next) => {
              setItems(next);
              setSchedule((s) => fitLast(s, Math.max(0, sum(next) - discount)));
            }}
          />
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="fee-discount">Discount (₹)</Label>
            <Input
              id="fee-discount"
              inputMode="numeric"
              value={discount || ""}
              placeholder="0"
              onChange={(e) => {
                const d = Math.max(
                  0,
                  Math.round(Number(e.target.value.replace(/[^0-9]/g, "")) || 0),
                );
                setDiscount(d);
                setSchedule((s) => fitLast(s, Math.max(0, gross - d)));
              }}
            />
          </div>
          <div>
            <Label htmlFor="fee-discount-reason">Reason for the discount</Label>
            <Input
              id="fee-discount-reason"
              value={discountReason}
              disabled={!discount}
              placeholder="e.g. Sibling concession"
              onChange={(e) => setDiscountReason(e.target.value)}
            />
          </div>
        </div>
        <p className="mt-3 text-sm text-neutral-700 dark:text-neutral-300">
          The student pays <strong className="tabular-nums">{money(net)}</strong>
          {discount ? ` (${money(gross)} less ${money(discount)})` : ""}.
        </p>
      </Section>

      <Section title="3. Instalments">
        <ScheduleEditor rows={schedule} net={net} onChange={setSchedule} />
      </Section>

      {options.data.fields.some((f) => f.appliesTo === "ACCOUNT" && f.isActive) ? (
        <Section title="4. More details">
          <CustomFieldInputs
            idPrefix="acct"
            fields={options.data.fields}
            target="ACCOUNT"
            values={custom}
            onChange={setCustom}
          />
        </Section>
      ) : null}

      <Card>
        <Label htmlFor="fee-notes">Notes for staff (students don&rsquo;t see these)</Label>
        <textarea
          id="fee-notes"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm dark:border-neutral-800 dark:bg-neutral-900"
        />
      </Card>

      {error ? <FieldError>{error}</FieldError> : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="normal" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button
          type="submit"
          loading={saving}
          disabled={!student || sum(schedule) !== net || net <= 0}
        >
          Save fee
        </Button>
      </div>
    </form>
  );
}

export default function NewFeeAccountPage() {
  return (
    <RequirePermission permission="fees:collect">
      <main className="flex flex-col gap-6">
        <PageHeader
          title="Apply a fee"
          subtitle="Pick the student and a fee plan. Adjust the amounts, discount and due dates for them before saving."
        />
        <NewAccountContent />
      </main>
    </RequirePermission>
  );
}
