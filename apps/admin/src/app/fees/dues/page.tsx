"use client";

import * as React from "react";
import Link from "next/link";
import { BellRing, CalendarClock } from "lucide-react";
import { ApiError, useAuth } from "@examora/auth-client";
import type { FeeDueRow } from "@examora/types";
import { Button, FieldError } from "@examora/ui";
import { money, shortDate, useAsync } from "@/components/fees-ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { SelectField } from "@/components/ui/select-field";
import { Skeleton } from "@/components/ui/skeleton";
import { useFeesApi } from "@/lib/fees-api";

const ago = (iso: string) => {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
};

function DuesContent() {
  const api = useFeesApi();
  const { user } = useAuth();
  const [tab, setTab] = React.useState<"overdue" | "upcoming">("overdue");
  const [centre, setCentre] = React.useState("");
  const [batch, setBatch] = React.useState("");
  const options = useAsync(() => api.options(), []);
  const { data, status, reload } = useAsync(
    () => api.dues(centre || undefined, batch || undefined),
    [centre, batch],
  );
  const [picked, setPicked] = React.useState<Set<string>>(new Set());
  const [sending, setSending] = React.useState(false);
  const [note, setNote] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const rows: FeeDueRow[] = data ? data[tab] : [];
  const accountIds = [...new Set(rows.map((r) => r.accountId))];
  const total = rows.reduce((s, r) => s + r.balance, 0);
  const allPicked = accountIds.length > 0 && accountIds.every((id) => picked.has(id));
  const headOffice = !user?.institute;
  const batches = (options.data?.batches ?? []).filter((b) => !centre || b.instituteId === centre);

  React.useEffect(() => setPicked(new Set()), [tab, centre, batch]);

  function toggle(id: string) {
    setPicked((p) => {
      const next = new Set(p);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function remind() {
    setSending(true);
    setError(null);
    setNote(null);
    try {
      const r = await api.remind([...picked]);
      setNote(
        `Reminded ${r.sent} student${r.sent === 1 ? "" : "s"}` +
          (r.skipped ? `; ${r.skipped} skipped (reminded in the last day, or nothing due).` : "."),
      );
      setPicked(new Set());
      reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't send the reminders");
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Dues"
        subtitle="Overdue instalments and those due in the next 30 days. Reminders go to the student in the app and by email."
      />
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="flex gap-1" role="tablist" aria-label="Show">
          {(
            [
              ["overdue", `Overdue${data ? ` (${data.overdue.length})` : ""}`],
              ["upcoming", `Due soon${data ? ` (${data.upcoming.length})` : ""}`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={
                tab === key
                  ? "rounded-full bg-primary-600 px-3 py-1.5 text-sm font-medium text-white"
                  : "rounded-full px-3 py-1.5 text-sm font-medium text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-white/5"
              }
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          {headOffice && (options.data?.centres.length ?? 0) > 1 ? (
            <div className="sm:w-56">
              <SelectField
                id="dues-centre"
                label="Centre"
                value={centre}
                onChange={(v) => {
                  setCentre(v);
                  setBatch("");
                }}
                options={[
                  { value: "", label: "All centres" },
                  ...(options.data?.centres ?? []).map((c) => ({ value: c.id, label: c.name })),
                ]}
              />
            </div>
          ) : null}
          <div className="sm:w-64">
            <SelectField
              id="dues-batch"
              label="Batch"
              value={batch}
              onChange={setBatch}
              options={[
                { value: "", label: "All batches" },
                ...batches.map((b) => ({ value: b.id, label: b.name })),
              ]}
            />
          </div>
        </div>
      </div>

      {note ? (
        <p role="status" className="text-sm text-success-700 dark:text-success-400">
          {note}
        </p>
      ) : null}
      {error ? <FieldError>{error}</FieldError> : null}

      <Card>
        {status === "loading" ? (
          <Skeleton className="h-40 w-full" />
        ) : status === "error" ? (
          <RetryInline message="Couldn't load dues" onRetry={reload} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={CalendarClock}
            tone="success"
            heading={tab === "overdue" ? "Nothing overdue" : "Nothing due in the next 30 days"}
          />
        ) : (
          <>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300">
                <input
                  type="checkbox"
                  className="size-4 rounded border-neutral-300 text-primary-600"
                  checked={allPicked}
                  onChange={() => setPicked(allPicked ? new Set() : new Set(accountIds))}
                />
                Select all {accountIds.length} students · {money(total)}
              </label>
              <Button
                size="sm"
                disabled={!picked.size}
                loading={sending}
                onClick={() => void remind()}
              >
                <BellRing size={15} aria-hidden="true" /> Remind {picked.size || ""}
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="table-stack w-full min-w-[40rem] text-sm">
                <caption className="sr-only">
                  {tab === "overdue" ? "Overdue instalments" : "Instalments due soon"}
                </caption>
                <thead>
                  <tr className="text-left text-xs text-neutral-500 dark:text-neutral-400">
                    <th scope="col" className="w-8 pb-2">
                      <span className="sr-only">Select</span>
                    </th>
                    <th scope="col" className="pb-2 font-medium">
                      Student
                    </th>
                    <th scope="col" className="pb-2 pr-3 font-medium">
                      Due
                    </th>
                    <th scope="col" className="pb-2 pr-3 text-right font-medium">
                      Owed
                    </th>
                    <th scope="col" className="pb-2 font-medium">
                      Last reminded
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr
                      key={r.instalmentId}
                      className="border-t border-neutral-100 dark:border-neutral-800"
                    >
                      <td className="py-2.5">
                        <input
                          type="checkbox"
                          aria-label={`Select ${r.student.name}`}
                          className="size-4 rounded border-neutral-300 text-primary-600"
                          checked={picked.has(r.accountId)}
                          onChange={() => toggle(r.accountId)}
                        />
                      </td>
                      <th scope="row" className="py-2.5 pr-3 text-left font-normal">
                        <Link
                          href={`/fees/accounts/${r.accountId}`}
                          className="font-medium text-neutral-800 hover:underline dark:text-white/90"
                        >
                          {r.student.name}
                        </Link>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400">
                          {r.label}
                          {r.cohortName ? ` · ${r.cohortName}` : ""}
                          {headOffice ? ` · ${r.instituteName}` : ""}
                        </p>
                      </th>
                      <td className="py-2.5 pr-3">
                        {shortDate(r.dueDate, false)}
                        <p
                          className={
                            r.daysOverdue > 0
                              ? "text-xs font-medium text-danger-700 dark:text-danger-400"
                              : "text-xs text-neutral-500"
                          }
                        >
                          {r.daysOverdue > 0
                            ? `${r.daysOverdue} day${r.daysOverdue === 1 ? "" : "s"} late`
                            : r.daysOverdue === 0
                              ? "today"
                              : `in ${-r.daysOverdue} day${r.daysOverdue === -1 ? "" : "s"}`}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-medium tabular-nums">
                        {money(r.balance)}
                        {r.balance !== r.amount ? (
                          <p className="text-xs font-normal text-neutral-500">
                            of {money(r.amount)}
                          </p>
                        ) : null}
                      </td>
                      <td className="py-2.5 text-neutral-600 dark:text-neutral-400">
                        {r.lastRemindedAt ? ago(r.lastRemindedAt) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>
    </main>
  );
}

export default function DuesPage() {
  return (
    <RequirePermission permission="fees:collect">
      <DuesContent />
    </RequirePermission>
  );
}
