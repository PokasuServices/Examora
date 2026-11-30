"use client";

import type * as React from "react";
import Link from "next/link";
import {
  formatRupees,
  PAYMENT_MODES,
  type FeeAccountView,
  type InstalmentStatus,
} from "@examora/types";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";

const day = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

const STATUS: Record<
  InstalmentStatus,
  { label: string; tone: "success" | "danger" | "warning" | "neutral" }
> = {
  PAID: { label: "Paid", tone: "success" },
  PART_PAID: { label: "Part paid", tone: "warning" },
  UPCOMING: { label: "Upcoming", tone: "neutral" },
  OVERDUE: { label: "Overdue", tone: "danger" },
};

/** One fee account: progress, instalments and receipts (students and parents). */
export function FeeAccountCard({
  a,
  receiptHref,
  action,
}: {
  a: FeeAccountView;
  receiptHref: (paymentId: string) => string;
  /** E.g. "Pay online". */
  action?: React.ReactNode;
}) {
  const pct = a.net ? Math.round((a.paid / a.net) * 100) : 0;
  return (
    <Card className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-neutral-800 dark:text-white/90">{a.title}</h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {a.instituteName}
            {a.cohort ? ` · ${a.cohort.name}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {a.status === "CANCELLED" ? (
            <Chip tone="neutral">Cancelled</Chip>
          ) : a.standing === "PAID_UP" ? (
            <Chip tone="success">Paid in full</Chip>
          ) : a.standing === "OVERDUE" ? (
            <Chip tone="danger">{formatRupees(a.overdue)} overdue</Chip>
          ) : (
            <Chip tone="primary">On track</Chip>
          )}
          {action}
        </div>
      </div>

      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
          <p className="text-neutral-700 dark:text-neutral-300">
            Paid <strong className="tabular-nums">{formatRupees(a.paid)}</strong> of{" "}
            <span className="tabular-nums">{formatRupees(a.net)}</span>
            {a.discount ? (
              <span className="text-xs text-neutral-500">
                {" "}
                (after a {formatRupees(a.discount)} {a.discountReason?.toLowerCase() ?? "discount"})
              </span>
            ) : null}
          </p>
          {a.nextDue ? (
            <p className="text-neutral-700 dark:text-neutral-300">
              Next: <strong className="tabular-nums">{formatRupees(a.nextDue.amount)}</strong> by{" "}
              {day(a.nextDue.date)}
            </p>
          ) : null}
        </div>
        <div
          className="mt-2 h-2 overflow-hidden rounded-full bg-neutral-100 dark:bg-white/10"
          role="progressbar"
          aria-label="Fee paid so far"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <div className="h-full rounded-full bg-primary-600" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <h3 className="mb-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">
            Instalments
          </h3>
          <table className="w-full text-sm">
            <caption className="sr-only">Instalments for {a.title}</caption>
            <tbody>
              {a.instalments.map((i) => (
                <tr key={i.id} className="border-t border-neutral-100 dark:border-neutral-800">
                  <th scope="row" className="py-2 pr-3 text-left font-normal">
                    <span className="text-neutral-800 dark:text-white/90">{i.label}</span>
                    <p className="text-xs text-neutral-500">Due {day(i.dueDate)}</p>
                  </th>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {formatRupees(i.amount)}
                    {i.status === "PART_PAID" || (i.status === "OVERDUE" && i.paid) ? (
                      <p className="text-xs text-neutral-500">{formatRupees(i.balance)} left</p>
                    ) : null}
                  </td>
                  <td className="py-2 text-right">
                    <Chip tone={STATUS[i.status].tone}>{STATUS[i.status].label}</Chip>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <h3 className="mb-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">
            Receipts
          </h3>
          {a.payments.length === 0 ? (
            <p className="text-sm text-neutral-500 dark:text-neutral-400">No payments yet.</p>
          ) : (
            <ul className="divide-y divide-neutral-100 text-sm dark:divide-neutral-800">
              {a.payments.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                  <div>
                    <Link
                      href={receiptHref(p.id)}
                      className="font-mono text-xs font-medium text-primary-700 hover:underline dark:text-primary-300"
                    >
                      {p.receiptNo}
                    </Link>
                    <p className="text-xs text-neutral-500">
                      {day(p.paidOn)} ·{" "}
                      {PAYMENT_MODES.find((m) => m.key === p.mode)?.label ?? p.mode}
                    </p>
                  </div>
                  {p.status === "VOID" ? (
                    <span className="flex items-center gap-2">
                      <Chip tone="neutral">Cancelled</Chip>
                      <span className="tabular-nums text-neutral-400 line-through">
                        {formatRupees(p.amount)}
                      </span>
                    </span>
                  ) : (
                    <span className="font-medium tabular-nums text-neutral-800 dark:text-white/90">
                      {formatRupees(p.amount)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Card>
  );
}
