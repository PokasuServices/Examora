"use client";

import * as React from "react";
import Link from "next/link";
import { CreditCard, RefreshCw } from "lucide-react";
import { ApiError, useAuth } from "@examora/auth-client";
import type { FeeOnlineRow } from "@examora/types";
import { Button, FieldError } from "@examora/ui";
import { money, useAsync } from "@/components/fees-ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { SelectField } from "@/components/ui/select-field";
import { Skeleton } from "@/components/ui/skeleton";
import { useFeesApi } from "@/lib/fees-api";

const FILTERS = [
  ["ALL", "All"],
  ["PAID", "Paid"],
  ["CREATED", "Not finished"],
  ["FAILED", "Failed"],
  ["REFUND", "To refund"],
] as const;

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });

/** An unfinished payment older than this was most likely abandoned. */
const STALE_MS = 30 * 60_000;

function StatusChip({ r }: { r: FeeOnlineRow }) {
  if (r.status === "PAID")
    return r.excess > 0 ? (
      <Chip tone="warning">Paid · refund {money(r.excess)}</Chip>
    ) : (
      <Chip tone="success">Paid</Chip>
    );
  if (r.status === "FAILED") return <Chip tone="danger">Failed</Chip>;
  return Date.now() - new Date(r.createdAt).getTime() > STALE_MS ? (
    <Chip tone="neutral">Not finished</Chip>
  ) : (
    <Chip tone="primary">In progress</Chip>
  );
}

/** Online fee payments (phase 8, ADR-0031): what came in, and what didn't. */
function OnlineContent() {
  const api = useFeesApi();
  const { user } = useAuth();
  const [filter, setFilter] = React.useState<(typeof FILTERS)[number][0]>("ALL");
  const [centre, setCentre] = React.useState("");
  const [checking, setChecking] = React.useState<string | null>(null);
  const [note, setNote] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const headOffice = !user?.institute;
  const options = useAsync(() => api.options(), []);
  const { data, status, reload } = useAsync(
    () => api.online({ status: filter, instituteId: centre || undefined }),
    [filter, centre],
  );

  async function check(r: FeeOnlineRow) {
    setChecking(r.id);
    setError(null);
    setNote(null);
    try {
      const after = await api.checkOnline(r.id);
      setNote(
        after.status === "PAID"
          ? `Razorpay confirms ${r.student.name}'s ${money(r.amount)}: receipt ${after.receipt?.receiptNo} issued.`
          : after.status === "FAILED"
            ? `Razorpay says ${r.student.name}'s payment failed${after.failureReason ? `: ${after.failureReason}` : ""}.`
            : `Razorpay has no completed payment for this yet.`,
      );
      reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't reach Razorpay");
    } finally {
      setChecking(null);
    }
  }

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Online payments"
        subtitle="Fees paid by students and parents from their own login. Paid ones already have a receipt; this is for following up the rest."
      />
      <Card
        density="compact"
        className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between"
      >
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Show">
          {FILTERS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              onClick={() => setFilter(key)}
              className={
                filter === key
                  ? "rounded-full bg-primary-600 px-3 py-1.5 text-sm font-medium text-white"
                  : "rounded-full px-3 py-1.5 text-sm font-medium text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-white/5"
              }
            >
              {label}
            </button>
          ))}
        </div>
        {headOffice && (options.data?.centres.length ?? 0) > 1 ? (
          <div className="md:w-52">
            <SelectField
              id="online-centre"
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

      {note ? (
        <p
          role="status"
          className="rounded-md bg-success-50 px-4 py-3 text-sm text-success-800 dark:bg-success-500/10 dark:text-success-300"
        >
          {note}
        </p>
      ) : null}
      {error ? <FieldError>{error}</FieldError> : null}

      {status === "loading" ? (
        <Skeleton className="h-40 w-full" />
      ) : status === "error" || !data ? (
        <RetryInline message="Couldn't load online payments" onRetry={reload} />
      ) : (
        <>
          <div className="flex flex-wrap gap-3">
            <div className="rounded-card border border-neutral-200 bg-white px-4 py-3 shadow-soft dark:border-neutral-800 dark:bg-neutral-900">
              <p className="text-xs uppercase tracking-wide text-neutral-500">Paid online</p>
              <p className="text-xl font-semibold tabular-nums text-neutral-800 dark:text-white/90">
                {money(data.paid)}
              </p>
            </div>
            {data.toRefund > 0 ? (
              <div className="rounded-card border border-warning-200 bg-warning-50 px-4 py-3 dark:border-warning-500/30 dark:bg-warning-500/10">
                <p className="text-xs uppercase tracking-wide text-warning-800 dark:text-warning-300">
                  To refund
                </p>
                <p className="text-xl font-semibold tabular-nums text-warning-900 dark:text-warning-200">
                  {money(data.toRefund)}
                </p>
              </div>
            ) : null}
          </div>
          {filter === "REFUND" && data.rows.length ? (
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              These families paid online more than they still owed, usually because they also paid
              at the office. Refund the difference from the Razorpay dashboard (Payments → the
              payment id → Refund).
            </p>
          ) : null}
          <Card>
            {data.rows.length === 0 ? (
              <EmptyState
                icon={CreditCard}
                heading="Nothing here"
                body="Online payments appear here once students or parents start paying from their login."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="table-stack w-full text-sm">
                  <caption className="sr-only">Online payments</caption>
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-neutral-500">
                      <th scope="col" className="py-2 pr-3 font-medium">
                        Started
                      </th>
                      <th scope="col" className="py-2 pr-3 font-medium">
                        Student
                      </th>
                      <th scope="col" className="py-2 pr-3 font-medium">
                        Paid by
                      </th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">
                        Amount
                      </th>
                      <th scope="col" className="py-2 pr-3 font-medium">
                        Status
                      </th>
                      <th scope="col" className="py-2 font-medium">
                        <span className="sr-only">Receipt or action</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((r) => (
                      <tr
                        key={r.id}
                        className="border-t border-neutral-100 align-top dark:border-neutral-800"
                      >
                        <td className="py-3 pr-3 whitespace-nowrap text-neutral-600 dark:text-neutral-400">
                          {when(r.createdAt)}
                        </td>
                        <td className="py-3 pr-3">
                          <Link
                            href={`/fees/accounts/${r.accountId}`}
                            className="font-medium text-neutral-800 hover:underline dark:text-white/90"
                          >
                            {r.student.name}
                          </Link>
                          <p className="text-xs text-neutral-500">
                            {r.accountTitle} · {r.instituteName}
                          </p>
                        </td>
                        <td className="py-3 pr-3 text-neutral-700 dark:text-neutral-300">
                          {r.payer
                            ? r.payer.isParent
                              ? `${r.payer.name} (parent)`
                              : r.payer.name
                            : "—"}
                        </td>
                        <td className="py-3 pr-3 text-right font-medium tabular-nums">
                          {money(r.amount)}
                        </td>
                        <td className="py-3 pr-3">
                          <StatusChip r={r} />
                          {r.failureReason ? (
                            <p className="mt-1 text-xs text-neutral-500">{r.failureReason}</p>
                          ) : null}
                          {r.provider === "TEST" ? (
                            <p className="mt-1 text-xs text-neutral-500">Practice payment</p>
                          ) : r.gatewayPaymentId ? (
                            <p className="mt-1 font-mono text-[11px] text-neutral-400">
                              {r.gatewayPaymentId}
                            </p>
                          ) : null}
                        </td>
                        <td className="py-3 text-right">
                          {r.receipt ? (
                            <Link
                              href={`/fees/receipts/${r.receipt.id}`}
                              className="font-mono text-xs font-medium text-primary-700 hover:underline dark:text-primary-300"
                            >
                              {r.receipt.receiptNo}
                            </Link>
                          ) : r.provider === "RAZORPAY" ? (
                            <Button
                              size="xss"
                              variant="ghost"
                              loading={checking === r.id}
                              onClick={() => void check(r)}
                            >
                              <RefreshCw size={13} aria-hidden="true" /> Check with Razorpay
                            </Button>
                          ) : null}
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

export default function OnlinePaymentsPage() {
  return (
    <RequirePermission permission="fees:collect">
      <OnlineContent />
    </RequirePermission>
  );
}
