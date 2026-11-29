"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CalendarCheck,
  ClipboardCheck,
  Flag,
  GraduationCap,
  HelpCircle,
  LineChart,
  Megaphone,
  MessagesSquare,
  FileText,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@examora/auth-client";
import { cn } from "@examora/ui";
import { usesMentorDesk } from "@/lib/staff-home";

type Tab = { label: string; href: string; icon: LucideIcon };

/**
 * A mentor's sidebar has one entry per job; the screens that belong to that
 * job are tabs on top of each of them.
 */
const SETS = {
  batches: [
    { label: "Batch details", href: "/cohorts", icon: GraduationCap },
    { label: "Attendance", href: "/attendance", icon: CalendarCheck },
    { label: "Notices", href: "/announcements", icon: Megaphone },
  ],
  students: [
    { label: "Progress", href: "/students", icon: LineChart },
    { label: "Reports", href: "/student-reports", icon: FileText },
    { label: "Shout-outs", href: "/shoutouts", icon: Sparkles },
    { label: "Analytics", href: "/mentor-analytics", icon: BarChart3 },
  ],
  review: [
    { label: "To mark", href: "/reviews", icon: ClipboardCheck },
    { label: "Doubts", href: "/doubts", icon: HelpCircle },
    { label: "Flagged questions", href: "/assessment/reports", icon: Flag },
    { label: "Community", href: "/community/moderation", icon: MessagesSquare },
  ],
} satisfies Record<string, Tab[]>;

export type DeskTabSet = keyof typeof SETS;

export function DeskTabs({ set }: { set: DeskTabSet }) {
  const pathname = usePathname() ?? "";
  const { user } = useAuth();
  if (!usesMentorDesk(user?.permissions)) return null;
  const tabs: Tab[] = SETS[set];
  return (
    <nav aria-label="Sections" className="-mt-1 mb-6 overflow-x-auto">
      <ul className="flex w-max gap-1 rounded-xl border border-neutral-200 bg-white p-1 dark:border-neutral-800 dark:bg-neutral-900">
        {tabs.map((t) => {
          const active = pathname === t.href || pathname.startsWith(`${t.href}/`);
          const Icon = t.icon;
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary-600 text-white shadow-sm"
                    : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-300 dark:hover:bg-white/5 dark:hover:text-white",
                )}
              >
                <Icon size={15} aria-hidden="true" />
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Route-layout helper: tabs above the page. */
export function DeskTabsLayout({ set, children }: { set: DeskTabSet; children: React.ReactNode }) {
  return (
    <>
      <DeskTabs set={set} />
      {children}
    </>
  );
}
