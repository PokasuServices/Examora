"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, CalendarCheck, ChevronRight, HeartHandshake, Wallet } from "lucide-react";
import { useAuth } from "@examora/auth-client";
import { formatRupees, type ParentChildSummary, type ParentHomeView } from "@examora/types";
import { RequireAuth } from "@/components/require-auth";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { Skeleton } from "@/components/ui/skeleton";

const short = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-neutral-500 dark:text-neutral-400">{label}</p>
      <div className="text-sm font-medium text-neutral-800 dark:text-white/90">{children}</div>
    </div>
  );
}

function ChildCard({ c, modules }: { c: ParentChildSummary; modules: ParentHomeView["modules"] }) {
  const alerts: { tone: "danger" | "warning"; text: string; icon: typeof AlertTriangle }[] = [];
  if (c.recentAbsences)
    alerts.push({
      tone: "warning",
      icon: AlertTriangle,
      text: `Absent ${c.recentAbsences} time${c.recentAbsences === 1 ? "" : "s"} this week`,
    });
  if (c.fees?.overdue)
    alerts.push({
      tone: "danger",
      icon: Wallet,
      text: `${formatRupees(c.fees.overdue)} fee overdue`,
    });
  if (c.meetingsToBook)
    alerts.push({
      tone: "warning",
      icon: CalendarCheck,
      text: `Book a parent–teacher meeting`,
    });
  return (
    <Link
      href={`/parent/${c.id}`}
      className="block rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
    >
      <Card interactive className="flex h-full flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-neutral-800 dark:text-white/90">{c.name}</h2>
            <p className="text-sm text-neutral-500 dark:text-neutral-400">
              {c.batches.join(", ") || "No batch yet"}
              {c.instituteName ? ` · ${c.instituteName}` : ""}
            </p>
          </div>
          <ChevronRight size={18} aria-hidden="true" className="mt-1 text-neutral-400" />
        </div>
        {alerts.length ? (
          <ul className="flex flex-wrap gap-2">
            {alerts.map((a) => (
              <li key={a.text}>
                <Chip tone={a.tone}>
                  <a.icon size={13} aria-hidden="true" className="mr-1" /> {a.text}
                </Chip>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Fact label="Attendance (30 days)">
            {c.attendanceRate === null ? (
              "—"
            ) : (
              <span className={c.attendanceRate < 75 ? "text-danger-700 dark:text-danger-400" : ""}>
                {c.attendanceRate}%
              </span>
            )}
          </Fact>
          <Fact label="Latest test">
            {c.latestResult ? `${c.latestResult.percentage}%` : "—"}
            {c.latestResult ? (
              <span className="block truncate text-xs font-normal text-neutral-500">
                {c.latestResult.title}
              </span>
            ) : null}
          </Fact>
          {modules.fees ? (
            <Fact label="Fees">
              {!c.fees ? (
                "—"
              ) : c.fees.balance === 0 ? (
                <span className="text-success-700 dark:text-success-400">Paid in full</span>
              ) : c.fees.nextDue ? (
                <>
                  {formatRupees(c.fees.nextDue.amount)}
                  <span className="block text-xs font-normal text-neutral-500">
                    due {short(c.fees.nextDue.date)}
                  </span>
                </>
              ) : (
                formatRupees(c.fees.balance)
              )}
            </Fact>
          ) : null}
          {modules.ptm ? (
            <Fact label="Next meeting">
              {c.nextMeeting ? (
                <>
                  {short(c.nextMeeting.date)}, {c.nextMeeting.time}
                  <span className="block text-xs font-normal text-neutral-500">
                    with {c.nextMeeting.hostName}
                  </span>
                </>
              ) : (
                "—"
              )}
            </Fact>
          ) : null}
        </div>
      </Card>
    </Link>
  );
}

/** A parent's home (phase 7, ADR-0030): each child at a glance. */
function ParentHome() {
  const { request, user } = useAuth();
  const [data, setData] = React.useState<ParentHomeView | null>(null);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const load = React.useCallback(() => {
    setStatus("loading");
    request<ParentHomeView>("/parent", { method: "GET" })
      .then((d) => {
        setData(d);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
  }, [request]);
  React.useEffect(() => load(), [load]);

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title={`Hello${user?.firstName ? `, ${user.firstName}` : ""}`}
        subtitle="How your children are doing: attendance, tests, fees and meetings."
      />
      {status === "loading" ? (
        <Skeleton className="h-48 w-full" />
      ) : status === "error" || !data ? (
        <RetryInline message="Couldn't load your children's details" onRetry={load} />
      ) : data.children.length === 0 ? (
        <Card>
          <EmptyState
            icon={HeartHandshake}
            heading="No children linked yet"
            body="Ask your child's centre to link your login to them."
          />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {data.children.map((c) => (
            <ChildCard key={c.id} c={c} modules={data.modules} />
          ))}
        </div>
      )}
    </main>
  );
}

export default function ParentPage() {
  return (
    <RequireAuth>
      <ParentHome />
    </RequireAuth>
  );
}
