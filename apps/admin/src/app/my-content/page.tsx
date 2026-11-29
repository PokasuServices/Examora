"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  BookOpenCheck,
  ChevronRight,
  HelpCircle,
  ListChecks,
  NotebookPen,
  Plus,
  Search,
  Send,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { MyContentItem, MyContentKind, MyContentPage, MyContentState } from "@examora/types";
import { Button, Input, cn } from "@examora/ui";
import { Pill, ToneIcon, timeAgo, type Tone } from "@/components/desk-ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { RetryInline } from "@/components/ui/retry-inline";
import { useDeskApi } from "@/lib/desk-api";

type Tab = MyContentKind | "review";

const TABS: { key: Tab; label: string; icon: LucideIcon; tone: Tone; create: string }[] = [
  {
    key: "question",
    label: "Questions",
    icon: HelpCircle,
    tone: "indigo",
    create: "/create/question",
  },
  {
    key: "quiz",
    label: "Quizzes & mocks",
    icon: ListChecks,
    tone: "amber",
    create: "/create/quiz",
  },
  {
    key: "assignment",
    label: "Assignments",
    icon: NotebookPen,
    tone: "violet",
    create: "/create/assignment",
  },
  { key: "review", label: "Sent to admin", icon: Send, tone: "cyan", create: "" },
];

const STATE: Record<MyContentState, { label: string; tone: Tone }> = {
  LIVE: { label: "Live", tone: "emerald" },
  DRAFT: { label: "Draft", tone: "slate" },
  IN_REVIEW: { label: "With the admin", tone: "cyan" },
  RETURNED: { label: "Sent back", tone: "rose" },
  ARCHIVED: { label: "Archived", tone: "amber" },
};

const FILTERS: Record<Tab, { value: MyContentState | ""; label: string }[]> = {
  question: [
    { value: "", label: "All" },
    { value: "LIVE", label: "Live" },
    { value: "DRAFT", label: "Drafts" },
  ],
  quiz: [
    { value: "", label: "All" },
    { value: "LIVE", label: "Live" },
    { value: "DRAFT", label: "Drafts" },
  ],
  assignment: [
    { value: "", label: "All" },
    { value: "LIVE", label: "Live" },
    { value: "DRAFT", label: "Drafts" },
  ],
  review: [
    { value: "", label: "All" },
    { value: "IN_REVIEW", label: "Waiting" },
    { value: "LIVE", label: "Approved" },
    { value: "RETURNED", label: "Sent back" },
  ],
};

function Row({ item, tab }: { item: MyContentItem; tab: Tab }) {
  const state = STATE[item.state];
  const def = TABS.find((t) => t.key === tab)!;
  return (
    <li>
      <Link
        href={item.href}
        className="group flex items-center gap-4 px-4 py-3 hover:bg-neutral-50 dark:hover:bg-white/[0.03]"
      >
        <ToneIcon tone={def.tone} icon={def.icon} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-neutral-900 dark:text-white">
            {item.title}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-neutral-500">
            <span>{item.detail}</span>
            {item.courseTitle ? <span>· {item.courseTitle}</span> : null}
            {item.batches.length ? (
              <span className="inline-flex items-center gap-1">
                · <Users size={11} aria-hidden="true" /> {item.batches.join(", ")}
              </span>
            ) : null}
            <span>· {timeAgo(item.updatedAt)}</span>
          </p>
          {item.note ? (
            <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">
              Admin: &ldquo;{item.note}&rdquo;
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {tab === "question" && item.hasExplanation === false ? (
            <Pill tone="amber">No explanation</Pill>
          ) : null}
          <Pill tone={state.tone}>{state.label}</Pill>
          <ChevronRight
            size={16}
            className="text-neutral-300 group-hover:text-neutral-500"
            aria-hidden="true"
          />
        </div>
      </Link>
    </li>
  );
}

function MyContent() {
  const api = useDeskApi();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tab = (
    TABS.some((t) => t.key === params.get("tab")) ? params.get("tab") : "question"
  ) as Tab;
  const state = (params.get("state") ?? "") as MyContentState | "";
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [data, setData] = React.useState<MyContentPage | null>(null);
  const [error, setError] = React.useState(false);

  const setParams = (next: { tab?: Tab; state?: string }) => {
    const sp = new URLSearchParams(params.toString());
    if (next.tab !== undefined) sp.set("tab", next.tab);
    if (next.state !== undefined) {
      if (next.state) sp.set("state", next.state);
      else sp.delete("state");
    }
    setPage(1);
    router.replace(`${pathname}?${sp.toString()}`, { scroll: false });
  };

  const load = React.useCallback(() => {
    setError(false);
    api
      .myContent({ kind: tab, state: state || undefined, search, page })
      .then(setData)
      .catch(() => setError(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, state, search, page]);
  React.useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const counts = data?.counts;
  const countFor = (k: Tab) =>
    !counts ? null : k === "review" ? counts.inReview : counts[k as MyContentKind];
  const current = TABS.find((t) => t.key === tab)!;

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold text-neutral-900 dark:text-white">
            My content
          </h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
            Everything you&rsquo;ve made, and what you&rsquo;ve sent to the admin.
            {counts?.drafts ? ` ${counts.drafts} drafts are not live yet.` : ""}
          </p>
        </div>
        <Link href="/create">
          <Button>
            <Plus size={15} aria-hidden="true" /> Create
          </Button>
        </Link>
      </div>

      <div role="tablist" aria-label="Kind of content" className="flex flex-wrap gap-2">
        {TABS.map((t) => {
          const active = t.key === tab;
          const n = countFor(t.key);
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setParams({ tab: t.key, state: "" })}
              className={cn(
                "flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium transition-colors",
                active
                  ? "border-primary-500 bg-primary-50 text-primary-800 dark:bg-primary-500/15 dark:text-primary-200"
                  : "border-neutral-200 bg-white text-neutral-700 hover:border-primary-300 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300",
              )}
            >
              <Icon size={16} aria-hidden="true" />
              {t.label}
              {n !== null ? (
                <span
                  className={cn(
                    "rounded-full px-1.5 text-xs tabular-nums",
                    active ? "bg-primary-600 text-white" : "bg-neutral-100 dark:bg-white/10",
                  )}
                >
                  {n}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <Card density="compact" className="min-w-0 overflow-hidden p-0">
        <div className="flex flex-wrap items-center gap-3 border-b border-neutral-100 p-3 dark:border-neutral-800">
          <div className="flex gap-1">
            {FILTERS[tab].map((f) => (
              <button
                key={f.value || "all"}
                type="button"
                onClick={() => setParams({ state: f.value })}
                aria-pressed={state === f.value}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-medium",
                  state === f.value
                    ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
                    : "text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-white/5",
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="relative ml-auto min-w-[200px] flex-1 sm:max-w-xs">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
              aria-hidden="true"
            />
            <Input
              aria-label={`Search ${current.label.toLowerCase()}`}
              placeholder="Search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="h-9 pl-9"
            />
          </div>
        </div>

        {error ? (
          <RetryInline message="Couldn't load your content" onRetry={load} />
        ) : !data ? (
          <div className="flex flex-col gap-2 p-4">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-12 animate-pulse rounded-md bg-neutral-100 dark:bg-white/5"
              />
            ))}
          </div>
        ) : data.items.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={current.icon}
              heading={
                tab === "review"
                  ? "Nothing sent to the admin"
                  : search || state
                    ? "Nothing matches"
                    : `No ${current.label.toLowerCase()} yet`
              }
              body={
                tab === "review"
                  ? "Edits to live lessons or past papers and publish requests appear here."
                  : "Make one from Create."
              }
              actionLabel={current.create ? "Create" : undefined}
              actionHref={current.create || undefined}
            />
          </div>
        ) : (
          <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {data.items.map((item) => (
              <Row key={item.id} item={item} tab={tab} />
            ))}
          </ul>
        )}

        {data && data.total > 20 ? (
          <div className="flex items-center justify-between border-t border-neutral-100 p-3 text-xs text-neutral-500 dark:border-neutral-800">
            <span>
              {(page - 1) * 20 + 1}–{Math.min(data.total, page * 20)} of {data.total}
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="ghost"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={page * 20 >= data.total}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        ) : null}
      </Card>

      <div className="flex flex-col gap-2 text-xs text-neutral-500">
        {tab === "question" ? (
          <p className="flex items-center gap-2">
            <BookOpenCheck size={14} aria-hidden="true" /> You can edit and explain questions you
            wrote. Questions by others stay usable in your quizzes.
          </p>
        ) : null}
        <p>
          Everything on your courses, by everyone:{" "}
          <Link
            href="/assessment/questions"
            className="font-medium text-primary-600 hover:underline"
          >
            Question bank
          </Link>{" "}
          ·{" "}
          <Link href="/assessment/quizzes" className="font-medium text-primary-600 hover:underline">
            All quizzes & mocks
          </Link>{" "}
          ·{" "}
          <Link href="/assignments" className="font-medium text-primary-600 hover:underline">
            All assignments
          </Link>
        </p>
      </div>
    </main>
  );
}

export default function MyContentPage() {
  return (
    <RequirePermission permission="mentor:workflow">
      <React.Suspense fallback={null}>
        <MyContent />
      </React.Suspense>
    </RequirePermission>
  );
}
