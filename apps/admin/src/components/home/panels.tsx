"use client";

import * as React from "react";
import { GraduationCap, UserCog } from "lucide-react";
import type {
  CentreAttendanceView,
  EnquiryCounts,
  FeeOverview,
  OrganisationView,
  TimetableSession,
} from "@examora/types";
import {
  DashPanel,
  MiniBars,
  PanelBadge,
  PanelLink,
  Ring,
  SplitBar,
  TimelineRow,
  UsageBar,
  type DashTone,
} from "@examora/ui";
import { useCentreApi } from "@/lib/centre-api";
import { useFeesApi } from "@/lib/fees-api";
import { useOrganisationApi } from "@/lib/organisation-api";
import { shortRupees } from "./attention";

/** Loads once; null while loading, "error" when it failed. */
function useOnce<T>(load: () => Promise<T>): T | null | "error" {
  const [v, setV] = React.useState<T | null | "error">(null);
  React.useEffect(() => {
    let live = true;
    load()
      .then((x) => live && setV(x))
      .catch(() => live && setV("error"));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return v;
}

function PanelSkeleton() {
  return <div className="h-56 animate-pulse rounded-2xl bg-neutral-100 dark:bg-white/5" />;
}

function PanelError({ title }: { title: string }) {
  return (
    <DashPanel title={title}>
      <p className="text-sm text-neutral-500 dark:text-neutral-400">Couldn&rsquo;t load this.</p>
    </DashPanel>
  );
}

// -------------------------------------------------------------------- fees

export function FeesPanel() {
  const api = useFeesApi();
  const o = useOnce<FeeOverview>(() => api.overview());
  if (o === null) return <PanelSkeleton />;
  if (o === "error") return <PanelError title="Fees" />;
  const later = Math.max(0, o.outstanding - o.overdue - o.dueNext7Days);
  const onTime = o.outstanding
    ? Math.round(((o.outstanding - o.overdue) / o.outstanding) * 100)
    : 100;
  const month = new Date().toLocaleDateString("en-IN", { month: "long", timeZone: "Asia/Kolkata" });
  return (
    <DashPanel title="Fees" badge={<PanelLink href="/fees">Open fees</PanelLink>}>
      <div className="flex items-center gap-4">
        <Ring
          percent={onTime}
          label={`${onTime}% of what is owed is not overdue`}
          tone={onTime < 85 ? "WAITING" : undefined}
        />
        <div className="flex min-w-0 flex-col">
          <span className="font-heading text-2xl font-extrabold tabular-nums text-neutral-800 dark:text-white">
            {shortRupees(o.collectedThisMonth)}
          </span>
          <span className="text-sm text-neutral-500 dark:text-neutral-400">
            collected in {month}
          </span>
          <span className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            {shortRupees(o.collectedToday)} today · ring: dues not yet late
          </span>
        </div>
      </div>
      <SplitBar
        label={`Still owed: ${shortRupees(o.overdue)} overdue, ${shortRupees(o.dueNext7Days)} due this week, ${shortRupees(later)} later`}
        parts={[
          { label: `Overdue ${shortRupees(o.overdue)}`, value: o.overdue, className: "bg-red-600" },
          {
            label: `This week ${shortRupees(o.dueNext7Days)}`,
            value: o.dueNext7Days,
            className: "bg-amber-500",
          },
          {
            label: `Later ${shortRupees(later)}`,
            value: later,
            className: "bg-primary-300 dark:bg-primary-500/50",
          },
        ]}
      />
    </DashPanel>
  );
}

// -------------------------------------------------------------- attendance

export function AttendancePanel() {
  const api = useCentreApi();
  const a = useOnce<CentreAttendanceView>(() => api.attendance());
  if (a === null) return <PanelSkeleton />;
  if (a === "error") return <PanelError title="Attendance" />;
  const batches = a.batches
    .filter((b) => b.rate !== null)
    .slice(0, 7)
    .map((b) => ({ label: b.name.split(/[–|]/)[0]!.trim(), value: b.rate ?? 0 }));
  const low = a.overallRate !== null && a.overallRate < 75;
  return (
    <DashPanel title="Attendance" badge={<PanelBadge>Last 30 days</PanelBadge>}>
      <div className="flex items-center gap-4">
        <Ring
          percent={a.overallRate}
          label={`Attendance ${a.overallRate ?? "not available"}% over 30 days`}
          tone={low ? "URGENT" : undefined}
        />
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-semibold text-neutral-800 dark:text-white/90">
            {a.concerns.length
              ? `${a.concerns.length} student${a.concerns.length === 1 ? "" : "s"} to watch`
              : "Nobody to worry about"}
          </span>
          <span className="text-xs text-neutral-500 dark:text-neutral-400">
            Under 75% or absent 3 classes in a row
          </span>
          <PanelLink href="/centre/attendance">See attendance</PanelLink>
        </div>
      </div>
      {batches.length > 1 ? (
        <MiniBars
          label={`Attendance by batch: ${batches.map((b) => `${b.label} ${b.value}%`).join(", ")}`}
          bars={batches.map((b) => ({ ...b, alert: b.value < 75 }))}
        />
      ) : null}
    </DashPanel>
  );
}

// -------------------------------------------------------------- admissions

const FUNNEL: { key: keyof EnquiryCounts; label: string }[] = [
  { key: "NEW", label: "New" },
  { key: "CONTACTED", label: "Contacted" },
  { key: "VISITED", label: "Visited" },
  { key: "ADMITTED", label: "Admitted" },
];

export function AdmissionsPanel() {
  const api = useCentreApi();
  const c = useOnce<EnquiryCounts>(() => api.enquiryCounts());
  if (c === null) return <PanelSkeleton />;
  if (c === "error") return <PanelError title="Admissions" />;
  const max = Math.max(1, ...FUNNEL.map((f) => c[f.key]));
  return (
    <DashPanel
      title="Admissions"
      badge={
        c.dueFollowUps ? (
          <PanelBadge tone="WAITING">{c.dueFollowUps} follow-ups due</PanelBadge>
        ) : (
          <PanelLink href="/centre/admissions">Open</PanelLink>
        )
      }
    >
      <ul className="flex flex-col gap-2.5" aria-label="Enquiries by stage">
        {FUNNEL.map((f, i) => (
          <li key={f.key} className="flex items-center gap-3 text-sm">
            <span className="w-20 shrink-0 text-neutral-600 dark:text-neutral-300">{f.label}</span>
            <span className="h-6 flex-1 overflow-hidden rounded-md bg-neutral-100 dark:bg-white/5">
              <span
                className={
                  i === FUNNEL.length - 1
                    ? "block h-full rounded-md bg-emerald-500"
                    : "block h-full rounded-md bg-primary-500/80"
                }
                style={{ width: `${Math.max(c[f.key] ? 6 : 0, (c[f.key] / max) * 100)}%` }}
              />
            </span>
            <b className="w-8 shrink-0 text-right tabular-nums text-neutral-800 dark:text-white">
              {c[f.key]}
            </b>
          </li>
        ))}
      </ul>
    </DashPanel>
  );
}

// ----------------------------------------------------------------- licence

export function LicencePanel() {
  const api = useOrganisationApi();
  const o = useOnce<OrganisationView>(() => api.view());
  if (o === null) return <PanelSkeleton />;
  if (o === "error") return <PanelError title="Your licence" />;
  const centres = o.centres.filter((c) => c.isActive);
  const students = centres.reduce((n, c) => n + c.students, 0);
  const staff = centres.reduce((n, c) => n + c.staff, 0);
  const per = (n: number | null) => (n === null ? null : n * Math.max(1, centres.length));
  const ends = o.licence.endsAt
    ? new Date(o.licence.endsAt).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : null;
  return (
    <DashPanel
      title="Your licence"
      badge={o.licence.planName ? <PanelBadge>{o.licence.planName}</PanelBadge> : null}
    >
      <UsageBar
        icon={<GraduationCap aria-hidden="true" />}
        label="Students"
        used={students}
        of={per(o.licence.limits.studentsPerInstitute)}
        note="Almost full — ask Examora to raise the limit."
      />
      <UsageBar
        icon={<UserCog aria-hidden="true" />}
        label="Staff"
        used={staff}
        of={per(o.licence.limits.staffPerInstitute)}
        note="Almost full — ask Examora to raise the limit."
      />
      <p className="text-xs text-neutral-500 dark:text-neutral-400">
        {centres.length} centre{centres.length === 1 ? "" : "s"}
        {ends ? ` · renews by ${ends}` : ""}
      </p>
    </DashPanel>
  );
}

// ------------------------------------------------------------ today's classes

function minutes(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

function sessionState(
  s: TimetableSession,
  now: number,
): { tone: DashTone; text: string; late: boolean } {
  if (s.cancelled) return { tone: "DONE", text: "Cancelled", late: false };
  if (s.marked > 0)
    return { tone: "DONE", text: `Marked · ${s.marked} of ${s.students}`, late: false };
  if (minutes(s.end) <= now) return { tone: "URGENT", text: "Not marked", late: true };
  if (minutes(s.start) <= now) return { tone: "WAITING", text: "On now", late: false };
  return { tone: "UPCOMING", text: `Starts ${s.start}`, late: false };
}

export function TodayClasses({
  sessions,
  href = "/centre/timetable",
}: {
  sessions: TimetableSession[];
  href?: string;
}) {
  const ist = new Date(Date.now() + 330 * 60_000);
  const now = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  return (
    <DashPanel title="Today's classes" badge={<PanelLink href={href}>Full timetable</PanelLink>}>
      {sessions.length === 0 ? (
        <p className="text-sm text-neutral-500 dark:text-neutral-400">No classes today.</p>
      ) : (
        <ol className="-mt-2">
          {sessions.map((s, i) => {
            const st = sessionState(s, now);
            const who = (s.cover ? [s.cover] : s.mentors).map((m) => m.name).join(", ");
            return (
              <TimelineRow
                key={s.id}
                time={s.start}
                title={s.topic ? `${s.cohort.name} · ${s.topic}` : s.cohort.name}
                meta={[who, `${s.students} students`, s.onLeave ? `${s.onLeave} on leave` : ""]
                  .filter(Boolean)
                  .join(" · ")}
                tone={st.tone}
                status={st.text}
                action={
                  st.late ? { label: "Mark now", href: `/attendance?session=${s.id}` } : undefined
                }
                last={i === sessions.length - 1}
              />
            );
          })}
        </ol>
      )}
    </DashPanel>
  );
}

export function TodayClassesPanel() {
  const api = useCentreApi();
  const t = useOnce(() => api.today());
  if (t === null) return <PanelSkeleton />;
  if (t === "error") return <PanelError title="Today's classes" />;
  return <TodayClasses sessions={t.today} />;
}
