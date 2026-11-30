"use client";

import * as React from "react";
import Link from "next/link";
import { MessagesSquare } from "lucide-react";
import { useAuth } from "@examora/auth-client";
import type { FamilyInbox } from "@examora/types";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { Skeleton } from "@/components/ui/skeleton";

const familyWhen = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });

const FILTERS = [
  ["OPEN", "Open"],
  ["CLOSED", "Closed"],
  ["ALL", "All"],
] as const;

/** Parents' messages about their children (phase 11, ADR-0034). */
function InboxContent() {
  const { request } = useAuth();
  const [filter, setFilter] = React.useState<(typeof FILTERS)[number][0]>("OPEN");
  const [data, setData] = React.useState<FamilyInbox | null>(null);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const load = React.useCallback(() => {
    setStatus("loading");
    request<FamilyInbox>(`/family-messages?status=${filter}`, { method: "GET" })
      .then((d) => {
        setData(d);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
  }, [request, filter]);
  React.useEffect(() => load(), [load]);

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Family messages"
        subtitle="Parents writing about their child. Mentors see their own students'; coordinators see the whole centre's."
      />
      <div className="flex gap-1" role="tablist" aria-label="Show">
        {FILTERS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={filter === key}
            onClick={() => setFilter(key)}
            className={
              filter === key
                ? "rounded-full bg-primary-600 px-3 py-1.5 text-sm font-medium text-white"
                : "rounded-full px-3 py-1.5 text-sm font-medium text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-white/5"
            }
          >
            {label}
            {key === "OPEN" && data?.unread && filter === "OPEN" ? ` (${data.unread} new)` : ""}
          </button>
        ))}
      </div>
      <Card>
        {status === "loading" ? (
          <Skeleton className="h-40 w-full" />
        ) : status === "error" || !data ? (
          <RetryInline message="Couldn't load messages" onRetry={load} />
        ) : data.threads.length === 0 ? (
          <EmptyState
            icon={MessagesSquare}
            tone="success"
            heading={filter === "OPEN" ? "Nothing waiting" : "No conversations"}
            body="Parents write from their child's page on the website. New messages appear here."
          />
        ) : (
          <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {data.threads.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/family-messages/${t.id}`}
                  className="flex items-start justify-between gap-3 py-3 hover:bg-neutral-50 dark:hover:bg-white/5"
                >
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      {t.unread ? (
                        <span
                          className="size-2 shrink-0 rounded-full bg-primary-600"
                          aria-label="New from the parent"
                        />
                      ) : null}
                      <span
                        className={
                          t.unread
                            ? "truncate font-semibold text-neutral-900 dark:text-white"
                            : "truncate font-medium text-neutral-800 dark:text-white/90"
                        }
                      >
                        {t.subject}
                      </span>
                    </span>
                    <span className="block text-xs text-neutral-500 dark:text-neutral-400">
                      {t.parent.name} about {t.student.name} · {t.instituteName}
                    </span>
                    <span className="block truncate text-sm text-neutral-600 dark:text-neutral-400">
                      {t.lastAuthorName ? `${t.lastAuthorName}: ` : ""}
                      {t.preview}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-xs text-neutral-500">
                    {familyWhen(t.lastMessageAt)}
                    {t.status === "CLOSED" ? (
                      <span className="mt-1 block">
                        <Chip tone="neutral">Closed</Chip>
                      </span>
                    ) : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </main>
  );
}

export default function FamilyMessagesPage() {
  return (
    <RequirePermission permission="family:reply">
      <InboxContent />
    </RequirePermission>
  );
}
