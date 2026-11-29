"use client";

import * as React from "react";
import { ApiError } from "@examora/auth-client";
import type { LeaveInput, LeaveView } from "@examora/types";
import { Button } from "@examora/ui";
import { LeaveForm, LeaveStatusChip, leaveRange, leaveTypeLabel } from "@/components/leave-ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { Skeleton } from "@/components/ui/skeleton";
import { useCentreApi } from "@/lib/centre-api";

/** Staff asking for their own leave (mentors, coordinators). */
function MyLeaveContent() {
  const api = useCentreApi();
  const [rows, setRows] = React.useState<LeaveView[]>([]);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(() => {
    api
      .myLeave()
      .then((r) => {
        setRows(r);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => load(), [load]);

  async function apply(input: LeaveInput): Promise<boolean> {
    setSaving(true);
    setError(null);
    try {
      await api.applyLeave(input);
      load();
      return true;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't send the request");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function withdraw(id: string) {
    try {
      await api.cancelLeave(id);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't withdraw it");
    }
  }

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="My leave"
        subtitle="Ask for days off; your centre's coordinator decides."
      />
      <Card>
        <LeaveForm onSubmit={apply} saving={saving} error={error} />
      </Card>
      <Card>
        <h2 className="text-lg font-medium text-neutral-800 dark:text-white/90">My requests</h2>
        {status === "loading" ? (
          <Skeleton className="mt-3 h-24 w-full" />
        ) : status === "error" ? (
          <RetryInline message="Couldn't load your requests" onRetry={load} />
        ) : rows.length === 0 ? (
          <p className="mt-3 text-sm text-neutral-500 dark:text-neutral-400">No requests yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-neutral-200 dark:divide-neutral-800">
            {rows.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium text-neutral-800 dark:text-white/90">
                    {leaveRange(l)} · {leaveTypeLabel(l.type)}
                  </p>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    {l.reason}
                    {l.decisionNote ? ` — “${l.decisionNote}”` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <LeaveStatusChip status={l.status} />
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

export default function MyLeavePage() {
  return (
    <RequirePermission permission="leave:request">
      <MyLeaveContent />
    </RequirePermission>
  );
}
