"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarDays,
  ClipboardCheck,
  Inbox,
  Megaphone,
  PlaneTakeoff,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@examora/auth-client";
import {
  formatRupees,
  type CentreTodayView,
  type FeeOverview,
  type TimetableSession,
} from "@examora/types";
import { Button } from "@examora/ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { Skeleton } from "@/components/ui/skeleton";
import { useCentreApi } from "@/lib/centre-api";
import { useFeesApi } from "@/lib/fees-api";

function Tile({
  href,
  icon: Icon,
  label,
  value,
  note,
  tone = "neutral",
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  value: number;
  note?: string;
  tone?: "neutral" | "warning";
}) {
  return (
    <Link
      href={href}
      className="block rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
    >
      <Card density="compact" interactive className="h-full">
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs font-medium uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
            {label}
          </p>
          <Icon
            size={18}
            aria-hidden="true"
            className={tone === "warning" && value > 0 ? "text-warning-600" : "text-neutral-400"}
          />
        </div>
        <p className="mt-1 text-2xl font-semibold tabular-nums text-neutral-800 dark:text-white/90">
          {value}
        </p>
        {note ? <p className="text-xs text-neutral-500 dark:text-neutral-400">{note}</p> : null}
      </Card>
    </Link>
  );
}

/** Money at a glance (phase 5): today's collection and what is overdue. */
function FeesStrip() {
  const fees = useFeesApi();
  const [o, setO] = React.useState<FeeOverview | null>(null);
  React.useEffect(() => {
    fees
      .overview()
      .then(setO)
      .catch(() => setO(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!o) return null;
  return (
    <Link
      href="/fees/dues"
      className="block rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
    >
      <Card density="compact" interactive className="flex flex-wrap items-center gap-x-8 gap-y-2">
        <p className="flex items-center gap-2 text-sm font-medium text-neutral-800 dark:text-white/90">
          <Wallet size={18} aria-hidden="true" className="text-neutral-400" /> Fees
        </p>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          Collected today{" "}
          <strong className="tabular-nums text-neutral-800 dark:text-white/90">
            {formatRupees(o.collectedToday)}
          </strong>
        </p>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          Overdue{" "}
          <strong
            className={
              o.overdue
                ? "tabular-nums text-danger-700 dark:text-danger-400"
                : "tabular-nums text-neutral-800 dark:text-white/90"
            }
          >
            {formatRupees(o.overdue)}
          </strong>{" "}
          from {o.overdueAccounts} student{o.overdueAccounts === 1 ? "" : "s"}
        </p>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          Due this week{" "}
          <strong className="tabular-nums text-neutral-800 dark:text-white/90">
            {formatRupees(o.dueNext7Days)}
          </strong>
        </p>
      </Card>
    </Link>
  );
}

function SessionRow({ s }: { s: TimetableSession }) {
  const past = s.marked > 0;
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="font-medium text-neutral-800 dark:text-white/90">
          <span className="tabular-nums">
            {s.start}–{s.end}
          </span>{" "}
          · {s.cohort.name}
        </p>
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          {s.cover
            ? `Cover: ${s.cover.name}`
            : s.mentors.map((m) => m.name).join(", ") || "No mentor"}
          {s.topic ? ` · ${s.topic}` : ""}
          {s.mode === "ONLINE" ? " · online" : ""}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {s.onLeave > 0 ? <Chip tone="accent">{s.onLeave} on leave</Chip> : null}
        {s.cancelled ? (
          <Chip tone="danger">Cancelled</Chip>
        ) : past ? (
          <Chip tone="success">
            Marked {s.marked}/{s.students}
          </Chip>
        ) : (
          <Chip>{s.students} students</Chip>
        )}
      </div>
    </li>
  );
}

function TodayContent() {
  const { user } = useAuth();
  const api = useCentreApi();
  const [data, setData] = React.useState<CentreTodayView | null>(null);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");

  const load = React.useCallback(() => {
    setStatus("loading");
    api
      .today()
      .then((d) => {
        setData(d);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => load(), [load]);

  const canAdmit = user?.permissions.includes("admissions:manage");
  const canLeave = user?.permissions.includes("leave:review");
  const canFees =
    user?.permissions.includes("fees:collect") && user.client?.modules?.includes("fees");
  const date = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Kolkata",
  });

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title={data?.centre ? `Today at ${data.centre.name}` : "Today"}
        subtitle={date}
        actions={
          <>
            <Link href="/centre/notices">
              <Button variant="secondary" icon={<Megaphone size={16} aria-hidden="true" />}>
                Send a notice
              </Button>
            </Link>
            <Link href="/centre/timetable">
              <Button variant="secondary" icon={<CalendarDays size={16} aria-hidden="true" />}>
                Timetable
              </Button>
            </Link>
          </>
        }
      />
      {status === "loading" && !data ? (
        <div className="grid gap-4 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : status === "error" || !data ? (
        <Card>
          <RetryInline message="Couldn't load today's summary" onRetry={load} />
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {canAdmit ? (
              <Tile
                href="/centre/admissions"
                icon={Inbox}
                label="New enquiries"
                value={data.enquiries.NEW}
                note={
                  data.enquiries.dueFollowUps
                    ? `${data.enquiries.dueFollowUps} follow-up${data.enquiries.dueFollowUps === 1 ? "" : "s"} due`
                    : "No follow-ups due"
                }
                tone="warning"
              />
            ) : null}
            {canLeave ? (
              <Tile
                href="/centre/leave"
                icon={PlaneTakeoff}
                label="Leave to decide"
                value={data.pendingLeave}
                tone="warning"
              />
            ) : null}
            <Tile
              href="/centre/attendance"
              icon={AlertTriangle}
              label="Attendance concerns"
              value={data.concerns}
              note="Under 75 % or 3 absences in a row"
              tone="warning"
            />
            <Tile
              href="/centre/attendance"
              icon={ClipboardCheck}
              label="Classes not marked"
              value={data.unmarked}
              note="In the last two weeks"
              tone="warning"
            />
          </div>

          {canFees ? <FeesStrip /> : null}

          <Card>
            <h2 className="text-lg font-medium text-neutral-800 dark:text-white/90">
              Today&rsquo;s classes
            </h2>
            {data.today.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                heading="No classes today"
                body="Enjoy the quiet day."
              />
            ) : (
              <ul className="mt-2 divide-y divide-neutral-200 dark:divide-neutral-800">
                {data.today.map((s) => (
                  <SessionRow key={s.id} s={s} />
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </main>
  );
}

export default function CentreTodayPage() {
  return (
    <RequirePermission permission="batches:manage">
      <TodayContent />
    </RequirePermission>
  );
}
