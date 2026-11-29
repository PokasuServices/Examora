"use client";

import * as React from "react";
import { LEAVE_TYPES, type LeaveInput, type LeaveStatus, type LeaveView } from "@examora/types";
import { Button, FieldError } from "@examora/ui";
import { Chip, type ChipTone } from "@/components/ui/chip";
import { SelectField } from "@/components/ui/select-field";
import { TextField } from "@/components/platform/platform-ui";
import { dayLabel, todayIso } from "@/lib/centre-api";

export const LEAVE_TONE: Record<LeaveStatus, ChipTone> = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "danger",
  CANCELLED: "neutral",
};

export const LEAVE_LABEL: Record<LeaveStatus, string> = {
  PENDING: "Waiting",
  APPROVED: "Approved",
  REJECTED: "Not approved",
  CANCELLED: "Withdrawn",
};

export const leaveTypeLabel = (t: string) => LEAVE_TYPES.find((x) => x.key === t)?.label ?? t;

export const leaveRange = (l: Pick<LeaveView, "fromDate" | "toDate" | "days">) =>
  l.fromDate === l.toDate
    ? dayLabel(l.fromDate)
    : `${dayLabel(l.fromDate)} – ${dayLabel(l.toDate)} (${l.days} days)`;

export function LeaveForm({
  onSubmit,
  saving,
  error,
}: {
  onSubmit: (input: LeaveInput) => Promise<boolean>;
  saving: boolean;
  error: string | null;
}) {
  const blank = () => ({ type: "SICK", fromDate: todayIso(), toDate: todayIso(), reason: "" });
  const [f, setF] = React.useState(blank);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (await onSubmit(f as LeaveInput)) setF(blank());
      }}
      className="flex flex-col gap-4"
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField
          id="lv-type"
          label="Reason"
          value={f.type}
          options={LEAVE_TYPES.map((t) => ({ value: t.key, label: t.label }))}
          onChange={(type) => setF((x) => ({ ...x, type }))}
        />
        <TextField
          id="lv-from"
          label="From"
          type="date"
          value={f.fromDate}
          onChange={(fromDate) =>
            setF((x) => ({ ...x, fromDate, toDate: x.toDate < fromDate ? fromDate : x.toDate }))
          }
          required
        />
        <TextField
          id="lv-to"
          label="To (last day)"
          type="date"
          value={f.toDate}
          onChange={(toDate) => setF((x) => ({ ...x, toDate }))}
          required
        />
      </div>
      <TextField
        id="lv-reason"
        label="A few words for your coordinator"
        value={f.reason}
        placeholder="Fever, family wedding, college exam…"
        onChange={(reason) => setF((x) => ({ ...x, reason }))}
        required
      />
      <div className="flex flex-wrap items-center justify-end gap-3">
        <FieldError>{error}</FieldError>
        <Button type="submit" loading={saving}>
          Ask for leave
        </Button>
      </div>
    </form>
  );
}

export function LeaveStatusChip({ status }: { status: LeaveStatus }) {
  return <Chip tone={LEAVE_TONE[status]}>{LEAVE_LABEL[status]}</Chip>;
}
