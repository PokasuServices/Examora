"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { BellRing, Pencil, Send, XCircle } from "lucide-react";
import type { PtmEventView, PtmHostView, PtmOptions, PtmSlotView } from "@examora/types";
import { Button, FieldError, Input } from "@examora/ui";
import { PtmEventForm, ptmError, PtmStatusChip } from "@/components/ptm-event-form";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { Skeleton } from "@/components/ui/skeleton";
import { ptmDay, usePtmApi } from "@/lib/ptm-api";

function BookForm({
  event,
  host,
  slot,
  busy,
  onBook,
  onClose,
}: {
  event: PtmEventView;
  host: PtmHostView;
  slot: PtmSlotView;
  busy: boolean;
  onBook: (studentId: string, attendees: string, agenda: string) => void;
  onClose: () => void;
}) {
  const withHost = new Set(host.slots.map((s) => s.booking?.student.id).filter(Boolean));
  const choices = event.invitedStudents.filter((s) => !withHost.has(s.id));
  const [studentId, setStudentId] = React.useState(choices[0]?.id ?? "");
  const [attendees, setAttendees] = React.useState("");
  const [agenda, setAgenda] = React.useState("");
  return (
    <div className="mt-2 flex flex-col gap-2 rounded-md bg-neutral-50 p-3 dark:bg-white/5">
      <label className="text-xs font-medium text-neutral-500" htmlFor={`bk-${slot.id}`}>
        Family of
      </label>
      <select
        id={`bk-${slot.id}`}
        value={studentId}
        onChange={(e) => setStudentId(e.target.value)}
        className="h-9 rounded-md border border-neutral-200 bg-white px-2 text-sm dark:border-neutral-800 dark:bg-neutral-900"
      >
        {choices.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
            {s.cohortName ? ` · ${s.cohortName}` : ""}
          </option>
        ))}
      </select>
      <Input
        aria-label="Who is coming"
        placeholder="Who is coming, e.g. Mother"
        value={attendees}
        onChange={(e) => setAttendees(e.target.value)}
        className="h-9"
      />
      <Input
        aria-label="What they want to discuss"
        placeholder="What they want to discuss (optional)"
        value={agenda}
        onChange={(e) => setAgenda(e.target.value)}
        className="h-9"
      />
      <div className="flex justify-end gap-2">
        <Button size="xss" variant="ghost" onClick={onClose}>
          Close
        </Button>
        <Button
          size="xss"
          loading={busy}
          disabled={!studentId}
          onClick={() => onBook(studentId, attendees, agenda)}
        >
          Book {slot.time}
        </Button>
      </div>
    </div>
  );
}

function SlotRow({
  event,
  host,
  slot,
  open,
  busy,
  onOpen,
  onAct,
}: {
  event: PtmEventView;
  host: PtmHostView;
  slot: PtmSlotView;
  open: boolean;
  busy: boolean;
  onOpen: (open: boolean) => void;
  onAct: (action: "block" | "unblock" | "cancel" | { book: [string, string, string] }) => void;
}) {
  const live = event.status !== "CANCELLED" && !event.isPast;
  const b = slot.booking;
  return (
    <li className="py-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm">
            <span className="font-medium tabular-nums text-neutral-800 dark:text-white/90">
              {slot.time}
            </span>{" "}
            {b ? (
              <span className="text-neutral-800 dark:text-white/90">{b.student.name}</span>
            ) : slot.blocked ? (
              <span className="text-neutral-400">Not available</span>
            ) : (
              <span className="text-neutral-400">Free</span>
            )}
          </p>
          {b ? (
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {[
                b.student.cohortName,
                b.attendees,
                b.bySelf ? null : `booked by ${b.bookedBy?.name ?? "staff"}`,
              ]
                .filter(Boolean)
                .join(" · ")}
              {b.agenda ? <span className="block italic">&ldquo;{b.agenda}&rdquo;</span> : null}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {slot.outcome === "ATTENDED" ? <Chip tone="success">Met</Chip> : null}
          {slot.outcome === "NO_SHOW" ? <Chip tone="danger">Didn&rsquo;t come</Chip> : null}
          {live && b && !slot.outcome ? (
            <Button size="xss" variant="ghost" loading={busy} onClick={() => onAct("cancel")}>
              Cancel
            </Button>
          ) : null}
          {live && !b && !slot.blocked && !open ? (
            <>
              <Button size="xss" variant="ghost" onClick={() => onOpen(true)}>
                Book
              </Button>
              <Button size="xss" variant="ghost" loading={busy} onClick={() => onAct("block")}>
                Block
              </Button>
            </>
          ) : null}
          {live && slot.blocked ? (
            <Button size="xss" variant="ghost" loading={busy} onClick={() => onAct("unblock")}>
              Free it
            </Button>
          ) : null}
        </div>
      </div>
      {open ? (
        <BookForm
          event={event}
          host={host}
          slot={slot}
          busy={busy}
          onClose={() => onOpen(false)}
          onBook={(studentId, attendees, agenda) => onAct({ book: [studentId, attendees, agenda] })}
        />
      ) : null}
    </li>
  );
}

function EventContent() {
  const { id } = useParams<{ id: string }>();
  const api = usePtmApi();
  const [e, setE] = React.useState<PtmEventView | null>(null);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const [editing, setEditing] = React.useState(false);
  const [options, setOptions] = React.useState<PtmOptions | null>(null);
  const [openSlot, setOpenSlot] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [note, setNote] = React.useState<string | null>(null);
  const [cancelling, setCancelling] = React.useState(false);
  const [reason, setReason] = React.useState("");

  const load = React.useCallback(() => {
    api
      .event(id)
      .then((v) => {
        setE(v);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  React.useEffect(() => load(), [load]);

  async function run(
    key: string,
    fn: () => Promise<PtmEventView | { sent: number }>,
    done?: string,
  ) {
    setBusy(key);
    setError(null);
    setNote(null);
    try {
      const r = await fn();
      if ("hosts" in r) setE(r);
      else load();
      if (done) setNote(done.replace("{n}", "sent" in r ? String(r.sent) : ""));
      setOpenSlot(null);
    } catch (err) {
      setError(ptmError(err, "That didn't work"));
    } finally {
      setBusy(null);
    }
  }

  if (status === "loading") return <Skeleton className="h-96 w-full" />;
  if (status === "error" || !e)
    return <RetryInline message="Couldn't load this meeting" onRetry={load} />;

  if (editing && options)
    return (
      <main className="flex flex-col gap-6">
        <PageHeader title={`Change ${e.title}`} />
        <PtmEventForm
          options={options}
          event={e}
          saving={saving}
          error={error}
          onCancel={() => setEditing(false)}
          onSave={async (input) => {
            setSaving(true);
            setError(null);
            try {
              setE(await api.update(e.id, input));
              setEditing(false);
            } catch (err) {
              setError(ptmError(err, "Couldn't save the changes"));
            } finally {
              setSaving(false);
            }
          }}
        />
      </main>
    );

  const live = e.status !== "CANCELLED" && !e.isPast;
  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title={e.title}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            {ptmDay(e.date)} · {e.startTime}–{e.endTime} · {e.slotMinutes} min each ·{" "}
            {e.mode === "ONLINE" ? "online" : (e.location ?? e.instituteName)}
            <PtmStatusChip e={e} />
          </span>
        }
        actions={
          live ? (
            <>
              <Button
                size="sm"
                variant="normal"
                onClick={async () => {
                  setOptions(options ?? (await api.options()));
                  setEditing(true);
                }}
              >
                <Pencil size={15} aria-hidden="true" /> Change
              </Button>
              {e.status === "DRAFT" ? (
                <Button
                  size="sm"
                  loading={busy === "publish"}
                  onClick={() =>
                    void run(
                      "publish",
                      () => api.publish(e.id),
                      "Published. Families have been invited to book.",
                    )
                  }
                >
                  <Send size={15} aria-hidden="true" /> Publish and invite
                </Button>
              ) : e.notBooked.length ? (
                <Button
                  size="sm"
                  loading={busy === "remind"}
                  onClick={() =>
                    void run(
                      "remind",
                      () => api.remind(e.id),
                      "Reminded {n} families who haven't booked.",
                    )
                  }
                >
                  <BellRing size={15} aria-hidden="true" /> Remind {e.notBooked.length} not booked
                </Button>
              ) : null}
            </>
          ) : undefined
        }
      />
      {note ? (
        <p role="status" className="text-sm text-success-700 dark:text-success-400">
          {note}
        </p>
      ) : null}
      {error ? <FieldError>{error}</FieldError> : null}
      {e.status === "CANCELLED" ? (
        <Card className="border-danger-200 bg-danger-50 text-sm text-danger-800 dark:border-danger-500/30 dark:bg-danger-500/10 dark:text-danger-300">
          Cancelled: {e.cancelReason}
        </Card>
      ) : null}

      <div className="flex flex-wrap gap-x-8 gap-y-2 text-sm text-neutral-700 dark:text-neutral-300">
        <p>
          <strong className="tabular-nums">{e.families}</strong> of {e.invited} families booked
        </p>
        <p>
          <strong className="tabular-nums">{e.booked}</strong> of {e.slotCount} slots taken
        </p>
        {e.attended || e.noShow ? (
          <p>
            <strong className="tabular-nums">{e.attended}</strong> met ·{" "}
            <strong className="tabular-nums">{e.noShow}</strong> didn&rsquo;t come
          </p>
        ) : null}
        <p className="text-neutral-500">{e.cohorts.map((c) => c.name).join(", ")}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {e.hosts.map((h) => (
          <Card key={h.id}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-semibold text-neutral-800 dark:text-white/90">{h.name}</h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {h.role}
                  {h.room ? ` · ${h.room}` : ""}
                  {h.batches.length ? ` · teaches ${h.batches.join(", ")}` : ""}
                </p>
              </div>
              <Chip tone={h.free ? "neutral" : "warning"}>
                {h.booked} booked · {h.free} free
              </Chip>
            </div>
            <ul className="mt-2 divide-y divide-neutral-100 dark:divide-neutral-800">
              {h.slots.map((s) => (
                <SlotRow
                  key={s.id}
                  event={e}
                  host={h}
                  slot={s}
                  open={openSlot === s.id}
                  busy={busy === s.id}
                  onOpen={(o) => setOpenSlot(o ? s.id : null)}
                  onAct={(a) =>
                    void run(s.id, () =>
                      a === "block"
                        ? api.block(s.id, true)
                        : a === "unblock"
                          ? api.block(s.id, false)
                          : a === "cancel"
                            ? api.cancelBooking(s.id)
                            : api.book(s.id, {
                                studentId: a.book[0],
                                attendees: a.book[1] || null,
                                agenda: a.book[2] || null,
                              }),
                    )
                  }
                />
              ))}
            </ul>
          </Card>
        ))}
      </div>

      {e.status !== "DRAFT" && e.notBooked.length ? (
        <Card>
          <h2 className="mb-2 text-base font-semibold text-neutral-800 dark:text-white/90">
            Not booked yet ({e.notBooked.length})
          </h2>
          <ul className="flex flex-wrap gap-2">
            {e.notBooked.map((s) => (
              <li key={s.id}>
                <Link
                  href={`/students/${s.id}`}
                  className="inline-flex rounded-full bg-neutral-100 px-3 py-1 text-sm text-neutral-700 hover:bg-neutral-200 dark:bg-white/5 dark:text-neutral-300"
                >
                  {s.name}
                  {s.cohortName ? (
                    <span className="ml-1 text-xs text-neutral-500">· {s.cohortName}</span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {live ? (
        <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {cancelling ? (
            <>
              <Input
                aria-label="Why it is cancelled"
                placeholder="Why? Families will see this, e.g. Centre closed for elections"
                value={reason}
                onChange={(ev) => setReason(ev.target.value)}
                className="sm:max-w-md"
              />
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" onClick={() => setCancelling(false)}>
                  Keep it
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={reason.trim().length < 3}
                  loading={busy === "cancel"}
                  onClick={() => void run("cancel", () => api.cancel(e.id, reason.trim()))}
                >
                  Cancel the PTM
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-neutral-500 dark:text-neutral-400">
                Calling it off? Everyone who booked and everyone meeting parents is told.
              </p>
              <Button size="sm" variant="dangernormal" onClick={() => setCancelling(true)}>
                <XCircle size={15} aria-hidden="true" /> Cancel this PTM
              </Button>
            </>
          )}
        </Card>
      ) : null}
    </main>
  );
}

export default function PtmEventPage() {
  return (
    <RequirePermission permission="ptm:manage">
      <EventContent />
    </RequirePermission>
  );
}
