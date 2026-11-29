"use client";

import * as React from "react";
import Link from "next/link";
import { Plus, Users } from "lucide-react";
import { useAuth } from "@examora/auth-client";
import type { PtmEventSummary } from "@examora/types";
import { Button } from "@examora/ui";
import { PtmStatusChip } from "@/components/ptm-event-form";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { Skeleton } from "@/components/ui/skeleton";
import { ptmDay, usePtmApi } from "@/lib/ptm-api";

function EventCard({ e, showCentre }: { e: PtmEventSummary; showCentre: boolean }) {
  const pct = e.invited ? Math.round((e.families / e.invited) * 100) : 0;
  return (
    <Link
      href={`/centre/ptm/${e.id}`}
      className="block rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
    >
      <Card interactive className="flex h-full flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold text-neutral-800 dark:text-white/90">{e.title}</h2>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              {ptmDay(e.date)} · {e.startTime}–{e.endTime}
              {showCentre ? ` · ${e.instituteName}` : ""}
            </p>
          </div>
          <PtmStatusChip e={e} />
        </div>
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          {e.cohorts.map((c) => c.name).join(", ")} · {e.hostCount} meeting parents
        </p>
        {e.status !== "DRAFT" ? (
          <div>
            <div className="flex justify-between text-xs text-neutral-600 dark:text-neutral-400">
              <span>
                {e.families} of {e.invited} families booked
              </span>
              <span>
                {e.booked}/{e.slotCount} slots taken
              </span>
            </div>
            <div
              className="mt-1 h-1.5 overflow-hidden rounded-full bg-neutral-100 dark:bg-white/10"
              role="progressbar"
              aria-label="Families booked"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct}
            >
              <div className="h-full rounded-full bg-primary-600" style={{ width: `${pct}%` }} />
            </div>
          </div>
        ) : null}
      </Card>
    </Link>
  );
}

function PtmListContent() {
  const api = usePtmApi();
  const { user } = useAuth();
  const [when, setWhen] = React.useState<"upcoming" | "past">("upcoming");
  const [rows, setRows] = React.useState<PtmEventSummary[] | null>(null);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const load = React.useCallback(() => {
    setStatus("loading");
    api
      .events(when)
      .then((r) => {
        setRows(r);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [when]);
  React.useEffect(() => load(), [load]);

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Parent meetings"
        subtitle="Set up a PTM day, invite batches, and families book a time with each mentor."
        actions={
          <Link href="/centre/ptm/new">
            <Button size="sm">
              <Plus size={16} aria-hidden="true" /> New PTM
            </Button>
          </Link>
        }
      />
      <div className="flex gap-1" role="tablist" aria-label="Show">
        {(
          [
            ["upcoming", "Coming up"],
            ["past", "Held"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={when === key}
            onClick={() => setWhen(key)}
            className={
              when === key
                ? "rounded-full bg-primary-600 px-3 py-1.5 text-sm font-medium text-white"
                : "rounded-full px-3 py-1.5 text-sm font-medium text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-white/5"
            }
          >
            {label}
          </button>
        ))}
      </div>
      {status === "loading" ? (
        <Skeleton className="h-40 w-full" />
      ) : status === "error" || !rows ? (
        <RetryInline message="Couldn't load parent meetings" onRetry={load} />
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={Users}
            heading={when === "upcoming" ? "No parent meetings planned" : "None held yet"}
            body="Create a PTM day, pick the batches and who meets parents, then publish it."
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {rows.map((e) => (
            <EventCard key={e.id} e={e} showCentre={!user?.institute} />
          ))}
        </div>
      )}
    </main>
  );
}

export default function PtmListPage() {
  return (
    <RequirePermission permission="ptm:manage">
      <PtmListContent />
    </RequirePermission>
  );
}
