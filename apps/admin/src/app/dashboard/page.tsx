"use client";

import { CalendarDays, IndianRupee, Mail, Megaphone, UserPlus } from "lucide-react";
import { useAuth } from "@examora/auth-client";
import type { BandAction } from "@examora/ui";
import { HomeBand } from "@examora/ui";
import { DashboardHub } from "@/components/dashboard-hub";
import { RequirePermission } from "@/components/require-permission";
import {
  Attention,
  greeting,
  HomeLinks,
  todayLabel,
  useFirstName,
} from "@/components/home/attention";
import {
  AdmissionsPanel,
  AttendancePanel,
  FeesPanel,
  LicencePanel,
  TodayClassesPanel,
} from "@/components/home/panels";
import { runsOrganisation } from "@/lib/organisation-api";

/**
 * The institute admin's home (1.1, ADR-0036): what needs them across every
 * licensed module, the key numbers as small charts, today's classes, and
 * every tool below.
 */
function AdminHome() {
  const { user } = useAuth();
  const first = useFirstName();
  const can = (p: string) => !!user?.permissions.includes(p as never);
  const has = (m: string) => !user?.client || !!user.client.modules?.includes(m as never);
  const ico = "h-4 w-4";

  const actions: BandAction[] = [];
  if (can("admissions:manage"))
    actions.push({
      label: "New admission",
      href: "/centre/admissions",
      icon: <UserPlus className={ico} aria-hidden="true" />,
    });
  if (can("fees:collect") && has("fees"))
    actions.push({
      label: "Collect fees",
      href: "/fees/accounts",
      icon: <IndianRupee className={ico} aria-hidden="true" />,
    });
  if (can("notification:manage"))
    actions.push({
      label: "Send a notice",
      href: "/centre/notices",
      icon: <Megaphone className={ico} aria-hidden="true" />,
    });
  if (can("parents:manage") && has("parents"))
    actions.push({
      label: "Invite parents",
      href: "/centre/parents",
      icon: <Mail className={ico} aria-hidden="true" />,
    });
  if (actions.length < 4 && can("batches:manage"))
    actions.push({
      label: "Timetable",
      href: "/centre/timetable",
      icon: <CalendarDays className={ico} aria-hidden="true" />,
    });

  const where = [user?.client?.name, user?.institute?.name].filter(Boolean).join(" · ");
  const panels = [
    can("fees:collect") && has("fees") ? <FeesPanel key="fees" /> : null,
    can("batches:manage") ? <AttendancePanel key="att" /> : null,
    can("admissions:manage") ? <AdmissionsPanel key="adm" /> : null,
    runsOrganisation(user) ? <LicencePanel key="lic" /> : null,
  ].filter(Boolean);

  return (
    <HomeLinks>
      <main className="flex flex-col gap-6">
        <HomeBand
          eyebrow={todayLabel()}
          title={`${greeting()}, ${first}`}
          subtitle={where || "Here is what needs you today."}
          actions={actions}
        />
        <Attention />
        {panels.length ? (
          <section
            aria-label="Key numbers"
            className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-4"
          >
            {panels}
          </section>
        ) : null}
        {can("batches:manage") ? <TodayClassesPanel /> : null}
        <section aria-labelledby="all-tools" className="flex flex-col gap-3">
          <h2
            id="all-tools"
            className="font-heading text-lg font-bold text-neutral-800 dark:text-white/90"
          >
            All tools
          </h2>
          <DashboardHub />
        </section>
      </main>
    </HomeLinks>
  );
}

export default function AdminDashboardPage() {
  return (
    <RequirePermission permission="analytics:admin">
      <AdminHome />
    </RequirePermission>
  );
}
