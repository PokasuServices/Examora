"use client";

import * as React from "react";
import { CalendarDays, ClipboardCheck, Megaphone, UserPlus } from "lucide-react";
import { useAuth } from "@examora/auth-client";
import type { CentreTodayView } from "@examora/types";
import { HomeBand, type BandAction } from "@examora/ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { RetryInline } from "@/components/ui/retry-inline";
import {
  Attention,
  greeting,
  HomeLinks,
  todayLabel,
  useFirstName,
  type LocalAttention,
} from "@/components/home/attention";
import {
  AdmissionsPanel,
  AttendancePanel,
  FeesPanel,
  TodayClasses,
} from "@/components/home/panels";
import { useCentreApi } from "@/lib/centre-api";

/**
 * The coordinator's home (phase 4, restyled in 1.1, ADR-0036): what needs
 * them at their centre, the key numbers as small charts, and today's
 * classes as a timeline.
 */
function TodayContent() {
  const { user } = useAuth();
  const api = useCentreApi();
  const first = useFirstName();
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

  const can = (p: string) => !!user?.permissions.includes(p as never);
  const canFees = can("fees:collect") && !!user?.client?.modules?.includes("fees");
  const ico = "h-4 w-4";
  const actions: BandAction[] = [
    {
      label: "Mark attendance",
      href: "/centre/attendance",
      icon: <ClipboardCheck className={ico} aria-hidden="true" />,
    },
    {
      label: "Timetable",
      href: "/centre/timetable",
      icon: <CalendarDays className={ico} aria-hidden="true" />,
    },
  ];
  if (can("notification:manage"))
    actions.push({
      label: "Send a notice",
      href: "/centre/notices",
      icon: <Megaphone className={ico} aria-hidden="true" />,
    });
  if (can("admissions:manage"))
    actions.push({
      label: "New admission",
      href: "/centre/admissions",
      icon: <UserPlus className={ico} aria-hidden="true" />,
    });

  // Attendance concerns come with the Today view, not the attention API.
  const extra: LocalAttention[] = data
    ? [
        {
          key: "concerns.attendance",
          tone: "WAITING",
          count: data.concerns,
          label: data.concerns === 1 ? "student to check on" : "students to check on",
          detail: "Under 75% attendance or absent 3 classes in a row",
          href: "/centre/attendance",
          action: "See who",
        },
      ]
    : [];

  const classes = data?.today.length ?? 0;
  return (
    <HomeLinks>
      <main className="flex flex-col gap-6">
        <HomeBand
          eyebrow={todayLabel()}
          title={`${greeting()}, ${first}`}
          subtitle={
            data
              ? `${data.centre ? `${data.centre.name} · ` : ""}${classes ? `${classes} ${classes === 1 ? "class" : "classes"} today` : "No classes today"}`
              : "Loading today…"
          }
          actions={actions}
        />
        <Attention extra={extra} ready={status !== "loading"} />
        <section
          aria-label="Key numbers"
          className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
        >
          <AttendancePanel />
          {canFees ? <FeesPanel /> : null}
          {can("admissions:manage") ? <AdmissionsPanel /> : null}
        </section>
        {status === "error" ? (
          <Card>
            <RetryInline message="Couldn't load today's classes" onRetry={load} />
          </Card>
        ) : data ? (
          <TodayClasses sessions={data.today} />
        ) : (
          <div className="h-48 animate-pulse rounded-2xl bg-neutral-100 dark:bg-white/5" />
        )}
      </main>
    </HomeLinks>
  );
}

export default function CentreTodayPage() {
  return (
    <RequirePermission permission="batches:manage">
      <TodayContent />
    </RequirePermission>
  );
}
