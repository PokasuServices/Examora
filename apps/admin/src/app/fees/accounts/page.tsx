"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Search, Wallet } from "lucide-react";
import { useAuth } from "@examora/auth-client";
import type { FeeAccountSummary } from "@examora/types";
import { Button, Input } from "@examora/ui";
import { money, shortDate, StandingChip, useAsync } from "@/components/fees-ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { SelectField } from "@/components/ui/select-field";
import { Skeleton } from "@/components/ui/skeleton";
import { useFeesApi } from "@/lib/fees-api";

const TABS = [
  ["", "Open"],
  ["OVERDUE", "Overdue"],
  ["ON_TRACK", "On track"],
  ["PAID_UP", "Paid up"],
  ["CANCELLED", "Cancelled"],
] as const;

function Row({ a, showCentre }: { a: FeeAccountSummary; showCentre: boolean }) {
  return (
    <tr className="border-t border-neutral-100 dark:border-neutral-800">
      <th scope="row" className="py-3 pr-3 text-left font-normal">
        <Link
          href={`/fees/accounts/${a.id}`}
          className="font-medium text-neutral-800 hover:underline dark:text-white/90"
        >
          {a.student.name}
        </Link>
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          {a.title}
          {a.cohort ? ` · ${a.cohort.name}` : ""}
          {showCentre ? ` · ${a.instituteName}` : ""}
        </p>
      </th>
      <td className="py-3 pr-3 text-right tabular-nums">{money(a.net)}</td>
      <td className="py-3 pr-3 text-right tabular-nums">{money(a.paid)}</td>
      <td className="py-3 pr-3 text-right tabular-nums">
        {a.overdue ? (
          <span className="font-medium text-danger-700 dark:text-danger-400">
            {money(a.overdue)}
          </span>
        ) : (
          <span className="text-neutral-400">—</span>
        )}
      </td>
      <td className="py-3 pr-3 text-sm text-neutral-600 dark:text-neutral-400">
        {a.nextDue ? `${money(a.nextDue.amount)} on ${shortDate(a.nextDue.date, false)}` : "—"}
      </td>
      <td className="py-3 text-right">
        <StandingChip standing={a.standing} />
      </td>
    </tr>
  );
}

/** Phones: one card per student instead of a table that scrolls sideways. */
function PhoneRow({ a, showCentre }: { a: FeeAccountSummary; showCentre: boolean }) {
  return (
    <li className="border-t border-neutral-100 py-3 first:border-t-0 dark:border-neutral-800">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            href={`/fees/accounts/${a.id}`}
            className="font-medium text-neutral-800 hover:underline dark:text-white/90"
          >
            {a.student.name}
          </Link>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {a.title}
            {a.cohort ? ` · ${a.cohort.name}` : ""}
            {showCentre ? ` · ${a.instituteName}` : ""}
          </p>
        </div>
        <StandingChip standing={a.standing} />
      </div>
      <p className="mt-1.5 text-sm tabular-nums text-neutral-700 dark:text-neutral-300">
        Paid {money(a.paid)} of {money(a.net)}
        {a.overdue ? (
          <span className="font-medium text-danger-700 dark:text-danger-400">
            {" "}
            · {money(a.overdue)} overdue
          </span>
        ) : null}
      </p>
      {a.nextDue ? (
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          Next: {money(a.nextDue.amount)} on {shortDate(a.nextDue.date, false)}
        </p>
      ) : null}
    </li>
  );
}

function AccountsContent() {
  const api = useFeesApi();
  const router = useRouter();
  const params = useSearchParams();
  const { user } = useAuth();
  const standing = params.get("standing") ?? "";
  const [q, setQ] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [centre, setCentre] = React.useState("");
  const options = useAsync(() => api.options(), []);
  const { data, status, reload } = useAsync(
    () =>
      api.accounts({
        standing: standing || undefined,
        q: search || undefined,
        instituteId: centre || undefined,
      }),
    [standing, search, centre],
  );
  const headOffice = !user?.institute;
  const centres = options.data?.centres ?? [];

  React.useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const rows = data ?? [];
  const totals = rows.reduce(
    (t, a) => ({ net: t.net + a.net, paid: t.paid + a.paid, overdue: t.overdue + a.overdue }),
    { net: 0, paid: 0, overdue: 0 },
  );

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Student fees"
        subtitle="Each student's fee, what they've paid and what's next. Open one to take a payment."
        actions={
          <Link href="/fees/accounts/new">
            <Button size="sm">
              <Plus size={16} aria-hidden="true" /> Apply a fee
            </Button>
          </Link>
        }
      />
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Show">
          {TABS.map(([key, label]) => (
            <button
              key={label}
              type="button"
              role="tab"
              aria-selected={standing === key}
              onClick={() =>
                router.replace(key ? `/fees/accounts?standing=${key}` : "/fees/accounts")
              }
              className={
                standing === key
                  ? "rounded-full bg-primary-600 px-3 py-1.5 text-sm font-medium text-white"
                  : "rounded-full px-3 py-1.5 text-sm font-medium text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-white/5"
              }
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          {headOffice && centres.length > 1 ? (
            <div className="sm:w-56">
              <SelectField
                id="fee-centre"
                label="Centre"
                value={centre}
                onChange={setCentre}
                options={[
                  { value: "", label: "All centres" },
                  ...centres.map((c) => ({ value: c.id, label: c.name })),
                ]}
              />
            </div>
          ) : null}
          <div className="relative sm:w-64">
            <Search
              size={16}
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
            />
            <Input
              aria-label="Search students"
              placeholder="Search students"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="pl-9"
            />
          </div>
        </div>
      </div>
      <Card>
        {status === "loading" ? (
          <Skeleton className="h-40 w-full" />
        ) : status === "error" ? (
          <RetryInline message="Couldn't load fee accounts" onRetry={reload} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Wallet}
            heading={search || standing ? "No students match" : "No fees applied yet"}
            body="Apply a fee plan to a student to set up their instalments."
            actionLabel={search || standing ? undefined : "Apply a fee"}
            actionHref={search || standing ? undefined : "/fees/accounts/new"}
          />
        ) : (
          <>
            <ul className="sm:hidden" aria-label="Student fee accounts">
              {rows.map((a) => (
                <PhoneRow key={a.id} a={a} showCentre={headOffice} />
              ))}
              <li className="border-t-2 border-neutral-200 pt-3 text-sm font-medium tabular-nums dark:border-neutral-700">
                {rows.length} student{rows.length === 1 ? "" : "s"} · paid {money(totals.paid)} of{" "}
                {money(totals.net)}
                {totals.overdue ? ` · ${money(totals.overdue)} overdue` : ""}
              </li>
            </ul>
            <div className="relative hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[48rem] text-sm">
                <caption className="sr-only">Student fee accounts</caption>
                <thead>
                  <tr className="text-left text-xs text-neutral-500 dark:text-neutral-400">
                    <th scope="col" className="pb-2 font-medium">
                      Student
                    </th>
                    <th scope="col" className="pb-2 pr-3 text-right font-medium">
                      Fee
                    </th>
                    <th scope="col" className="pb-2 pr-3 text-right font-medium">
                      Paid
                    </th>
                    <th scope="col" className="pb-2 pr-3 text-right font-medium">
                      Overdue
                    </th>
                    <th scope="col" className="pb-2 pr-3 font-medium">
                      Next due
                    </th>
                    <th scope="col" className="pb-2 text-right font-medium">
                      <span className="sr-only">Standing</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((a) => (
                    <Row key={a.id} a={a} showCentre={headOffice} />
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-neutral-200 text-sm font-medium dark:border-neutral-700">
                    <th scope="row" className="pt-3 text-left">
                      {rows.length} student{rows.length === 1 ? "" : "s"}
                    </th>
                    <td className="pt-3 pr-3 text-right tabular-nums">{money(totals.net)}</td>
                    <td className="pt-3 pr-3 text-right tabular-nums">{money(totals.paid)}</td>
                    <td className="pt-3 pr-3 text-right tabular-nums">{money(totals.overdue)}</td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        )}
      </Card>
    </main>
  );
}

export default function FeeAccountsPage() {
  return (
    <RequirePermission permission="fees:collect">
      <React.Suspense fallback={null}>
        <AccountsContent />
      </React.Suspense>
    </RequirePermission>
  );
}
