"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  Building2,
  CalendarClock,
  CalendarX2,
  ClipboardCheck,
  Flag,
  HelpCircle,
  Inbox,
  IndianRupee,
  MessageSquare,
  PenLine,
  PlaneTakeoff,
  RotateCcw,
  Trash2,
  Users,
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

/** The icon for each attention key (by its prefix). */
const ICONS: Record<string, LucideIcon> = {
  "fees.": IndianRupee,
  "attendance.": CalendarX2,
  "leave.": PlaneTakeoff,
  "admissions.": Inbox,
  "family.": MessageSquare,
  "deletions.": Trash2,
  "community.": Flag,
  "ptm.": CalendarClock,
  "licence.": Building2,
  "reviews.": PenLine,
  "doubts.": HelpCircle,
  "returned.": RotateCcw,
  "concerns.": AlertTriangle,
  "students.": Users,
  "classes.": ClipboardCheck,
  "clients.": Building2,
};

export function iconFor(key: string): LucideIcon {
  const hit = Object.keys(ICONS).find((p) => key.startsWith(p));
  return hit ? ICONS[hit]! : Bell;
}

/** Rupees as "₹48,500", or "₹1.2L" for big amounts so cards stay compact. */
export function shortRupees(n: number): string {
  if (n >= 10_00_000) return `₹${(n / 1_00_000).toFixed(n >= 1_00_00_000 ? 0 : 1)}L`;
  return formatRupees(n);
}

export type LocalAttention = Omit<AttentionItem, "amount" | "detail" | "module"> & {
  amount?: number | null;
  detail?: string | null;
};

export function toCard(i: LocalAttention): AttentionCardData {
  const Icon = iconFor(i.key);
  return {
    key: i.key,
    tone: i.tone as DashTone,
    value: i.amount ? shortRupees(i.amount) : i.count.toLocaleString("en-IN"),
    label: i.label,
    detail: i.detail ?? null,
    href: i.href,
    action: i.action,
    icon: <Icon aria-hidden="true" />,
  };
}

/** next/link for the dashboard kit. */
export function HomeLinks({ children }: { children: React.ReactNode }) {
  return <DashboardLinkProvider link={Link}>{children}</DashboardLinkProvider>;
}

/**
 * The signed-in person's "Needs your attention" strip: the API's items plus
 * any the page already knows (e.g. a mentor's reviews from their Today view).
 */
export function Attention({
  extra = [],
  ready = true,
  max,
}: {
  extra?: LocalAttention[];
  /** False while the page is still loading what `extra` comes from. */
  ready?: boolean;
  max?: number;
}) {
  const api = useHomeApi();
  const [items, setItems] = React.useState<AttentionItem[] | null>(null);

  React.useEffect(() => {
    let live = true;
    api
      .attention()
      .then((v) => live && setItems(v.items))
      .catch(() => live && setItems([]));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const all = React.useMemo(() => {
    const keys = new Set((items ?? []).map((i) => i.key));
    return sortAttention([
      ...(items ?? []),
      ...extra.filter((e) => e.count > 0 && !keys.has(e.key)),
    ] as LocalAttention[]).map(toCard);
  }, [items, extra]);

  return <AttentionStrip items={all} loading={items === null || !ready} max={max} />;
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

/** The signed-in person's first name. */
export function useFirstName(): string {
  const { user } = useAuth();
  return user?.firstName?.trim() || user?.email.split("@")[0] || "there";
}
