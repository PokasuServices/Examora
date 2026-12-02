"use client";

import * as React from "react";
import Link from "next/link";
import { Plus, ReceiptIndianRupee } from "lucide-react";
import { useAuth } from "@examora/auth-client";
import { Button } from "@examora/ui";
import { modeLabel, money, shortDate, StatTile, useAsync } from "@/components/fees-ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { Skeleton } from "@/components/ui/skeleton";
import { useFeesApi } from "@/lib/fees-api";

function OverviewContent() {
  const api = useFeesApi();
  const { user } = useAuth();
  const { data, status, reload } = useAsync(() => api.overview(), []);
  const month = new Date().toLocaleDateString("en-IN", { month: "long" });

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Fees"
        subtitle={
          user?.institute
            ? `What's been collected at ${user.institute.name} and what's still owed.`
            : "What's been collected across your centres and what's still owed."
        }
        actions={
          <Link href="/fees/accounts/new">
            <Button size="sm">
              <Plus size={16} aria-hidden="true" /> Apply a fee
            </Button>
          </Link>
        }
      />
      {status === "loading" ? (
        <Skeleton className="h-28 w-full" />
      ) : status === "error" || !data ? (
        <RetryInline message="Couldn't load the fee overview" onRetry={reload} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label="Collected today" value={money(data.collectedToday)} />
            <StatTile
              label={`Collected in ${month}`}
              value={money(data.collectedThisMonth)}
              tone="success"
            />
            <StatTile
              label="Overdue"
              value={money(data.overdue)}
              note={`${data.overdueAccounts} of ${data.accounts} students`}
              tone={data.overdue ? "danger" : "neutral"}
            />
            <StatTile
              label="Still to collect"
              value={money(data.outstanding)}
              note={`${money(data.dueNext7Days)} due in the next 7 days`}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-semibold text-neutral-800 dark:text-white/90">
                  Latest receipts
                </h2>
                <Link
                  href="/fees/payments"
                  className="text-sm font-medium text-primary-600 hover:underline dark:text-primary-400"
                >
                  Collection report
                </Link>
              </div>
              {data.recent.length === 0 ? (
                <EmptyState
                  icon={ReceiptIndianRupee}
                  heading="No payments yet"
                  body="Open a student's fee account to record a payment and print the receipt."
                />
              ) : (
                <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {data.recent.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <Link
                          href={`/fees/accounts/${p.accountId}`}
                          className="font-medium text-neutral-800 hover:underline dark:text-white/90"
                        >
                          {p.student.name}
                        </Link>
                        <p className="truncate text-xs text-neutral-500 dark:text-neutral-400">
                          {p.receiptNo} · {shortDate(p.paidOn, false)} · {modeLabel(p.mode)}
                          {user?.institute ? "" : ` · ${p.instituteName}`}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {p.status === "VOID" ? <Chip tone="neutral">Void</Chip> : null}
                        <span
                          className={
                            p.status === "VOID"
                              ? "tabular-nums text-neutral-400 line-through"
                              : "font-medium tabular-nums text-neutral-800 dark:text-white/90"
                          }
                        >
                          {money(p.amount)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <h2 className="mb-3 text-base font-semibold text-neutral-800 dark:text-white/90">
                {month} by payment mode
              </h2>
              {data.byMode.length === 0 ? (
                <p className="text-sm text-neutral-500 dark:text-neutral-400">
                  Nothing collected this month yet.
                </p>
              ) : (
                <table className="w-full text-sm">
                  <caption className="sr-only">Money collected this month by mode</caption>
                  <tbody>
                    {data.byMode.map((m) => (
                      <tr
                        key={m.mode}
                        className="border-b border-neutral-100 last:border-0 dark:border-neutral-800"
                      >
                        <th
                          scope="row"
                          className="py-2 text-left font-normal text-neutral-700 dark:text-neutral-300"
                        >
                          {modeLabel(m.mode)}
                          <span className="text-xs text-neutral-500"> · {m.count}</span>
                        </th>
                        <td className="py-2 text-right font-medium tabular-nums text-neutral-800 dark:text-white/90">
                          {money(m.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <div className="mt-4 flex flex-col gap-2 text-sm">
                <Link
                  href="/fees/dues"
                  className="font-medium text-primary-600 hover:underline dark:text-primary-400"
                >
                  See what&rsquo;s due and send reminders →
                </Link>
                <Link
                  href="/fees/accounts?standing=OVERDUE"
                  className="font-medium text-primary-600 hover:underline dark:text-primary-400"
                >
                  Students with overdue fees →
                </Link>
              </div>
            </Card>
          </div>

          {data.byCentre.length > 1 ? (
            <Card>
              <h2 className="mb-3 text-base font-semibold text-neutral-800 dark:text-white/90">
                By centre
              </h2>
              <div className="overflow-x-auto">
                <table className="table-stack w-full min-w-[32rem] text-sm">
                  <thead>
                    <tr className="text-left text-xs text-neutral-500 dark:text-neutral-400">
                      <th scope="col" className="py-2 font-medium">
                        Centre
                      </th>
                      <th scope="col" className="py-2 text-right font-medium">
                        Collected in {month}
                      </th>
                      <th scope="col" className="py-2 text-right font-medium">
                        Overdue
                      </th>
                      <th scope="col" className="py-2 text-right font-medium">
                        Still to collect
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byCentre.map((c) => (
                      <tr
                        key={c.id}
                        className="border-t border-neutral-100 dark:border-neutral-800"
                      >
                        <th
                          scope="row"
                          className="py-2 text-left font-medium text-neutral-800 dark:text-white/90"
                        >
                          {c.name}
                        </th>
                        <td className="py-2 text-right tabular-nums">
                          {money(c.collectedThisMonth)}
                        </td>
                        <td
                          className={
                            c.overdue
                              ? "py-2 text-right tabular-nums text-danger-700 dark:text-danger-400"
                              : "py-2 text-right tabular-nums"
                          }
                        >
                          {money(c.overdue)}
                        </td>
                        <td className="py-2 text-right tabular-nums">{money(c.outstanding)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : null}
        </>
      )}
    </main>
  );
}

export default function FeesPage() {
  return (
    <RequirePermission permission="fees:collect">
      <OverviewContent />
    </RequirePermission>
  );
}
