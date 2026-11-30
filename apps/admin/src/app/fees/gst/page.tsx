"use client";

import * as React from "react";
import Link from "next/link";
import { Download, Landmark } from "lucide-react";
import { useAuth } from "@examora/auth-client";
import { formatPaise } from "@examora/types";
import { Button, Input, Label } from "@examora/ui";
import { downloadCsv, todayIso, useAsync } from "@/components/fees-ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { SelectField } from "@/components/ui/select-field";
import { Skeleton } from "@/components/ui/skeleton";
import { useFeesApi } from "@/lib/fees-api";

const rupees = (paise: number) => (paise / 100).toFixed(2);
const day = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

/** The month's GST tax invoices, by centre (phase 10, ADR-0033). */
function GstContent() {
  const api = useFeesApi();
  const { user } = useAuth();
  const [month, setMonth] = React.useState(todayIso().slice(0, 7));
  const [centre, setCentre] = React.useState("");
  const options = useAsync(() => api.options(), []);
  const { data, status, reload } = useAsync(
    () => api.gstReport(month, centre || undefined),
    [month, centre],
  );
  const headOffice = !user?.institute;

  function exportCsv() {
    if (!data) return;
    downloadCsv(`gst-${month}.csv`, [
      [
        "Invoice",
        "Date",
        "Student",
        "Centre",
        "GSTIN",
        "Status",
        "Amount",
        "Taxable value",
        "CGST",
        "SGST",
        "Without GST",
      ],
      ...data.rows.map((r) => [
        r.receiptNo,
        r.paidOn,
        r.student,
        r.centre,
        r.gstin,
        r.status === "VOID" ? "Cancelled" : "Issued",
        rupees(r.amount),
        rupees(r.taxable),
        rupees(r.cgst),
        rupees(r.sgst),
        rupees(r.exempt),
      ]),
    ]);
  }

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="GST report"
        subtitle="Tax invoices issued in a month, by GSTIN: the figures for your GST returns. Cancelled invoices are listed but not counted."
        actions={
          <Button size="sm" variant="normal" disabled={!data?.rows.length} onClick={exportCsv}>
            <Download size={15} aria-hidden="true" /> Download CSV
          </Button>
        }
      />
      <Card density="compact" className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="sm:w-48">
          <Label htmlFor="gst-month">Month</Label>
          <Input
            id="gst-month"
            type="month"
            value={month}
            max={todayIso().slice(0, 7)}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
          />
        </div>
        {headOffice && (options.data?.centres.length ?? 0) > 1 ? (
          <div className="sm:w-56">
            <SelectField
              id="gst-centre"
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
      </Card>

      {status === "loading" ? (
        <Skeleton className="h-40 w-full" />
      ) : status === "error" || !data ? (
        <RetryInline message="Couldn't load the GST report" onRetry={reload} />
      ) : data.rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={Landmark}
            heading="No tax invoices this month"
            body={
              options.data?.gstEnabled
                ? "Payments at centres with a GSTIN appear here."
                : "GST is off. Head office turns it on under Fees → Fee settings."
            }
          />
        </Card>
      ) : (
        <>
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">GST by centre</caption>
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-neutral-500">
                    <th scope="col" className="py-2 pr-3 font-medium">
                      Centre
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">
                      Invoices
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">
                      Received
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">
                      Taxable value
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">
                      CGST
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">
                      SGST
                    </th>
                    <th scope="col" className="py-2 text-right font-medium">
                      Without GST
                    </th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {data.centres.map((c) => (
                    <tr key={c.id} className="border-t border-neutral-100 dark:border-neutral-800">
                      <th scope="row" className="py-3 pr-3 text-left font-normal">
                        <span className="font-medium text-neutral-800 dark:text-white/90">
                          {c.name}
                        </span>
                        <p className="font-mono text-xs text-neutral-500">{c.gstin}</p>
                      </th>
                      <td className="py-3 pr-3 text-right">
                        {c.invoices}
                        {c.cancelled ? (
                          <p className="text-xs text-neutral-500">{c.cancelled} cancelled</p>
                        ) : null}
                      </td>
                      <td className="py-3 pr-3 text-right">{formatPaise(c.gross)}</td>
                      <td className="py-3 pr-3 text-right">{formatPaise(c.taxable)}</td>
                      <td className="py-3 pr-3 text-right">{formatPaise(c.cgst)}</td>
                      <td className="py-3 pr-3 text-right">{formatPaise(c.sgst)}</td>
                      <td className="py-3 text-right">{formatPaise(c.exempt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card>
            <h2 className="mb-2 text-base font-semibold text-neutral-800 dark:text-white/90">
              Invoices
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Tax invoices this month</caption>
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-neutral-500">
                    <th scope="col" className="py-2 pr-3 font-medium">
                      Invoice
                    </th>
                    <th scope="col" className="py-2 pr-3 font-medium">
                      Student
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">
                      Amount
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">
                      Taxable
                    </th>
                    <th scope="col" className="py-2 text-right font-medium">
                      GST
                    </th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {data.rows.map((r) => (
                    <tr
                      key={r.paymentId}
                      className="border-t border-neutral-100 align-top dark:border-neutral-800"
                    >
                      <td className="py-2 pr-3">
                        <Link
                          href={`/fees/receipts/${r.paymentId}`}
                          className={
                            r.status === "VOID"
                              ? "font-mono text-xs text-neutral-400 line-through"
                              : "font-mono text-xs font-medium text-primary-700 hover:underline dark:text-primary-300"
                          }
                        >
                          {r.receiptNo}
                        </Link>
                        <p className="text-xs text-neutral-500">{day(r.paidOn)}</p>
                      </td>
                      <td className="py-2 pr-3 text-neutral-700 dark:text-neutral-300">
                        {r.student}
                        {r.status === "VOID" ? (
                          <span className="ml-2">
                            <Chip tone="neutral">Cancelled</Chip>
                          </span>
                        ) : null}
                      </td>
                      <td className="py-2 pr-3 text-right">{formatPaise(r.amount)}</td>
                      <td className="py-2 pr-3 text-right">{formatPaise(r.taxable)}</td>
                      <td className="py-2 text-right">{formatPaise(r.cgst + r.sgst)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </main>
  );
}

export default function GstReportPage() {
  return (
    <RequirePermission permission="fees:collect">
      <GstContent />
    </RequirePermission>
  );
}
