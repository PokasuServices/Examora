"use client";

import * as React from "react";
import { PlaneTakeoff } from "lucide-react";
import { ApiError, useAuth } from "@examora/auth-client";
import type { LeaveView } from "@examora/types";
import { Button, FieldError, Input } from "@examora/ui";
import { LeaveStatusChip, leaveRange, leaveTypeLabel } from "@/components/leave-ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { Skeleton } from "@/components/ui/skeleton";
import { useCentreApi } from "@/lib/centre-api";

const message = (err: unknown, fallback: string) =>
  err instanceof ApiError ? err.message : fallback;

function roleWord(roles: string[]) {
  if (roles.includes("STUDENT")) return "Student";
  if (roles.includes("MENTOR")) return "Mentor";
  if (roles.includes("COORDINATOR")) return "Coordinator";
  if (roles.includes("ADMINISTRATOR")) return "Admin";
  return roles[0] ?? "";
}

function LeaveRow({
  l,
  mine,
  onDecide,
  busy,
}: {
  l: LeaveView;
  mine: boolean;
  onDecide: (approve: boolean, note: string) => void;
  busy: boolean;
}) {
  const [note, setNote] = React.useState("");
  return (
    <li className="flex flex-col gap-3 py-4 md:flex-row md:items-start md:justify-between">
      <div className="min-w-0">
        <p className="font-medium text-neutral-800 dark:text-white/90">
          {l.user.name}{" "}
          <span className="text-xs font-normal text-neutral-500">
            {roleWord(l.user.roles)} · {l.instituteName}
          </span>
        </p>
        <p className="text-sm text-neutral-700 dark:text-neutral-300">
          {leaveRange(l)} · {leaveTypeLabel(l.type)}
          {l.classesAffected ? (
            <span className="text-neutral-500"> · misses {l.classesAffected} classes</span>
          ) : null}
        </p>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
          &ldquo;{l.reason}&rdquo;
        </p>
        {l.decidedBy ? (
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            {l.status === "APPROVED" ? "Approved" : "Not approved"} by {l.decidedBy.name}
            {l.decisionNote ? ` — “${l.decisionNote}”` : ""}
          </p>
        ) : null}
      </div>
      {l.status === "PENDING" ? (
        mine ? (
          <Chip tone="warning">Your own request — someone else decides it</Chip>
        ) : (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Input
              aria-label={`Note to ${l.user.name}`}
              placeholder="Note (optional)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-48"
            />
            <Button size="xs" variant="success" loading={busy} onClick={() => onDecide(true, note)}>
              Approve
            </Button>
            <Button
              size="xs"
              variant="dangernormal"
              loading={busy}
              onClick={() => onDecide(false, note)}
            >
              Decline
            </Button>
          </div>
        )
      ) : (
        <LeaveStatusChip status={l.status} />
      )}
    </li>
  );
}

function LeaveContent() {
  const { user } = useAuth();
  const api = useCentreApi();
  const [tab, setTab] = React.useState<"PENDING" | "">("PENDING");
  const [rows, setRows] = React.useState<LeaveView[]>([]);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(() => {
    setStatus((s) => (s === "ready" ? s : "loading"));
    api
      .leaveRequests(tab || undefined)
      .then((r) => {
        setRows(r);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  React.useEffect(() => load(), [load]);

  async function decide(l: LeaveView, approve: boolean, note: string) {
    setBusy(l.id);
    setError(null);
    try {
      await (approve
        ? api.approveLeave(l.id, note || undefined)
        : api.rejectLeave(l.id, note || undefined));
      load();
    } catch (err) {
      setError(message(err, "Couldn't record the decision"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Leave requests"
        subtitle="Approved leave turns absences on those days into excused ones, so they don't count against anyone."
      />
      <div className="flex gap-1" role="tablist">
        {(
          [
            ["PENDING", "Waiting for you"],
            ["", "All"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={label}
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
      {error ? <FieldError>{error}</FieldError> : null}
      <Card>
        {status === "loading" ? (
          <Skeleton className="h-32 w-full" />
        ) : status === "error" ? (
          <RetryInline message="Couldn't load leave requests" onRetry={load} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={PlaneTakeoff}
            tone="success"
            heading={tab === "PENDING" ? "Nothing waiting" : "No leave requests yet"}
            body="Students ask from their site; mentors and coordinators from My leave."
          />
        ) : (
          <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {rows.map((l) => (
              <LeaveRow
                key={l.id}
                l={l}
                mine={l.user.id === user?.id}
                busy={busy === l.id}
                onDecide={(approve, note) => void decide(l, approve, note)}
              />
            ))}
          </ul>
        )}
      </Card>
    </main>
  );
}

export default function LeaveRequestsPage() {
  return (
    <RequirePermission permission="leave:review">
      <LeaveContent />
    </RequirePermission>
  );
}
