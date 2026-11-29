"use client";

import * as React from "react";
import Link from "next/link";
import { Phone, Users } from "lucide-react";
import type { PtmMeetingView, PtmOutcome } from "@examora/types";
import { Button, FieldError } from "@examora/ui";
import { ptmError } from "@/components/ptm-event-form";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { Skeleton } from "@/components/ui/skeleton";
import { ptmDay, usePtmApi } from "@/lib/ptm-api";

function Meeting({ m, onSaved }: { m: PtmMeetingView; onSaved: () => void }) {
  const api = usePtmApi();
  const started = new Date(m.startsAt).getTime() <= Date.now();
  const [outcome, setOutcome] = React.useState<PtmOutcome | null>(m.outcome);
  const [notes, setNotes] = React.useState(m.notes ?? "");
  const [shared, setShared] = React.useState(m.notesShared);
  const [saving, setSaving] = React.useState(false);
  const [saved, setSaved] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const dirty = outcome !== m.outcome || notes !== (m.notes ?? "") || shared !== m.notesShared;

  async function save() {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await api.record(m.slotId, { outcome, notes: notes || null, notesShared: shared });
      setSaved(true);
      onSaved();
    } catch (err) {
      setError(ptmError(err, "Couldn't save"));
    } finally {
      setSaving(false);
    }
  }

  const s = m.student;
  return (
    <li className="flex flex-col gap-3 py-4 lg:flex-row lg:items-start lg:justify-between">
      <div className="min-w-0 lg:w-1/2">
        <p className="font-medium text-neutral-800 dark:text-white/90">
          <span className="tabular-nums">{m.time}</span> ·{" "}
          <Link href={`/students/${s.id}`} className="hover:underline">
            {s.name}
          </Link>
          {s.cohortName ? (
            <span className="text-xs font-normal text-neutral-500"> · {s.cohortName}</span>
          ) : null}
        </p>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          {m.attendees ?? "Family"}
          {s.guardianName && !m.attendees?.includes(s.guardianName) ? ` (${s.guardianName})` : ""}
        </p>
        {m.agenda ? (
          <p className="mt-1 text-sm italic text-neutral-700 dark:text-neutral-300">
            &ldquo;{m.agenda}&rdquo;
          </p>
        ) : null}
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
          {s.attendanceRate !== null ? (
            <Chip tone={s.attendanceRate < 75 ? "danger" : "neutral"}>
              Attendance {s.attendanceRate}% (30 days)
            </Chip>
          ) : null}
          {(s.guardianPhone ?? s.phone) ? (
            <a
              href={`tel:${(s.guardianPhone ?? s.phone)!.replace(/\s/g, "")}`}
              className="inline-flex items-center gap-1 hover:underline"
            >
              <Phone size={12} aria-hidden="true" /> {s.guardianPhone ?? s.phone}
            </a>
          ) : null}
          {m.room ? <span>{m.room}</span> : null}
          {m.event.mode === "ONLINE" && m.event.meetingUrl ? (
            <a
              href={m.event.meetingUrl}
              target="_blank"
              rel="noreferrer"
              className="text-primary-700 hover:underline dark:text-primary-300"
            >
              Meeting link
            </a>
          ) : null}
        </div>
      </div>
      <div className="flex flex-col gap-2 lg:w-1/2">
        {started ? (
          <>
            <div className="flex gap-2" role="group" aria-label={`Did ${s.name}'s family come?`}>
              <Button
                size="xs"
                variant={outcome === "ATTENDED" ? "success" : "successnormal"}
                aria-pressed={outcome === "ATTENDED"}
                onClick={() => setOutcome(outcome === "ATTENDED" ? null : "ATTENDED")}
              >
                Met them
              </Button>
              <Button
                size="xs"
                variant={outcome === "NO_SHOW" ? "danger" : "dangernormal"}
                aria-pressed={outcome === "NO_SHOW"}
                onClick={() => setOutcome(outcome === "NO_SHOW" ? null : "NO_SHOW")}
              >
                Didn&rsquo;t come
              </Button>
            </div>
            <textarea
              aria-label={`Notes from the meeting with ${s.name}'s family`}
              rows={3}
              value={notes}
              placeholder="What you discussed and agreed"
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm dark:border-neutral-800 dark:bg-neutral-900"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300">
                <input
                  type="checkbox"
                  className="size-4 rounded border-neutral-300 text-primary-600"
                  checked={shared}
                  onChange={(e) => setShared(e.target.checked)}
                />
                Share the notes with the student and family
              </label>
              <div className="flex items-center gap-2">
                {saved && !dirty ? (
                  <span role="status" className="text-xs text-success-700 dark:text-success-400">
                    Saved
                  </span>
                ) : null}
                <Button size="xs" loading={saving} disabled={!dirty} onClick={() => void save()}>
                  Save
                </Button>
              </div>
            </div>
            {error ? <FieldError>{error}</FieldError> : null}
          </>
        ) : (
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            You can note how it went once the meeting starts.
          </p>
        )}
      </div>
    </li>
  );
}

function MeetingsContent() {
  const api = usePtmApi();
  const [when, setWhen] = React.useState<"upcoming" | "past">("upcoming");
  const [rows, setRows] = React.useState<PtmMeetingView[] | null>(null);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const load = React.useCallback(() => {
    api
      .meetings(when)
      .then((r) => {
        setRows(r);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [when]);
  React.useEffect(() => {
    setStatus("loading");
    load();
  }, [load]);

  const groups = new Map<string, PtmMeetingView[]>();
  for (const m of rows ?? []) groups.set(m.event.id, [...(groups.get(m.event.id) ?? []), m]);

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="My parent meetings"
        subtitle="Families who booked a time with you. Afterwards, note who came and what you agreed."
      />
      <div className="flex gap-1" role="tablist" aria-label="Show">
        {(
          [
            ["upcoming", "Coming up"],
            ["past", "Earlier"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={when === key}
            onClick={() => setWhen(key)}
            className={
              when === key
                ? "rounded-full bg-primary-600 px-3 py-1.5 text-sm font-medium text-white"
                : "rounded-full px-3 py-1.5 text-sm font-medium text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-white/5"
            }
          >
            {label}
          </button>
        ))}
      </div>
      {status === "loading" ? (
        <Skeleton className="h-40 w-full" />
      ) : status === "error" ? (
        <RetryInline message="Couldn't load your meetings" onRetry={load} />
      ) : groups.size === 0 ? (
        <Card>
          <EmptyState
            icon={Users}
            heading={
              when === "upcoming" ? "No parent meetings booked with you" : "No earlier meetings"
            }
            body="When your centre holds a PTM and families book you, they appear here."
          />
        </Card>
      ) : (
        [...groups.values()].map((list) => {
          const ev = list[0]!.event;
          return (
            <Card key={ev.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-neutral-800 dark:text-white/90">
                  {ev.title} · {ptmDay(ev.date)}
                </h2>
                <p className="text-sm text-neutral-500 dark:text-neutral-400">
                  {list.length} famil{list.length === 1 ? "y" : "ies"}
                  {ev.location ? ` · ${ev.location}` : ""}
                </p>
              </div>
              <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {list.map((m) => (
                  <Meeting key={m.slotId} m={m} onSaved={load} />
                ))}
              </ul>
            </Card>
          );
        })
      )}
    </main>
  );
}

export default function MyPtmMeetingsPage() {
  return (
    <RequirePermission permission="ptm:host">
      <MeetingsContent />
    </RequirePermission>
  );
}
