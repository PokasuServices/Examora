"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import type { CentreAttendanceView } from "@examora/types";
import { Button } from "@examora/ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { Skeleton } from "@/components/ui/skeleton";
import { dayLabel, useCentreApi } from "@/lib/centre-api";

const TH =
  "whitespace-nowrap border-b border-neutral-200 dark:border-neutral-800 px-4 py-3 text-sm font-medium text-neutral-700 dark:text-neutral-300";

/** A horizontal bar for an attendance rate; amber under 85 %, red under 75 %. */
function RateBar({ rate }: { rate: number | null }) {
  if (rate === null) return <span className="text-xs text-neutral-400">Nothing marked</span>;
  const tone = rate < 75 ? "bg-danger-500" : rate < 85 ? "bg-warning-500" : "bg-success-500";
  return (
    <div className="flex items-center gap-3">
      <div
        className="h-2 w-40 overflow-hidden rounded-full bg-neutral-100 dark:bg-white/10"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={rate}
        aria-label="Attendance"
      >
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.max(rate, 2)}%` }} />
      </div>
      <span className="w-10 text-sm font-medium tabular-nums text-neutral-800 dark:text-white/90">
        {rate}%
      </span>
    </div>
  );
}

function AttendanceContent() {
  const api = useCentreApi();
  const [data, setData] = React.useState<CentreAttendanceView | null>(null);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");

  const load = React.useCallback(() => {
    setStatus("loading");
    api
      .attendance()
      .then((d) => {
        setData(d);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => load(), [load]);

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Attendance overview"
        subtitle={
          data
            ? `The last 30 days (${dayLabel(data.from, { weekday: undefined })} – ${dayLabel(data.to, { weekday: undefined })}). Excused absences don't count against anyone.`
            : undefined
        }
        actions={
          <Link href="/attendance">
            <Button variant="secondary">Mark attendance</Button>
          </Link>
        }
      />
      {status === "loading" && !data ? (
        <Skeleton className="h-72 w-full" />
      ) : status === "error" || !data ? (
        <Card>
          <RetryInline message="Couldn't load attendance" onRetry={load} />
        </Card>
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <h2 className="text-lg font-medium text-neutral-800 dark:text-white/90">By batch</h2>
              <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
                Overall {data.overallRate === null ? "—" : `${data.overallRate}%`} present or late.
              </p>
              <ul className="mt-4 flex flex-col gap-3">
                {data.batches.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 text-sm text-neutral-700 dark:text-neutral-300">
                      {b.name}
                      <span className="text-neutral-400"> · {b.classes} classes</span>
                    </span>
                    <RateBar rate={b.rate} />
                  </li>
                ))}
                {data.batches.length === 0 ? (
                  <li className="text-sm text-neutral-500">No classes in the last 30 days.</li>
                ) : null}
              </ul>
            </Card>
            <Card>
              <h2 className="text-lg font-medium text-neutral-800 dark:text-white/90">
                Classes not marked
              </h2>
              <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
                Past classes in the last two weeks with no attendance yet.
              </p>
              {data.unmarked.length === 0 ? (
                <p className="mt-4 flex items-center gap-2 text-sm text-success-700 dark:text-success-400">
                  <CheckCircle2 size={16} aria-hidden="true" /> Every class is marked.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-neutral-200 dark:divide-neutral-800">
                  {data.unmarked.map((u) => (
                    <li key={u.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                      <span className="text-neutral-700 dark:text-neutral-300">
                        {dayLabel(u.date)} · {u.start} · {u.batch}
                      </span>
                      <Link
                        href="/attendance"
                        className="text-xs font-medium text-primary-600 hover:underline dark:text-primary-400"
                      >
                        Mark
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card density="compact" className="min-w-0">
            <div className="p-2">
              <h2 className="text-lg font-medium text-neutral-800 dark:text-white/90">
                Students to follow up
              </h2>
              <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
                Under 75 % attendance, or absent from their last three classes or more.
              </p>
            </div>
            {data.concerns.length === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                tone="success"
                heading="Nobody to worry about"
                body="Every student is coming regularly."
              />
            ) : (
              <div className="overflow-x-auto contain-layout">
                <table className="table-stack w-full min-w-[720px] text-left text-sm">
                  <thead className="bg-neutral-50 dark:bg-white/[0.03]">
                    <tr>
                      <th className={TH}>Student</th>
                      <th className={TH}>Batch</th>
                      <th className={TH}>Attendance</th>
                      <th className={TH}>Absent in a row</th>
                      <th className={TH}>Last there</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {data.concerns.map((c) => (
                      <tr key={c.id}>
                        <td className="px-4 py-3">
                          <span className="font-medium text-neutral-800 dark:text-white/90">
                            {c.name}
                          </span>
                          <p className="text-xs text-neutral-500 dark:text-neutral-400">
                            {c.email}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-neutral-600 dark:text-neutral-400">
                          {c.batch}
                        </td>
                        <td className="px-4 py-3">
                          <RateBar rate={c.rate} />
                        </td>
                        <td className="px-4 py-3">
                          {c.absentStreak >= 3 ? (
                            <Chip tone="danger">{c.absentStreak} classes</Chip>
                          ) : (
                            <span className="tabular-nums text-neutral-600 dark:text-neutral-400">
                              {c.absentStreak}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-neutral-600 dark:text-neutral-400">
                          {c.lastPresent ? dayLabel(c.lastPresent) : "Not in 30 days"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </main>
  );
}

export default function CentreAttendancePage() {
  return (
    <RequirePermission permission="batches:manage">
      <AttendanceContent />
    </RequirePermission>
  );
}
