"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  IndianRupee,
  NotebookPen,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@examora/auth-client";
import { formatRupees, sortAttention, type AttentionItem } from "@examora/types";
import {
  AttentionStrip,
  DashboardLinkProvider,
  type AttentionCardData,
  type DashTone,
} from "@examora/ui";
import { useHomeApi } from "@/lib/home-api";

const ICONS: Record<string, LucideIcon> = {
  "daily-quiz.": Zap,
  "assignments.": NotebookPen,
  "fees.": IndianRupee,
  "ptm.": CalendarClock,
  "child.fees": IndianRupee,
  "child.absent": AlertTriangle,
  "child.ptm": CalendarClock,
};

function iconFor(key: string): LucideIcon {
  const hit = Object.keys(ICONS).find((p) => key.startsWith(p));
  return hit ? ICONS[hit]! : Bell;
}

export type LocalAttention = Omit<AttentionItem, "amount" | "detail" | "module"> & {
  amount?: number | null;
  detail?: string | null;
  word?: string;
  /** Shown instead of the count, e.g. a date. */
  value?: string;
};

export function toCard(i: LocalAttention): AttentionCardData {
  const Icon = iconFor(i.key);
  return {
    key: i.key,
    tone: i.tone as DashTone,
    value: i.value ?? (i.amount ? formatRupees(i.amount) : i.count.toLocaleString("en-IN")),
    label: i.label,
    detail: i.detail ?? null,
    href: i.href,
    action: i.action,
    icon: <Icon aria-hidden="true" />,
    word: i.word,
  };
}

/** next/link for the dashboard kit. */
export function HomeLinks({ children }: { children: React.ReactNode }) {
  return <DashboardLinkProvider link={Link}>{children}</DashboardLinkProvider>;
}

/**
 * A student's "Today's focus": today's quiz, assignments due, fees and
 * meetings, from the attention API. Staff who open this site see nothing
 * here: their items link into the staff app and show on its home instead.
 */
export function StudentAttention() {
  const { user } = useAuth();
  const api = useHomeApi();
  const student = !!user?.roles.includes("STUDENT");
  const [items, setItems] = React.useState<AttentionItem[] | null>(null);

  React.useEffect(() => {
    if (!student) return;
    let live = true;
    api
      .attention()
      .then((v) => live && setItems(v.items))
      .catch(() => live && setItems([]));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student]);

  if (!student) return null;
  const cards = sortAttention(items ?? []).map(toCard);
  return (
    <AttentionStrip
      title="Today's focus"
      items={cards}
      loading={items === null}
      allClear="You're all caught up — nothing is due. A great time to practise!"
    />
  );
}

/** "Good morning" etc. in India time. */
export function greeting(): string {
  const h = new Date(Date.now() + 330 * 60_000).getUTCHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export function todayLabel(): string {
  return new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Kolkata",
  });
}
