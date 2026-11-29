import { BadRequestException } from "@nestjs/common";
import type {
  FeeCustomFieldView,
  FeeCustomValues,
  FeeFieldTarget,
  FeeInstalmentView,
  FeeItem,
  FeeScheduleRow,
  FeeStanding,
  InstalmentStatus,
} from "@examora/types";

/** Today in India as YYYY-MM-DD. */
export const todayIndia = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

export const isoDate = (d: Date) => d.toISOString().slice(0, 10);
export const dateOnly = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);
export const addDays = (iso: string, n: number) =>
  isoDate(new Date(dateOnly(iso).getTime() + n * 86_400_000));
export const daysBetween = (from: string, to: string) =>
  Math.round((dateOnly(to).getTime() - dateOnly(from).getTime()) / 86_400_000);

export const sumOf = (rows: readonly { amount: number }[]) =>
  rows.reduce((s, r) => s + r.amount, 0);

/** Reads a JSON list of { label, amount } defensively. */
export function readItems(json: unknown): FeeItem[] {
  if (!Array.isArray(json)) return [];
  return json
    .map((r) => ({ label: String(r?.label ?? ""), amount: Number(r?.amount ?? 0) }))
    .filter((r) => r.label && Number.isFinite(r.amount));
}

export function checkItems(items: FeeItem[]): void {
  if (!items.length) throw new BadRequestException("Add at least one fee head");
  for (const i of items) {
    if (!i.label.trim()) throw new BadRequestException("Every fee head needs a name");
    if (!Number.isInteger(i.amount) || i.amount < 0)
      throw new BadRequestException(`"${i.label}" needs an amount in whole rupees`);
  }
  if (sumOf(items) <= 0) throw new BadRequestException("The fee adds up to nothing");
}

/** A schedule must be in date order, positive, and add up to exactly what is owed. */
export function checkSchedule(rows: FeeScheduleRow[], net: number): void {
  if (!rows.length) throw new BadRequestException("Add at least one instalment");
  if (rows.length > 24) throw new BadRequestException("At most 24 instalments");
  let last = "";
  for (const r of rows) {
    if (!r.label.trim()) throw new BadRequestException("Every instalment needs a name");
    if (!Number.isInteger(r.amount) || r.amount <= 0)
      throw new BadRequestException(`"${r.label}" needs an amount above zero`);
    if (last && r.dueDate < last)
      throw new BadRequestException("Put the instalments in date order");
    last = r.dueDate;
  }
  const total = sumOf(rows);
  if (total !== net)
    throw new BadRequestException(
      `The instalments add up to ₹${total.toLocaleString("en-IN")}, but the fee after discount is ₹${net.toLocaleString("en-IN")}`,
    );
}

interface InstalmentRow {
  id: string;
  seq: number;
  label: string;
  amount: number;
  dueDate: Date;
  lastRemindedAt: Date | null;
}

export interface Standing {
  instalments: FeeInstalmentView[];
  paid: number;
  balance: number;
  overdue: number;
  nextDue: { date: string; amount: number } | null;
  standing: FeeStanding;
}

/**
 * Where an account stands: payments cover the instalments in order (oldest
 * first), so nobody has to say which instalment a payment was for.
 */
export function standingOf(
  rows: readonly InstalmentRow[],
  paidTotal: number,
  net: number,
  cancelled: boolean,
  today = todayIndia(),
): Standing {
  let left = paidTotal;
  const instalments = [...rows]
    .sort((a, b) => a.seq - b.seq)
    .map((r): FeeInstalmentView => {
      const paid = Math.min(r.amount, Math.max(0, left));
      left -= paid;
      const due = isoDate(r.dueDate);
      const balance = r.amount - paid;
      const status: InstalmentStatus =
        balance === 0 ? "PAID" : due < today ? "OVERDUE" : paid > 0 ? "PART_PAID" : "UPCOMING";
      return {
        id: r.id,
        seq: r.seq,
        label: r.label,
        amount: r.amount,
        dueDate: due,
        paid,
        balance,
        status,
        lastRemindedAt: r.lastRemindedAt?.toISOString() ?? null,
      };
    });
  const balance = Math.max(0, net - paidTotal);
  const overdue = instalments
    .filter((i) => i.status === "OVERDUE")
    .reduce((s, i) => s + i.balance, 0);
  const next = instalments.find((i) => i.balance > 0);
  const standing: FeeStanding = cancelled
    ? "CANCELLED"
    : balance === 0
      ? "PAID_UP"
      : overdue > 0
        ? "OVERDUE"
        : "ON_TRACK";
  return {
    instalments,
    paid: paidTotal,
    balance,
    overdue: cancelled ? 0 : overdue,
    nextDue: next && !cancelled ? { date: next.dueDate, amount: next.balance } : null,
    standing,
  };
}

/** "Admission form no." → "admission_form_no". */
export const fieldKey = (label: string) =>
  label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40) || "field";

/**
 * Checks values against the client's custom fields for one target and keeps
 * only known keys. Inactive fields keep their stored value but aren't asked for.
 */
export function cleanCustomValues(
  fields: readonly FeeCustomFieldView[],
  target: FeeFieldTarget,
  values: FeeCustomValues | undefined,
  previous: FeeCustomValues = {},
): FeeCustomValues {
  const out: FeeCustomValues = { ...previous };
  const given = values ?? {};
  for (const f of fields.filter((x) => x.appliesTo === target)) {
    const raw = f.key in given ? given[f.key] : previous[f.key];
    const empty = raw === undefined || raw === null || raw === "";
    if (empty) {
      if (f.required && f.isActive) throw new BadRequestException(`${f.label} is required`);
      if (f.key in given) out[f.key] = null;
      continue;
    }
    let v: string | number | boolean;
    switch (f.type) {
      case "NUMBER": {
        const n = Number(raw);
        if (!Number.isFinite(n)) throw new BadRequestException(`${f.label} must be a number`);
        v = n;
        break;
      }
      case "DATE": {
        const s = String(raw);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(s))
          throw new BadRequestException(`${f.label} must be a date`);
        v = s;
        break;
      }
      case "YESNO":
        v = raw === true || raw === "true" || raw === "yes";
        break;
      case "SELECT": {
        const s = String(raw);
        if (!f.options.includes(s))
          throw new BadRequestException(`${f.label} must be one of: ${f.options.join(", ")}`);
        v = s;
        break;
      }
      default: {
        const s = String(raw).trim();
        if (s.length > 200) throw new BadRequestException(`${f.label} is too long`);
        v = s;
      }
    }
    out[f.key] = v;
  }
  return out;
}

/** A stored value as it reads on a receipt. */
export function displayValue(field: FeeCustomFieldView, value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (field.type === "YESNO") return value ? "Yes" : "No";
  if (field.type === "DATE")
    return dateOnly(String(value)).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  return String(value);
}

/** "pune-dg" → "PUNE-DG"; receipt numbers read "PUNE-DG/26-27/0007". */
export const receiptNumber = (centreCode: string, year: string, n: number) =>
  `${centreCode.toUpperCase()}/${year}/${String(n).padStart(4, "0")}`;
