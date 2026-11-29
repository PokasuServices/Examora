"use client";

import * as React from "react";
import { ApiError, useAuth } from "@examora/auth-client";
import type {
  PtmEventInput,
  PtmEventSummary,
  PtmEventView,
  PtmMode,
  PtmOptions,
} from "@examora/types";
import { Button, FieldError, Input, Label } from "@examora/ui";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { SelectField } from "@/components/ui/select-field";

const todayIso = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

/** "2026-12-04T20:00" typed in India time ⇄ an ISO moment. */
const fromLocal = (v: string) => (v ? new Date(`${v}:00+05:30`).toISOString() : null);
const toLocal = (iso: string | null) =>
  iso ? new Date(new Date(iso).getTime() + 330 * 60_000).toISOString().slice(0, 16) : "";

const box = "size-4 rounded border-neutral-300 text-primary-600";

export function PtmEventForm({
  options,
  event,
  saving,
  error,
  onSave,
  onCancel,
}: {
  options: PtmOptions;
  event?: PtmEventView;
  saving: boolean;
  error: string | null;
  onSave: (input: PtmEventInput) => void;
  onCancel: () => void;
}) {
  const { user } = useAuth();
  const headOffice = !user?.institute;
  const [centre, setCentre] = React.useState(
    event?.instituteId ?? user?.institute?.id ?? options.centres[0]?.id ?? "",
  );
  const [title, setTitle] = React.useState(event?.title ?? "Parent–teacher meeting");
  const [description, setDescription] = React.useState(event?.description ?? "");
  const [date, setDate] = React.useState(event?.date ?? todayIso());
  const [startTime, setStart] = React.useState(event?.startTime ?? "16:00");
  const [endTime, setEnd] = React.useState(event?.endTime ?? "18:00");
  const [slotMinutes, setSlot] = React.useState(event?.slotMinutes ?? 15);
  const [mode, setMode] = React.useState<PtmMode>(event?.mode ?? "OFFLINE");
  const [location, setLocation] = React.useState(event?.location ?? "");
  const [meetingUrl, setUrl] = React.useState(event?.meetingUrl ?? "");
  const [closes, setCloses] = React.useState(
    event && event.bookingClosesAt ? toLocal(event.bookingClosesAt) : "",
  );
  const [cohortIds, setCohorts] = React.useState<Set<string>>(
    new Set(event?.cohorts.map((c) => c.id) ?? []),
  );
  const [hosts, setHosts] = React.useState<Map<string, string>>(
    new Map(event?.hosts.map((h) => [h.id, h.room ?? ""]) ?? []),
  );

  const batches = options.batches.filter((b) => b.instituteId === centre);
  const staff = options.staff
    .filter((s) => !s.instituteId || s.instituteId === centre)
    .sort(
      (a, b) =>
        (a.role === "Mentor" ? 0 : 1) - (b.role === "Mentor" ? 0 : 1) ||
        a.name.localeCompare(b.name),
    );
  const slotsEach = (() => {
    const [sh, sm] = startTime.split(":").map(Number);
    const [eh, em] = endTime.split(":").map(Number);
    const span = (eh ?? 0) * 60 + (em ?? 0) - ((sh ?? 0) * 60 + (sm ?? 0));
    return span > 0 ? Math.floor(span / slotMinutes) : 0;
  })();
  const invited = batches.filter((b) => cohortIds.has(b.id)).reduce((s, b) => s + b.students, 0);

  const toggleCohort = (id: string) =>
    setCohorts((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const toggleHost = (id: string) =>
    setHosts((p) => {
      const n = new Map(p);
      if (n.has(id)) n.delete(id);
      else n.set(id, "");
      return n;
    });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    onSave({
      title,
      description: description || null,
      date,
      startTime,
      endTime,
      slotMinutes,
      mode,
      location: mode === "OFFLINE" ? location || null : null,
      meetingUrl: mode === "ONLINE" ? meetingUrl || null : null,
      bookingClosesAt: fromLocal(closes),
      cohortIds: [...cohortIds],
      hosts: [...hosts.entries()].map(([userId, room]) => ({ userId, room: room || null })),
      instituteId: headOffice ? centre : null,
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      <Card className="flex flex-col gap-4">
        <h2 className="text-base font-semibold text-neutral-800 dark:text-white/90">
          When and where
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {headOffice && !event && options.centres.length > 1 ? (
            <SelectField
              id="ptm-centre"
              label="Centre"
              value={centre}
              onChange={(v) => {
                setCentre(v);
                setCohorts(new Set());
                setHosts(new Map());
              }}
              options={options.centres.map((c) => ({ value: c.id, label: c.name }))}
            />
          ) : null}
          <div
            className={headOffice && !event && options.centres.length > 1 ? "" : "sm:col-span-2"}
          >
            <Label htmlFor="ptm-title">Name</Label>
            <Input id="ptm-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="ptm-desc">Note for families (optional)</Label>
            <Input
              id="ptm-desc"
              value={description}
              placeholder="e.g. Bring the last test report"
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          <div>
            <Label htmlFor="ptm-date">Day</Label>
            <Input
              id="ptm-date"
              type="date"
              min={todayIso()}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="ptm-start">From</Label>
            <Input
              id="ptm-start"
              type="time"
              value={startTime}
              onChange={(e) => setStart(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="ptm-end">To</Label>
            <Input
              id="ptm-end"
              type="time"
              value={endTime}
              onChange={(e) => setEnd(e.target.value)}
            />
          </div>
          <SelectField
            id="ptm-slot"
            label="Each meeting"
            value={String(slotMinutes)}
            onChange={(v) => setSlot(Number(v))}
            options={[5, 10, 15, 20, 30, 45, 60].map((m) => ({
              value: String(m),
              label: `${m} minutes`,
            }))}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField
            id="ptm-mode"
            label="Meeting"
            value={mode}
            onChange={(v) => setMode(v as PtmMode)}
            options={[
              { value: "OFFLINE", label: "At the centre" },
              { value: "ONLINE", label: "Online" },
            ]}
          />
          {mode === "OFFLINE" ? (
            <div>
              <Label htmlFor="ptm-loc">Where</Label>
              <Input id="ptm-loc" value={location} onChange={(e) => setLocation(e.target.value)} />
            </div>
          ) : (
            <div>
              <Label htmlFor="ptm-url">Meeting link</Label>
              <Input
                id="ptm-url"
                type="url"
                value={meetingUrl}
                placeholder="https://"
                onChange={(e) => setUrl(e.target.value)}
              />
            </div>
          )}
          <div>
            <Label htmlFor="ptm-closes">Bookings close (optional)</Label>
            <Input
              id="ptm-closes"
              type="datetime-local"
              value={closes}
              onChange={(e) => setCloses(e.target.value)}
            />
            <p className="mt-1 text-xs text-neutral-500">
              Leave empty to take bookings until it starts.
            </p>
          </div>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="text-base font-semibold text-neutral-800 dark:text-white/90">
            Batches invited
          </h2>
          <p className="mb-3 text-sm text-neutral-500 dark:text-neutral-400">
            {invited
              ? `${invited} families will be asked to book.`
              : "Their students' families can book a time."}
          </p>
          {batches.length === 0 ? (
            <p className="text-sm text-neutral-500">No batches at this centre.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {batches.map((b) => (
                <li key={b.id}>
                  <label className="flex items-center gap-2 text-sm text-neutral-800 dark:text-white/90">
                    <input
                      type="checkbox"
                      className={box}
                      checked={cohortIds.has(b.id)}
                      onChange={() => toggleCohort(b.id)}
                    />
                    {b.name}
                    <span className="text-xs text-neutral-500">· {b.students} students</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <h2 className="text-base font-semibold text-neutral-800 dark:text-white/90">
            Who meets parents
          </h2>
          <p className="mb-3 text-sm text-neutral-500 dark:text-neutral-400">
            Each gets {slotsEach} slot{slotsEach === 1 ? "" : "s"} of {slotMinutes} minutes.
          </p>
          <ul className="flex flex-col gap-2">
            {staff.map((s) => (
              <li key={s.id} className="grid grid-cols-[1fr_9rem] items-center gap-2">
                <label className="flex items-center gap-2 text-sm text-neutral-800 dark:text-white/90">
                  <input
                    type="checkbox"
                    className={box}
                    checked={hosts.has(s.id)}
                    onChange={() => toggleHost(s.id)}
                  />
                  {s.name}
                  <span className="text-xs text-neutral-500">· {s.role}</span>
                </label>
                {hosts.has(s.id) ? (
                  <Input
                    aria-label={`Room for ${s.name}`}
                    placeholder="Room"
                    value={hosts.get(s.id) ?? ""}
                    onChange={(e) => setHosts((p) => new Map(p).set(s.id, e.target.value))}
                    className="h-9"
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {error ? <FieldError>{error}</FieldError> : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="normal" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="submit"
          loading={saving}
          disabled={!cohortIds.size || !hosts.size || !slotsEach}
        >
          {event ? "Save changes" : "Save as draft"}
        </Button>
      </div>
    </form>
  );
}

export const ptmError = (err: unknown, fallback: string) =>
  err instanceof ApiError ? err.message : fallback;

export function PtmStatusChip({ e }: { e: Pick<PtmEventSummary, "status" | "isPast"> }) {
  if (e.status === "CANCELLED") return <Chip tone="danger">Cancelled</Chip>;
  if (e.status === "DRAFT") return <Chip tone="warning">Draft — families can&rsquo;t see it</Chip>;
  if (e.isPast) return <Chip tone="neutral">Held</Chip>;
  return <Chip tone="success">Open for booking</Chip>;
}
