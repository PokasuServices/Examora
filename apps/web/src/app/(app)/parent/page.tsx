"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, CalendarCheck, ChevronRight, HeartHandshake, Wallet } from "lucide-react";
import { ApiError, useAuth } from "@examora/auth-client";
import {
  formatRupees,
  GUARDIAN_RELATIONS,
  type GuardianRelation,
  type ParentChildSummary,
  type ParentHomeView,
  type ParentJoinResult,
} from "@examora/types";
import { Button, FieldError, Input, Label } from "@examora/ui";
import { RequireAuth } from "@/components/require-auth";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { Skeleton } from "@/components/ui/skeleton";

const short = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-neutral-500 dark:text-neutral-400">{label}</p>
      <div className="text-sm font-medium text-neutral-800 dark:text-white/90">{children}</div>
    </div>
  );
}

function ChildCard({ c, modules }: { c: ParentChildSummary; modules: ParentHomeView["modules"] }) {
  const alerts: { tone: "danger" | "warning"; text: string; icon: typeof AlertTriangle }[] = [];
  if (c.recentAbsences)
    alerts.push({
      tone: "warning",
      icon: AlertTriangle,
      text: `Absent ${c.recentAbsences} time${c.recentAbsences === 1 ? "" : "s"} this week`,
    });
  if (c.fees?.overdue)
    alerts.push({
      tone: "danger",
      icon: Wallet,
      text: `${formatRupees(c.fees.overdue)} fee overdue`,
    });
  if (c.meetingsToBook)
    alerts.push({
      tone: "warning",
      icon: CalendarCheck,
      text: `Book a parent–teacher meeting`,
    });
  return (
    <Link
      href={`/parent/${c.id}`}
      className="block rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
    >
      <Card interactive className="flex h-full flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-neutral-800 dark:text-white/90">{c.name}</h2>
            <p className="text-sm text-neutral-500 dark:text-neutral-400">
              {c.batches.join(", ") || "No batch yet"}
              {c.instituteName ? ` · ${c.instituteName}` : ""}
            </p>
          </div>
          <ChevronRight size={18} aria-hidden="true" className="mt-1 text-neutral-400" />
        </div>
        {alerts.length ? (
          <ul className="flex flex-wrap gap-2">
            {alerts.map((a) => (
              <li key={a.text}>
                <Chip tone={a.tone}>
                  <a.icon size={13} aria-hidden="true" className="mr-1" /> {a.text}
                </Chip>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Fact label="Attendance (30 days)">
            {c.attendanceRate === null ? (
              "—"
            ) : (
              <span className={c.attendanceRate < 75 ? "text-danger-700 dark:text-danger-400" : ""}>
                {c.attendanceRate}%
              </span>
            )}
          </Fact>
          <Fact label="Latest test">
            {c.latestResult ? `${c.latestResult.percentage}%` : "—"}
            {c.latestResult ? (
              <span className="block truncate text-xs font-normal text-neutral-500">
                {c.latestResult.title}
              </span>
            ) : null}
          </Fact>
          {modules.fees ? (
            <Fact label="Fees">
              {!c.fees ? (
                "—"
              ) : c.fees.balance === 0 ? (
                <span className="text-success-700 dark:text-success-400">Paid in full</span>
              ) : c.fees.nextDue ? (
                <>
                  {formatRupees(c.fees.nextDue.amount)}
                  <span className="block text-xs font-normal text-neutral-500">
                    due {short(c.fees.nextDue.date)}
                  </span>
                </>
              ) : (
                formatRupees(c.fees.balance)
              )}
            </Fact>
          ) : null}
          {modules.ptm ? (
            <Fact label="Next meeting">
              {c.nextMeeting ? (
                <>
                  {short(c.nextMeeting.date)}, {c.nextMeeting.time}
                  <span className="block text-xs font-normal text-neutral-500">
                    with {c.nextMeeting.hostName}
                  </span>
                </>
              ) : (
                "—"
              )}
            </Fact>
          ) : null}
        </div>
      </Card>
    </Link>
  );
}

/** A parent's home (phase 7, ADR-0030): each child at a glance. */
/** Another child, with the code their centre gave (phase 12, ADR-0035). */
function AddChild({ onAdded }: { onAdded: (name: string) => void }) {
  const { request, refreshSession } = useAuth();
  const [code, setCode] = React.useState("");
  const [relation, setRelation] = React.useState<GuardianRelation>("MOTHER");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await request<ParentJoinResult>("/parent/children/add", {
        method: "POST",
        body: { code, relation },
      });
      setCode("");
      // A child at another centre changes which centres this login covers.
      await refreshSession();
      onAdded(r.child);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't add your child");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card>
      <form onSubmit={add} className="flex flex-col gap-3">
        <div>
          <h2 className="text-base font-semibold text-neutral-800 dark:text-white/90">
            Add a child
          </h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Enter the invite code from your child&rsquo;s centre.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
          <div>
            <Label htmlFor="add-code">Invite code</Label>
            <Input
              id="add-code"
              value={code}
              autoComplete="off"
              placeholder="KV7Q-M2XD"
              className="font-mono uppercase tracking-widest"
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
          </div>
          <div>
            <Label htmlFor="add-relation">You are their</Label>
            <select
              id="add-relation"
              value={relation}
              onChange={(e) => setRelation(e.target.value as GuardianRelation)}
              className="h-10 w-full rounded-md border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-neutral-900"
            >
              {GUARDIAN_RELATIONS.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          <Button
            type="submit"
            size="sm"
            loading={busy}
            disabled={code.replace(/[^A-Z0-9]/g, "").length !== 8}
          >
            Add
          </Button>
        </div>
        {error ? <FieldError>{error}</FieldError> : null}
      </form>
    </Card>
  );
}

function ParentHome() {
  const { request, user } = useAuth();
  const [data, setData] = React.useState<ParentHomeView | null>(null);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const [added, setAdded] = React.useState<string | null>(null);
  const load = React.useCallback(() => {
    setStatus("loading");
    request<ParentHomeView>("/parent", { method: "GET" })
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
        title={`Hello${user?.firstName ? `, ${user.firstName}` : ""}`}
        subtitle="How your children are doing: attendance, tests, fees and meetings."
      />
      {status === "loading" ? (
        <Skeleton className="h-48 w-full" />
      ) : status === "error" || !data ? (
        <RetryInline message="Couldn't load your children's details" onRetry={load} />
      ) : data.children.length === 0 ? (
        <Card>
          <EmptyState
            icon={HeartHandshake}
            heading="No children linked yet"
            body="Add your child below with the invite code from their centre, or ask the centre to link you."
          />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {data.children.map((c) => (
            <ChildCard key={c.id} c={c} modules={data.modules} />
          ))}
        </div>
      )}
      {added ? (
        <p
          role="status"
          className="rounded-md bg-success-50 px-4 py-3 text-sm text-success-800 dark:bg-success-500/10 dark:text-success-300"
        >
          {added} is now linked to your login.
        </p>
      ) : null}
      {status === "ready" ? (
        <AddChild
          onAdded={(name) => {
            setAdded(name);
            load();
          }}
        />
      ) : null}
    </main>
  );
}

export default function ParentPage() {
  return (
    <RequireAuth>
      <ParentHome />
    </RequireAuth>
  );
}
