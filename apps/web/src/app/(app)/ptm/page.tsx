"use client";

import * as React from "react";
import { Handshake } from "lucide-react";
import { useAuth } from "@examora/auth-client";
import type { MyPtmView } from "@examora/types";
import { PtmBookingCard } from "@/components/ptm-booking-card";
import { RequireAuth } from "@/components/require-auth";
import { Card } from "@/components/ui/card";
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
              <PtmBookingCard
                key={u.event.id}
                u={u}
                guardianName={data.guardianName}
                basePath="/me/ptm"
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
