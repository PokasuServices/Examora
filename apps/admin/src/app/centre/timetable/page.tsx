"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { ApiError } from "@examora/auth-client";
import type { CohortView, TimetableSession, TimetableView } from "@examora/types";
import { Button, FieldError, ModalDefault, cn } from "@examora/ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { SelectField } from "@/components/ui/select-field";
import { Skeleton } from "@/components/ui/skeleton";
import { TextField } from "@/components/platform/platform-ui";
import { addDaysIso, dayLabel, mondayOf, todayIso, useCentreApi } from "@/lib/centre-api";
import { useStudentAdminApi } from "@/lib/student-admin-api";

const message = (err: unknown, fallback: string) =>
  err instanceof ApiError ? err.message : fallback;

function SessionCard({ s, onOpen }: { s: TimetableSession; onOpen: () => void }) {
  const marked = s.marked > 0;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "w-full rounded-md border p-2 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500",
        s.cancelled
          ? "border-neutral-200 bg-neutral-50 text-neutral-400 line-through dark:border-neutral-800 dark:bg-white/[0.02]"
          : "border-primary-200 bg-primary-50/70 hover:bg-primary-50 dark:border-primary-500/30 dark:bg-primary-500/10",
      )}
    >
      <span className="block font-semibold tabular-nums text-neutral-800 dark:text-white/90">
        {s.start}–{s.end}
      </span>
      <span className="block truncate font-medium text-neutral-700 dark:text-neutral-200">
        {s.cohort.name}
      </span>
      <span className="block truncate text-neutral-500 dark:text-neutral-400">
        {s.cover
          ? `Cover: ${s.cover.name}`
          : s.mentors.map((m) => m.name).join(", ") || "No mentor"}
      </span>
      <span className="mt-1 flex flex-wrap gap-1 no-underline">
        {s.cancelled ? <span className="text-danger-600">Cancelled</span> : null}
        {!s.cancelled && marked ? (
          <span className="text-success-700 dark:text-success-400">
            ✓ {s.marked}/{s.students}
          </span>
        ) : null}
        {s.onLeave > 0 ? (
          <span className="text-accent-700 dark:text-accent-300">{s.onLeave} on leave</span>
        ) : null}
      </span>
    </button>
  );
}

function TimetableContent() {
  const api = useCentreApi();
  const studentApi = useStudentAdminApi();
  const [monday, setMonday] = React.useState(mondayOf(todayIso()));
  const [cohortId, setCohortId] = React.useState("");
  const [data, setData] = React.useState<TimetableView | null>(null);
  const [batches, setBatches] = React.useState<CohortView[]>([]);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const [open, setOpen] = React.useState<TimetableSession | null>(null);
  const [cover, setCover] = React.useState("");
  const [topic, setTopic] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [adding, setAdding] = React.useState(false);
  const [extra, setExtra] = React.useState({
    cohortId: "",
    date: todayIso(),
    start: "17:00",
    end: "18:30",
    topic: "",
  });

  const sunday = addDaysIso(monday, 6);
  const load = React.useCallback(() => {
    setStatus((s) => (s === "ready" ? s : "loading"));
    api
      .timetable(monday, sunday, cohortId || undefined)
      .then((d) => {
        setData(d);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monday, sunday, cohortId]);

  React.useEffect(() => load(), [load]);
  React.useEffect(() => {
    studentApi
      .cohorts()
      .then((b) => setBatches(b.filter((x) => x.isActive)))
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openSession(s: TimetableSession) {
    setOpen(s);
    setCover(s.cover?.id ?? "");
    setTopic(s.topic ?? "");
    setError(null);
  }

  async function apply(change: {
    cancelled?: boolean;
    coverMentorId?: string | null;
    topic?: string | null;
  }) {
    if (!open) return;
    setBusy(true);
    setError(null);
    try {
      const next = await api.changeSession(open.id, change);
      setOpen(next);
      load();
    } catch (err) {
      setError(message(err, "Couldn't change the class"));
    } finally {
      setBusy(false);
    }
  }

  async function addExtra(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.addClass({ ...extra, topic: extra.topic || undefined });
      setAdding(false);
      load();
    } catch (err) {
      setError(message(err, "Couldn't add the class"));
    } finally {
      setBusy(false);
    }
  }

  const days = Array.from({ length: 7 }, (_, i) => addDaysIso(monday, i));
  const today = todayIso();

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Timetable"
        subtitle="Every batch's classes this week. Open a class to cancel it, bring it back, or give it a cover mentor."
        actions={
          <Button
            icon={<Plus size={16} aria-hidden="true" />}
            onClick={() => {
              setAdding(true);
              setError(null);
              setExtra((x) => ({ ...x, cohortId: x.cohortId || batches[0]?.id || "" }));
            }}
          >
            Add a class
          </Button>
        }
      />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="xs"
            aria-label="Previous week"
            onClick={() => setMonday(addDaysIso(monday, -7))}
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </Button>
          <Button variant="secondary" size="xs" onClick={() => setMonday(mondayOf(todayIso()))}>
            This week
          </Button>
          <Button
            variant="secondary"
            size="xs"
            aria-label="Next week"
            onClick={() => setMonday(addDaysIso(monday, 7))}
          >
            <ChevronRight size={16} aria-hidden="true" />
          </Button>
          <span className="ml-2 text-sm font-medium text-neutral-700 dark:text-neutral-300">
            {dayLabel(monday, { weekday: undefined })} –{" "}
            {dayLabel(sunday, { weekday: undefined, year: "numeric" })}
          </span>
        </div>
        <div className="w-64">
          <SelectField
            id="tt-batch"
            label="Batch"
            value={cohortId}
            options={[
              { value: "", label: "All batches" },
              ...batches.map((b) => ({ value: b.id, label: b.name })),
            ]}
            onChange={setCohortId}
          />
        </div>
      </div>

      {status === "loading" && !data ? (
        <Skeleton className="h-96 w-full" />
      ) : status === "error" || !data ? (
        <Card>
          <RetryInline message="Couldn't load the timetable" onRetry={load} />
        </Card>
      ) : (
        // Phones: one day under another. Wider screens: the week side by side.
        <div className="contain-layout md:overflow-x-auto">
          <div className="grid grid-cols-1 gap-2 md:min-w-[980px] md:grid-cols-7">
            {days.map((d) => {
              const list = data.sessions.filter((s) => s.date === d);
              return (
                <div
                  key={d}
                  className={cn(
                    "rounded-card border p-2 md:min-h-[12rem]",
                    d === today
                      ? "border-primary-400 bg-white dark:border-primary-500/60 dark:bg-neutral-900"
                      : "border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900",
                  )}
                >
                  <p
                    className={cn(
                      "mb-2 text-xs font-semibold uppercase tracking-wide",
                      d === today
                        ? "text-primary-700 dark:text-primary-300"
                        : "text-neutral-500 dark:text-neutral-400",
                    )}
                  >
                    {dayLabel(d)}
                    {d === today ? " · today" : ""}
                  </p>
                  <div className="flex flex-col gap-2">
                    {list.length === 0 ? (
                      <p className="text-xs text-neutral-400">No classes</p>
                    ) : (
                      list.map((s) => (
                        <SessionCard key={s.id} s={s} onOpen={() => openSession(s)} />
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <ModalDefault
        open={open !== null}
        onClose={() => setOpen(null)}
        title={open ? open.cohort.name : ""}
      >
        {open ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              {dayLabel(open.date, { weekday: "long" })}, {open.start}–{open.end}
              {open.mode === "ONLINE" ? " · online" : ""} · {open.students} students
              {open.onLeave ? ` · ${open.onLeave} on approved leave` : ""}
            </p>
            {open.cancelled ? <Chip tone="danger">Cancelled</Chip> : null}
            <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <SelectField
                id="tt-cover"
                label="Cover mentor for this class"
                value={cover}
                options={[
                  {
                    value: "",
                    label: `— the batch's own mentor${open.mentors.length ? ` (${open.mentors.map((m) => m.name).join(", ")})` : ""} —`,
                  },
                  ...(data?.mentors ?? [])
                    .filter((m) => !open.mentors.some((x) => x.id === m.id))
                    .map((m) => ({ value: m.id, label: m.name })),
                ]}
                onChange={setCover}
              />
              <Button
                variant="secondary"
                loading={busy}
                disabled={(cover || null) === (open.cover?.id ?? null)}
                onClick={() => void apply({ coverMentorId: cover || null })}
              >
                Save cover
              </Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <TextField id="tt-topic" label="Topic" value={topic} onChange={setTopic} />
              <Button
                variant="secondary"
                loading={busy}
                disabled={topic === (open.topic ?? "")}
                onClick={() => void apply({ topic: topic || null })}
              >
                Save topic
              </Button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-200 pt-4 dark:border-neutral-800">
              <Link
                href={`/attendance?cohortId=${open.cohort.id}`}
                className="text-sm font-medium text-primary-600 hover:underline dark:text-primary-400"
              >
                Mark attendance →
              </Link>
              <div className="flex items-center gap-3">
                <FieldError>{error}</FieldError>
                <Button
                  variant={open.cancelled ? "success" : "dangernormal"}
                  loading={busy}
                  onClick={() => void apply({ cancelled: !open.cancelled })}
                >
                  {open.cancelled ? "Bring the class back" : "Cancel this class"}
                </Button>
              </div>
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Students are told when a class is cancelled or back on; a cover mentor is told
              they&rsquo;re covering and sees the batch until that day.
            </p>
          </div>
        ) : null}
      </ModalDefault>

      <ModalDefault open={adding} onClose={() => setAdding(false)} title="Add a class">
        <form onSubmit={addExtra} className="flex flex-col gap-4">
          <SelectField
            id="x-batch"
            label="Batch"
            value={extra.cohortId}
            options={batches.map((b) => ({ value: b.id, label: b.name }))}
            onChange={(cohortId) => setExtra((x) => ({ ...x, cohortId }))}
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <TextField
              id="x-date"
              label="Date"
              type="date"
              value={extra.date}
              onChange={(date) => setExtra((x) => ({ ...x, date }))}
              required
            />
            <TextField
              id="x-start"
              label="Starts"
              type="time"
              value={extra.start}
              onChange={(start) => setExtra((x) => ({ ...x, start }))}
              required
            />
            <TextField
              id="x-end"
              label="Ends"
              type="time"
              value={extra.end}
              onChange={(end) => setExtra((x) => ({ ...x, end }))}
              required
            />
          </div>
          <TextField
            id="x-topic"
            label="Topic (optional)"
            value={extra.topic}
            onChange={(t) => setExtra((x) => ({ ...x, topic: t }))}
          />
          <div className="flex flex-wrap items-center justify-end gap-3">
            <FieldError>{error}</FieldError>
            <Button type="button" variant="ghost" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy} disabled={!extra.cohortId}>
              Add class
            </Button>
          </div>
        </form>
      </ModalDefault>
    </main>
  );
}

export default function TimetablePage() {
  return (
    <RequirePermission permission="batches:manage">
      <TimetableContent />
    </RequirePermission>
  );
}
