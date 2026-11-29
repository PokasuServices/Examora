"use client";

import * as React from "react";
import { Handshake, MapPin, Video } from "lucide-react";
import { ApiError, useAuth } from "@examora/auth-client";
import type { MyPtmView } from "@examora/types";
import { Button, FieldError, Input, Label } from "@examora/ui";
import { RequireAuth } from "@/components/require-auth";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { Skeleton } from "@/components/ui/skeleton";

const day = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });

type Upcoming = MyPtmView["upcoming"][number];

function EventCard({
  u,
  guardianName,
  onChange,
}: {
  u: Upcoming;
  guardianName: string | null;
  onChange: (v: MyPtmView) => void;
}) {
  const { request } = useAuth();
  const e = u.event;
  const [attendees, setAttendees] = React.useState(guardianName ?? "");
  const [agenda, setAgenda] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const booked = u.hosts.filter((h) => h.mine).length;

  async function act(key: string, path: string, body?: object) {
    setBusy(key);
    setError(null);
    try {
      onChange(await request<MyPtmView>(path, { method: "POST", body }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "That didn't work; try again");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-neutral-800 dark:text-white/90">{e.title}</h2>
          <p className="text-sm text-neutral-700 dark:text-neutral-300">
            {day(e.date)} · {e.startTime}–{e.endTime}
          </p>
          <p className="mt-1 flex items-center gap-1 text-sm text-neutral-600 dark:text-neutral-400">
            {e.mode === "ONLINE" ? (
              <>
                <Video size={14} aria-hidden="true" /> Online
                {e.meetingUrl ? (
                  <a
                    href={e.meetingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-1 text-primary-700 hover:underline dark:text-primary-300"
                  >
                    meeting link
                  </a>
                ) : null}
              </>
            ) : (
              <>
                <MapPin size={14} aria-hidden="true" /> {e.location ?? e.instituteName}
              </>
            )}
          </p>
          {e.description ? (
            <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">{e.description}</p>
          ) : null}
        </div>
        {booked ? (
          <Chip tone="success">
            {booked} meeting{booked === 1 ? "" : "s"} booked
          </Chip>
        ) : u.canBook ? (
          <Chip tone="warning">Not booked yet</Chip>
        ) : (
          <Chip>Booking closed</Chip>
        )}
      </div>

      {u.canBook ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor={`att-${e.id}`}>Who is coming</Label>
            <Input
              id={`att-${e.id}`}
              value={attendees}
              placeholder="e.g. Mother and father"
              onChange={(ev) => setAttendees(ev.target.value)}
            />
          </div>
          <div>
            <Label htmlFor={`ag-${e.id}`}>Anything they want to talk about (optional)</Label>
            <Input
              id={`ag-${e.id}`}
              value={agenda}
              placeholder="e.g. How to improve in the drawing test"
              onChange={(ev) => setAgenda(ev.target.value)}
            />
          </div>
        </div>
      ) : null}

      <ul className="flex flex-col gap-4">
        {u.hosts.map((h) => (
          <li
            key={h.id}
            className="rounded-md border border-neutral-200 p-4 dark:border-neutral-800"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium text-neutral-800 dark:text-white/90">
                {h.name}
                <span className="text-xs font-normal text-neutral-500">
                  {h.batches.length ? ` · your mentor (${h.batches.join(", ")})` : ""}
                  {h.room ? ` · ${h.room}` : ""}
                </span>
              </p>
              {h.mine ? (
                <div className="flex items-center gap-2">
                  <Chip tone="success">Booked at {h.mine.time}</Chip>
                  {u.canBook ? (
                    <Button
                      size="xss"
                      variant="ghost"
                      loading={busy === h.mine.slotId}
                      onClick={() =>
                        void act(h.mine!.slotId, `/me/ptm/slots/${h.mine!.slotId}/cancel`)
                      }
                    >
                      Cancel
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
            {!h.mine && u.canBook ? (
              h.free.length === 0 ? (
                <p className="mt-2 text-sm text-neutral-500">All times are taken.</p>
              ) : (
                <div
                  className="mt-3 flex flex-wrap gap-2"
                  role="group"
                  aria-label={`Free times with ${h.name}`}
                >
                  {h.free.map((s) => (
                    <Button
                      key={s.id}
                      size="xs"
                      variant="primarynormal"
                      loading={busy === s.id}
                      disabled={!!busy}
                      onClick={() =>
                        void act(s.id, `/me/ptm/slots/${s.id}/book`, {
                          attendees: attendees || null,
                          agenda: agenda || null,
                        })
                      }
                    >
                      {s.time}
                    </Button>
                  ))}
                </div>
              )
            ) : null}
          </li>
        ))}
      </ul>
      {error ? <FieldError>{error}</FieldError> : null}
    </Card>
  );
}

/** A student booking parent–teacher meetings for their family (phase 6, ADR-0029). */
function PtmContent() {
  const { request } = useAuth();
  const [data, setData] = React.useState<MyPtmView | null>(null);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const load = React.useCallback(() => {
    setStatus("loading");
    request<MyPtmView>("/me/ptm", { method: "GET" })
      .then((d) => {
        setData(d);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
  }, [request]);
  React.useEffect(() => load(), [load]);

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Parent–teacher meetings"
        subtitle="Book a time for your parents to meet your mentors. Pick one time with each mentor."
      />
      {status === "loading" ? (
        <Skeleton className="h-48 w-full" />
      ) : status === "error" || !data ? (
        <RetryInline message="Couldn't load parent meetings" onRetry={load} />
      ) : (
        <>
          {data.upcoming.length === 0 ? (
            <Card>
              <EmptyState
                icon={Handshake}
                heading="No parent meetings coming up"
                body="When your centre plans one, you'll get a notification and can book here."
              />
            </Card>
          ) : (
            data.upcoming.map((u) => (
              <EventCard
                key={u.event.id}
                u={u}
                guardianName={data.guardianName}
                onChange={setData}
              />
            ))
          )}
          {data.past.length ? (
            <Card>
              <h2 className="mb-3 text-base font-semibold text-neutral-800 dark:text-white/90">
                Earlier meetings
              </h2>
              <ul className="flex flex-col gap-4">
                {data.past.map((p) => (
                  <li key={p.event.id}>
                    <p className="text-sm font-medium text-neutral-800 dark:text-white/90">
                      {p.event.title} · {day(p.event.date)}
                    </p>
                    <ul className="mt-1 flex flex-col gap-2">
                      {p.meetings.map((m, i) => (
                        <li key={i} className="text-sm text-neutral-700 dark:text-neutral-300">
                          {m.time} with {m.hostName}
                          {m.outcome === "NO_SHOW" ? (
                            <span className="text-neutral-500"> · missed</span>
                          ) : null}
                          {m.notes ? (
                            <p className="mt-1 rounded-md bg-neutral-50 px-3 py-2 text-neutral-700 dark:bg-white/5 dark:text-neutral-300">
                              {m.notes}
                            </p>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </>
      )}
    </main>
  );
}

export default function PtmPage() {
  return (
    <RequireAuth>
      <PtmContent />
    </RequireAuth>
  );
}
