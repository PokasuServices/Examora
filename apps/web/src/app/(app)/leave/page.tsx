"use client";

import * as React from "react";
import { CalendarOff } from "lucide-react";
import { ApiError, useAuth } from "@examora/auth-client";
import { LEAVE_TYPES, type LeaveStatus, type LeaveView } from "@examora/types";
import { Button, FieldError, Input, Label } from "@examora/ui";
import { RequireAuth } from "@/components/require-auth";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SelectField } from "@/components/ui/select-field";

const todayIso = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

const STATUS: Record<
  LeaveStatus,
  { label: string; tone: "warning" | "success" | "danger" | "neutral" }
> = {
  PENDING: { label: "Waiting", tone: "warning" },
  APPROVED: { label: "Approved", tone: "success" },
  REJECTED: { label: "Not approved", tone: "danger" },
  CANCELLED: { label: "Withdrawn", tone: "neutral" },
};

const day = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

/** A student asking for leave (phase 4, ADR-0027); the centre's coordinator decides. */
function LeaveContent() {
  const { request } = useAuth();
  const [rows, setRows] = React.useState<LeaveView[] | null>(null);
  const [form, setForm] = React.useState({
    type: "SICK",
    fromDate: todayIso(),
    toDate: todayIso(),
    reason: "",
  });
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [sent, setSent] = React.useState(false);

  const load = React.useCallback(() => {
    request<LeaveView[]>("/me/leave", { method: "GET" })
      .then(setRows)
      .catch(() => setRows([]));
  }, [request]);

  React.useEffect(() => load(), [load]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setSent(false);
    try {
      await request("/me/leave", { method: "POST", body: form });
      setForm({ type: "SICK", fromDate: todayIso(), toDate: todayIso(), reason: "" });
      setSent(true);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't send your request");
    } finally {
      setSaving(false);
    }
  }

  async function withdraw(id: string) {
    try {
      await request(`/me/leave/${id}/cancel`, { method: "POST" });
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't withdraw it");
    }
  }

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Leave"
        subtitle="Missing classes? Let your centre know. Approved leave isn't counted against your attendance."
      />
      <Card>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <SelectField
              id="lv-type"
              label="Reason"
              value={form.type}
              options={LEAVE_TYPES.map((t) => ({ value: t.key, label: t.label }))}
              onChange={(type) => setForm((f) => ({ ...f, type }))}
            />
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="lv-from">From</Label>
              <Input
                id="lv-from"
                type="date"
                required
                value={form.fromDate}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    fromDate: e.target.value,
                    toDate: f.toDate < e.target.value ? e.target.value : f.toDate,
                  }))
                }
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="lv-to">To (last day)</Label>
              <Input
                id="lv-to"
                type="date"
                required
                value={form.toDate}
                onChange={(e) => setForm((f) => ({ ...f, toDate: e.target.value }))}
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="lv-reason">A few words for your coordinator</Label>
            <Input
              id="lv-reason"
              required
              placeholder="Fever, family function, school exam…"
              value={form.reason}
              onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
            />
          </div>
          <div className="flex flex-wrap items-center justify-end gap-3">
            {sent ? (
              <span className="text-sm text-success-700 dark:text-success-400">
                Sent. You&rsquo;ll get a notification when it&rsquo;s decided.
              </span>
            ) : null}
            <FieldError>{error}</FieldError>
            <Button type="submit" loading={saving}>
              Ask for leave
            </Button>
          </div>
        </form>
      </Card>

      <Card>
        <h2 className="text-lg font-medium text-neutral-800 dark:text-white/90">My requests</h2>
        {rows === null ? null : rows.length === 0 ? (
          <EmptyState
            icon={CalendarOff}
            heading="No leave yet"
            body="Requests you send show up here."
          />
        ) : (
          <ul className="mt-2 divide-y divide-neutral-200 dark:divide-neutral-800">
            {rows.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium text-neutral-800 dark:text-white/90">
                    {l.fromDate === l.toDate
                      ? day(l.fromDate)
                      : `${day(l.fromDate)} – ${day(l.toDate)} (${l.days} days)`}
                    {l.classesAffected ? (
                      <span className="font-normal text-neutral-500">
                        {" "}
                        · {l.classesAffected} classes
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    {l.reason}
                    {l.decisionNote ? ` — “${l.decisionNote}”` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Chip tone={STATUS[l.status].tone}>{STATUS[l.status].label}</Chip>
                  {l.status === "PENDING" ? (
                    <Button size="xs" variant="ghost" onClick={() => void withdraw(l.id)}>
                      Withdraw
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </main>
  );
}

export default function LeavePage() {
  return (
    <RequireAuth>
      <LeaveContent />
    </RequireAuth>
  );
}
