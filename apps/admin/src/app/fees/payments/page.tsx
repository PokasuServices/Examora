"use client";

import * as React from "react";
import Link from "next/link";
import { Download, ReceiptIndianRupee } from "lucide-react";
import { useAuth } from "@examora/auth-client";
import { PAYMENT_MODES } from "@examora/types";
import { Button, Input, Label } from "@examora/ui";
import {
  addDaysIso,
  downloadCsv,
  modeLabel,
  money,
  shortDate,
  todayIso,
  useAsync,
} from "@/components/fees-ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { SelectField } from "@/components/ui/select-field";
import { Skeleton } from "@/components/ui/skeleton";
import { useFeesApi } from "@/lib/fees-api";

const RANGES = [
  ["today", "Today"],
  ["7", "Last 7 days"],
  ["month", "This month"],
  ["custom", "Pick dates"],
] as const;

function CollectionContent() {
  const api = useFeesApi();
  const { user } = useAuth();
  const today = todayIso();
  const [range, setRange] = React.useState<(typeof RANGES)[number][0]>("today");
  const [from, setFrom] = React.useState(today);
  const [to, setTo] = React.useState(today);
  const [mode, setMode] = React.useState("");
  const [centre, setCentre] = React.useState("");
  const [showVoid, setShowVoid] = React.useState(false);
  const options = useAsync(() => api.options(), []);
  const headOffice = !user?.institute;

  const span =
    range === "today"
      ? { from: today, to: today }
      : range === "7"
        ? { from: addDaysIso(today, -6), to: today }
        : range === "month"
          ? { from: `${today.slice(0, 7)}-01`, to: today }
          : { from, to };

  const { data, status, reload } = useAsync(
    () =>
      api.collection({
        ...span,
        mode: mode || undefined,
        instituteId: centre || undefined,
        includeVoid: showVoid ? "true" : undefined,
      }),
    [span.from, span.to, mode, centre, showVoid],
  );

  function exportCsv() {
    if (!data) return;
    downloadCsv(`fee-collection-${span.from}-to-${span.to}.csv`, [
      [
        "Receipt",
        "Paid on",
        "Student",
        "Fee",
        "Centre",
        "Mode",
        "Reference",
        "Amount",
        "Status",
        "Recorded by",
      ],
      ...data.rows.map((p) => [
        p.receiptNo,
        p.paidOn,
        p.student.name,
        p.accountTitle,
        p.instituteName,
        modeLabel(p.mode),
        p.reference ?? "",
        p.amount,
        p.status === "VOID" ? `Void: ${p.voidReason ?? ""}` : "Paid",
        p.recordedBy?.name ?? "",
      ]),
    ]);
  }

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Collection report"
        subtitle="Every receipt in a period, with totals by payment mode — for counting the day's cash and matching the bank."
        actions={
          <Button size="sm" variant="normal" disabled={!data?.rows.length} onClick={exportCsv}>
            <Download size={15} aria-hidden="true" /> Download CSV
          </Button>
        }
      />
      <Card density="compact" className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Period">
          {RANGES.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={range === key}
              onClick={() => setRange(key)}
              className={
                range === key
                  ? "rounded-full bg-primary-600 px-3 py-1.5 text-sm font-medium text-white"
                  : "rounded-full px-3 py-1.5 text-sm font-medium text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-white/5"
              }
            >
              {label}
            </button>
          ))}
        </div>
        {range === "custom" ? (
          <div className="flex gap-2">
            <div>
              <Label htmlFor="col-from">From</Label>
              <Input
                id="col-from"
                type="date"
                value={from}
                max={to}
                onChange={(e) => setFrom(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="col-to">To</Label>
              <Input
                id="col-to"
                type="date"
                value={to}
                max={today}
                onChange={(e) => setTo(e.target.value)}
              />
            </div>
          </div>
        ) : null}
        <div className="flex flex-1 flex-col gap-2 sm:flex-row lg:justify-end">
          {headOffice && (options.data?.centres.length ?? 0) > 1 ? (
            <div className="sm:w-52">
              <SelectField
                id="col-centre"
                label="Centre"
                value={centre}
                onChange={setCentre}
                options={[
                  { value: "", label: "All centres" },
                  ...(options.data?.centres ?? []).map((c) => ({ value: c.id, label: c.name })),
                ]}
              />
            </div>
          ) : null}
          <div className="sm:w-44">
            <SelectField
              id="col-mode"
              label="Mode"
              value={mode}
              onChange={setMode}
              options={[
                { value: "", label: "All modes" },
                ...PAYMENT_MODES.map((m) => ({ value: m.key, label: m.label })),
              ]}
            />
          </div>
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-neutral-700 dark:text-neutral-300">
            <input
              type="checkbox"
              className="size-4 rounded border-neutral-300 text-primary-600"
              checked={showVoid}
              onChange={(e) => setShowVoid(e.target.checked)}
            />
            Show void receipts
          </label>
        </div>
      </Card>

      {status === "loading" ? (
        <Skeleton className="h-40 w-full" />
      ) : status === "error" || !data ? (
        <RetryInline message="Couldn't load the collection" onRetry={reload} />
      ) : (
        <>
          <div className="flex flex-wrap gap-3">
            <div className="rounded-card border border-neutral-200 bg-white px-4 py-3 shadow-soft dark:border-neutral-800 dark:bg-neutral-900">
              <p className="text-xs uppercase tracking-wide text-neutral-500">Total</p>
              <p className="text-xl font-semibold tabular-nums text-neutral-800 dark:text-white/90">
                {money(data.total)}
              </p>
            </div>
            {data.byMode.map((m) => (
              <div
                key={m.mode}
                className="rounded-card border border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-neutral-900"
              >
                <p className="text-xs uppercase tracking-wide text-neutral-500">
                  {modeLabel(m.mode)} · {m.count}
                </p>
                <p className="text-xl font-semibold tabular-nums text-neutral-800 dark:text-white/90">
                  {money(m.amount)}
                </p>
              </div>
            ))}
          </div>
          <Card>
            {data.rows.length === 0 ? (
              <EmptyState
                icon={ReceiptIndianRupee}
                heading="No receipts in this period"
                body={`${shortDate(span.from)} – ${shortDate(span.to)}`}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="table-stack w-full min-w-[44rem] text-sm">
                  <caption className="sr-only">
                    Receipts from {span.from} to {span.to}
                  </caption>
                  <thead>
                    <tr className="text-left text-xs text-neutral-500 dark:text-neutral-400">
                      <th scope="col" className="pb-2 font-medium">
                        Receipt
                      </th>
                      <th scope="col" className="pb-2 font-medium">
                        Student
                      </th>
                      <th scope="col" className="pb-2 font-medium">
                        Mode
                      </th>
                      <th scope="col" className="pb-2 pr-3 text-right font-medium">
                        Amount
                      </th>
                      <th scope="col" className="pb-2 font-medium">
                        Recorded by
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((p) => (
                      <tr
                        key={p.id}
                        className="border-t border-neutral-100 dark:border-neutral-800"
                      >
                        <th scope="row" className="py-2.5 pr-3 text-left font-normal">
                          <Link
                            href={`/fees/receipts/${p.id}`}
                            className="font-mono text-xs font-medium text-primary-700 hover:underline dark:text-primary-300"
                          >
                            {p.receiptNo}
                          </Link>
                          <p className="text-xs text-neutral-500">{shortDate(p.paidOn)}</p>
                        </th>
                        <td className="py-2.5 pr-3">
                          <Link
                            href={`/fees/accounts/${p.accountId}`}
                            className="font-medium text-neutral-800 hover:underline dark:text-white/90"
                          >
                            {p.student.name}
                          </Link>
                          <p className="text-xs text-neutral-500">
                            {p.accountTitle}
                            {headOffice ? ` · ${p.instituteName}` : ""}
                          </p>
                        </td>
                        <td className="py-2.5 pr-3">
                          {modeLabel(p.mode)}
                          {p.reference ? (
                            <p className="text-xs text-neutral-500">{p.reference}</p>
                          ) : null}
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums">
                          {p.status === "VOID" ? (
                            <span className="flex items-center justify-end gap-2">
                              <Chip tone="neutral">Void</Chip>
                              <span className="text-neutral-400 line-through">
                                {money(p.amount)}
                              </span>
                            </span>
                          ) : (
                            <span className="font-medium">{money(p.amount)}</span>
                          )}
                        </td>
                        <td className="py-2.5 text-neutral-600 dark:text-neutral-400">
                          {p.recordedBy?.name ?? "—"}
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

export default function CollectionPage() {
  return (
    <RequirePermission permission="fees:collect">
      <CollectionContent />
    </RequirePermission>
  );
}
