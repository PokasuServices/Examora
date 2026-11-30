"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  formatRupees,
  PAYMENT_MODES,
  type FeeCustomFieldView,
  type FeeCustomValues,
  type FeeFieldTarget,
  type FeeItem,
  type FeePlanView,
  type FeeScheduleRow,
  type FeeStanding,
  type InstalmentStatus,
  type PaymentMode,
} from "@examora/types";
import { Button, Input } from "@examora/ui";
import { Chip } from "@/components/ui/chip";

export const money = formatRupees;

export const modeLabel = (m: PaymentMode) => PAYMENT_MODES.find((x) => x.key === m)?.label ?? m;

/** "2026-11-29" → "29 Nov 2026". */
export const shortDate = (iso: string, withYear = true) =>
  new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });

export const todayIso = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

export const addDaysIso = (iso: string, n: number) =>
  new Date(new Date(`${iso}T00:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);

const STANDING: Record<
  FeeStanding,
  { label: string; tone: "success" | "danger" | "neutral" | "primary" }
> = {
  PAID_UP: { label: "Paid up", tone: "success" },
  OVERDUE: { label: "Overdue", tone: "danger" },
  ON_TRACK: { label: "On track", tone: "primary" },
  CANCELLED: { label: "Cancelled", tone: "neutral" },
};

export function StandingChip({ standing }: { standing: FeeStanding }) {
  const s = STANDING[standing];
  return <Chip tone={s.tone}>{s.label}</Chip>;
}

const INSTALMENT: Record<
  InstalmentStatus,
  { label: string; tone: "success" | "danger" | "neutral" | "warning" }
> = {
  PAID: { label: "Paid", tone: "success" },
  PART_PAID: { label: "Part paid", tone: "warning" },
  UPCOMING: { label: "Upcoming", tone: "neutral" },
  OVERDUE: { label: "Overdue", tone: "danger" },
};

export function InstalmentChip({ status }: { status: InstalmentStatus }) {
  const s = INSTALMENT[status];
  return <Chip tone={s.tone}>{s.label}</Chip>;
}

export const sum = (rows: readonly { amount: number }[]) =>
  rows.reduce((s, r) => s + (Number.isFinite(r.amount) ? r.amount : 0), 0);

/** A plan's instalments as dated rows from a start date, the discount taken off the end. */
export function scheduleFromPlan(
  plan: FeePlanView,
  startIso: string,
  discount: number,
): FeeScheduleRow[] {
  const rows = plan.instalments.map((i) => ({
    label: i.label,
    amount: i.amount,
    dueDate: addDaysIso(startIso, i.dueAfterDays),
  }));
  let left = discount;
  for (let i = rows.length - 1; i >= 0 && left > 0; i--) {
    const cut = Math.min(left, rows[i]!.amount - 1);
    rows[i]!.amount -= cut;
    left -= cut;
  }
  return rows;
}

/** Makes the last row take up the difference, so the schedule adds up. */
export function fitLast(rows: FeeScheduleRow[], net: number): FeeScheduleRow[] {
  if (!rows.length) return rows;
  const head = sum(rows.slice(0, -1));
  const last = rows[rows.length - 1]!;
  return [...rows.slice(0, -1), { ...last, amount: Math.max(0, net - head) }];
}

const numberOr0 = (v: string) => {
  const n = Math.round(Number(v.replace(/[^0-9.]/g, "")));
  return Number.isFinite(n) ? n : 0;
};

const cell =
  "h-9 w-full rounded-md border border-neutral-200 bg-white px-2 text-sm text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 dark:border-neutral-800 dark:bg-neutral-900 dark:text-white/90";

export function ItemsEditor({
  items,
  onChange,
  showGst = false,
}: {
  items: FeeItem[];
  onChange: (items: FeeItem[]) => void;
  /** GST is on: each head can be marked as having none (ADR-0033). */
  showGst?: boolean;
}) {
  const set = (i: number, patch: Partial<FeeItem>) =>
    onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <div className="flex flex-col gap-2">
      {items.map((item, i) => (
        <div
          key={i}
          className={
            showGst
              ? "grid grid-cols-[1fr_7rem_auto_2.25rem] items-center gap-2 sm:grid-cols-[1fr_9rem_auto_2.25rem]"
              : "grid grid-cols-[1fr_9rem_2.25rem] items-center gap-2"
          }
        >
          <input
            aria-label={`Fee head ${i + 1}`}
            className={cell}
            value={item.label}
            placeholder="e.g. Tuition"
            onChange={(e) => set(i, { label: e.target.value })}
          />
          <input
            aria-label={`Amount for ${item.label || `fee head ${i + 1}`}`}
            className={`${cell} text-right tabular-nums`}
            inputMode="numeric"
            value={item.amount || ""}
            placeholder="₹"
            onChange={(e) => set(i, { amount: numberOr0(e.target.value) })}
          />
          {showGst ? (
            <label className="flex items-center gap-1.5 whitespace-nowrap text-xs text-neutral-600 dark:text-neutral-400">
              <input
                type="checkbox"
                className="size-4 rounded border-neutral-300 text-primary-600"
                checked={!!item.exempt}
                onChange={(e) => set(i, { exempt: e.target.checked || undefined })}
              />
              No GST
            </label>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="xs"
            aria-label={`Remove ${item.label || "fee head"}`}
            disabled={items.length === 1}
            onClick={() => onChange(items.filter((_, j) => j !== i))}
          >
            <Trash2 size={15} aria-hidden="true" />
          </Button>
        </div>
      ))}
      <div className="flex items-center justify-between">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={() => onChange([...items, { label: "", amount: 0 }])}
        >
          <Plus size={15} aria-hidden="true" /> Fee head
        </Button>
        <p className="text-sm font-medium tabular-nums text-neutral-700 dark:text-neutral-300">
          Total {money(sum(items))}
        </p>
      </div>
    </div>
  );
}

/** Dated instalments that must add up to `net`. */
export function ScheduleEditor({
  rows,
  net,
  onChange,
}: {
  rows: FeeScheduleRow[];
  net: number;
  onChange: (rows: FeeScheduleRow[]) => void;
}) {
  const set = (i: number, patch: Partial<FeeScheduleRow>) =>
    onChange(rows.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const total = sum(rows);
  const off = total - net;
  return (
    <div className="flex flex-col gap-2">
      <div className="hidden grid-cols-[1fr_10rem_9rem_2.25rem] gap-2 text-xs font-medium text-neutral-500 sm:grid dark:text-neutral-400">
        <span>Instalment</span>
        <span>Due on</span>
        <span className="text-right">Amount</span>
        <span />
      </div>
      {rows.map((r, i) => (
        <div
          key={i}
          className="grid grid-cols-[1fr_2.25rem] items-center gap-2 sm:grid-cols-[1fr_10rem_9rem_2.25rem]"
        >
          <input
            aria-label={`Instalment ${i + 1} name`}
            className={cell}
            value={r.label}
            onChange={(e) => set(i, { label: e.target.value })}
          />
          <input
            aria-label={`Instalment ${i + 1} due date`}
            type="date"
            className={`${cell} order-3 sm:order-none`}
            value={r.dueDate}
            onChange={(e) => set(i, { dueDate: e.target.value })}
          />
          <input
            aria-label={`Instalment ${i + 1} amount`}
            className={`${cell} order-4 text-right tabular-nums sm:order-none`}
            inputMode="numeric"
            value={r.amount || ""}
            onChange={(e) => set(i, { amount: numberOr0(e.target.value) })}
          />
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="order-2 sm:order-none"
            aria-label={`Remove instalment ${i + 1}`}
            disabled={rows.length === 1}
            onClick={() => onChange(rows.filter((_, j) => j !== i))}
          >
            <Trash2 size={15} aria-hidden="true" />
          </Button>
        </div>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1">
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() =>
              onChange([
                ...rows,
                {
                  label: `Instalment ${rows.length + 1}`,
                  amount: Math.max(0, net - total),
                  dueDate: addDaysIso(rows[rows.length - 1]?.dueDate ?? todayIso(), 30),
                },
              ])
            }
          >
            <Plus size={15} aria-hidden="true" /> Instalment
          </Button>
          {off !== 0 && rows.length ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => onChange(fitLast(rows, net))}
            >
              Fix the last one
            </Button>
          ) : null}
        </div>
        <p
          className={
            off === 0
              ? "text-sm tabular-nums text-success-700 dark:text-success-400"
              : "text-sm font-medium tabular-nums text-danger-700 dark:text-danger-400"
          }
        >
          {money(total)} of {money(net)}
          {off === 0 ? " ✓" : off > 0 ? ` · ${money(off)} too much` : ` · ${money(-off)} short`}
        </p>
      </div>
    </div>
  );
}

/** The client's own fields for an account or a payment. */
export function CustomFieldInputs({
  fields,
  target,
  values,
  onChange,
  idPrefix,
}: {
  fields: FeeCustomFieldView[];
  target: FeeFieldTarget;
  values: FeeCustomValues;
  onChange: (values: FeeCustomValues) => void;
  idPrefix: string;
}) {
  const mine = fields.filter((f) => f.appliesTo === target && f.isActive);
  if (!mine.length) return null;
  const set = (key: string, v: FeeCustomValues[string]) => onChange({ ...values, [key]: v });
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {mine.map((f) => {
        const id = `${idPrefix}-${f.key}`;
        const label = (
          <label
            htmlFor={id}
            className="mb-1 block text-xs font-medium text-neutral-500 dark:text-neutral-400"
          >
            {f.label}
            {f.required ? <span className="text-danger-600"> *</span> : null}
          </label>
        );
        const v = values[f.key];
        if (f.type === "YESNO")
          return (
            <label key={f.key} className="flex items-center gap-2 self-end pb-2 text-sm">
              <input
                id={id}
                type="checkbox"
                checked={v === true}
                onChange={(e) => set(f.key, e.target.checked)}
                className="size-4 rounded border-neutral-300 text-primary-600"
              />
              {f.label}
            </label>
          );
        if (f.type === "SELECT")
          return (
            <div key={f.key}>
              {label}
              <select
                id={id}
                className={`${cell} h-10`}
                value={typeof v === "string" ? v : ""}
                onChange={(e) => set(f.key, e.target.value || null)}
              >
                <option value="">—</option>
                {f.options.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>
          );
        return (
          <div key={f.key}>
            {label}
            <Input
              id={id}
              type={f.type === "DATE" ? "date" : f.type === "NUMBER" ? "number" : "text"}
              value={v === null || v === undefined ? "" : String(v)}
              onChange={(e) =>
                set(
                  f.key,
                  f.type === "NUMBER" && e.target.value !== ""
                    ? Number(e.target.value)
                    : e.target.value || null,
                )
              }
            />
          </div>
        );
      })}
    </div>
  );
}

export function StatTile({
  label,
  value,
  note,
  tone = "neutral",
}: {
  label: string;
  value: string;
  note?: string;
  tone?: "neutral" | "danger" | "success";
}) {
  return (
    <div className="rounded-card border border-neutral-200 bg-white p-4 shadow-soft dark:border-neutral-800 dark:bg-neutral-900">
      <p className="text-xs font-medium uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
        {label}
      </p>
      <p
        className={
          tone === "danger"
            ? "mt-1 text-2xl font-semibold tabular-nums text-danger-700 dark:text-danger-400"
            : tone === "success"
              ? "mt-1 text-2xl font-semibold tabular-nums text-success-700 dark:text-success-400"
              : "mt-1 text-2xl font-semibold tabular-nums text-neutral-800 dark:text-white/90"
        }
      >
        {value}
      </p>
      {note ? <p className="text-xs text-neutral-500 dark:text-neutral-400">{note}</p> : null}
    </div>
  );
}

/** Rows to a CSV the browser downloads. */
export function downloadCsv(name: string, rows: (string | number)[][]) {
  const text = rows
    .map((r) =>
      r
        .map((c) => {
          const s = String(c);
          return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(","),
    )
    .join("\n");
  const url = URL.createObjectURL(
    new Blob([String.fromCharCode(0xfeff) + text], { type: "text/csv" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function useAsync<T>(load: () => Promise<T>, deps: React.DependencyList) {
  const [data, setData] = React.useState<T | null>(null);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const run = React.useCallback(() => {
    setStatus((s) => (s === "ready" ? s : "loading"));
    load()
      .then((d) => {
        setData(d);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  React.useEffect(() => run(), [run]);
  return { data, status, reload: run, setData };
}
