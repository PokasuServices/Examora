"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Handshake, Wallet } from "lucide-react";
import { ApiError, useAuth } from "@examora/auth-client";
import {
  type FamilyInbox,
  LEAVE_TYPES,
  type LeaveStatus,
  type LeaveView,
  type MyFeesView,
  type MyPtmView,
  type ParentChildView,
} from "@examora/types";
import { Button, FieldError, Input, Label } from "@examora/ui";
import { FamilyMessages } from "@/components/family-messages";
import { FeeAccountCard } from "@/components/fee-account-card";
import { PayOnlineButton } from "@/components/pay-online";
import { PtmBookingCard, ptmDayLong } from "@/components/ptm-booking-card";
import { RequireAuth } from "@/components/require-auth";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { SelectField } from "@/components/ui/select-field";
import { Skeleton } from "@/components/ui/skeleton";

const todayIso = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const day = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

const MARK: Record<string, { label: string; tone: "success" | "danger" | "warning" | "neutral" }> =
  {
    PRESENT: { label: "Present", tone: "success" },
    LATE: { label: "Late", tone: "warning" },
    ABSENT: { label: "Absent", tone: "danger" },
    EXCUSED: { label: "On leave", tone: "neutral" },
  };

const LEAVE: Record<
  LeaveStatus,
  { label: string; tone: "warning" | "success" | "danger" | "neutral" }
> = {
  PENDING: { label: "Waiting", tone: "warning" },
  APPROVED: { label: "Approved", tone: "success" },
  REJECTED: { label: "Not approved", tone: "danger" },
  CANCELLED: { label: "Withdrawn", tone: "neutral" },
};

function useLoad<T>(path: string | null) {
  const { request } = useAuth();
  const [data, setData] = React.useState<T | null>(null);
  const [status, setStatus] = React.useState<"idle" | "loading" | "ready" | "error">("idle");
  const load = React.useCallback(() => {
    if (!path) return;
    setStatus("loading");
    request<T>(path, { method: "GET" })
      .then((d) => {
        setData(d);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
  }, [request, path]);
  React.useEffect(() => load(), [load]);
  return { data, setData, status, load };
}

function Overview({ c }: { c: ParentChildView }) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold text-neutral-800 dark:text-white/90">
            Attendance
          </h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            {c.attendanceRate === null
              ? "No classes marked yet"
              : `${c.attendanceRate}% in the last 30 days`}
          </p>
        </div>
        {c.attendance.length === 0 ? (
          <p className="text-sm text-neutral-500">Nothing marked in the last 30 days.</p>
        ) : (
          <ul className="divide-y divide-neutral-100 text-sm dark:divide-neutral-800">
            {c.attendance.slice(0, 15).map((m, i) => (
              <li key={i} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0">
                  <p className="text-neutral-800 dark:text-white/90">
                    {day(m.date)} · <span className="tabular-nums">{m.time}</span>
                  </p>
                  <p className="truncate text-xs text-neutral-500">
                    {m.batch}
                    {m.topic ? ` · ${m.topic}` : ""}
                  </p>
                </div>
                <Chip tone={MARK[m.status]?.tone ?? "neutral"}>
                  {MARK[m.status]?.label ?? m.status}
                </Chip>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <div className="flex flex-col gap-6">
        <Card>
          <h2 className="mb-3 text-base font-semibold text-neutral-800 dark:text-white/90">
            Recent tests
          </h2>
          {c.results.length === 0 ? (
            <p className="text-sm text-neutral-500">No tests taken yet.</p>
          ) : (
            <ul className="divide-y divide-neutral-100 text-sm dark:divide-neutral-800">
              {c.results.map((r, i) => (
                <li key={i} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-neutral-800 dark:text-white/90">{r.title}</p>
                    <p className="text-xs text-neutral-500">{day(r.at)}</p>
                  </div>
                  <span
                    className={
                      r.passed === false
                        ? "font-semibold tabular-nums text-danger-700 dark:text-danger-400"
                        : "font-semibold tabular-nums text-neutral-800 dark:text-white/90"
                    }
                  >
                    {r.percentage}%
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <h2 className="mb-3 text-base font-semibold text-neutral-800 dark:text-white/90">
            Mentors
          </h2>
          {c.mentors.length === 0 ? (
            <p className="text-sm text-neutral-500">No mentor assigned yet.</p>
          ) : (
            <ul className="flex flex-col gap-1 text-sm">
              {c.mentors.map((m, i) => (
                <li key={i} className="text-neutral-800 dark:text-white/90">
                  {m.name} <span className="text-xs text-neutral-500">· {m.batch}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function Fees({ childId }: { childId: string }) {
  const { data, status, load } = useLoad<MyFeesView>(`/parent/children/${childId}/fees`);
  if (status === "loading" || status === "idle") return <Skeleton className="h-40 w-full" />;
  if (status === "error" || !data)
    return <RetryInline message="Couldn't load the fees" onRetry={load} />;
  if (!data.accounts.length)
    return (
      <Card>
        <EmptyState icon={Wallet} heading="No fees yet" body="The centre hasn't set up a fee." />
      </Card>
    );
  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        {data.online
          ? "Pay online or at the centre office; every receipt appears here."
          : "Pay at the centre office; every receipt appears here."}
      </p>
      {data.accounts.map((a) => (
        <FeeAccountCard
          key={a.id}
          a={a}
          receiptHref={(id) => `/parent/${childId}/receipts/${id}`}
          action={
            data.online && a.status === "ACTIVE" && a.balance > 0 ? (
              <PayOnlineButton
                a={a}
                online={data.online}
                apiBase={`/parent/children/${childId}/fees`}
                receiptHref={(id) => `/parent/${childId}/receipts/${id}`}
                onPaid={load}
              />
            ) : null
          }
        />
      ))}
    </div>
  );
}

function Meetings({ childId, guardianName }: { childId: string; guardianName: string }) {
  const { data, setData, status, load } = useLoad<MyPtmView>(`/parent/children/${childId}/ptm`);
  if (status === "loading" || status === "idle") return <Skeleton className="h-40 w-full" />;
  if (status === "error" || !data)
    return <RetryInline message="Couldn't load the meetings" onRetry={load} />;
  return (
    <div className="flex flex-col gap-6">
      {data.upcoming.length === 0 ? (
        <Card>
          <EmptyState
            icon={Handshake}
            heading="No parent–teacher meetings coming up"
            body="When the centre plans one, you'll be notified and can book here."
          />
        </Card>
      ) : (
        data.upcoming.map((u) => (
          <PtmBookingCard
            key={u.event.id}
            u={u}
            guardianName={guardianName}
            basePath={`/parent/children/${childId}/ptm`}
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
                  {p.event.title} · {ptmDayLong(p.event.date)}
                </p>
                <ul className="mt-1 flex flex-col gap-2">
                  {p.meetings.map((m, i) => (
                    <li key={i} className="text-sm text-neutral-700 dark:text-neutral-300">
                      {m.time} with {m.hostName}
                      {m.outcome === "NO_SHOW" ? (
                        <span className="text-neutral-500"> · missed</span>
                      ) : null}
                      {m.notes ? (
                        <p className="mt-1 rounded-md bg-neutral-50 px-3 py-2 dark:bg-white/5">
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
    </div>
  );
}

function Leave({ childId, firstName }: { childId: string; firstName: string }) {
  const { request } = useAuth();
  const { data, status, load } = useLoad<LeaveView[]>(`/parent/children/${childId}/leave`);
  const [form, setForm] = React.useState({
    type: "SICK",
    fromDate: todayIso(),
    toDate: todayIso(),
    reason: "",
  });
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [sent, setSent] = React.useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSent(false);
    try {
      await request(`/parent/children/${childId}/leave`, { method: "POST", body: form });
      setForm({ type: "SICK", fromDate: todayIso(), toDate: todayIso(), reason: "" });
      setSent(true);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't send the request");
    } finally {
      setSaving(false);
    }
  }

  async function withdraw(id: string) {
    try {
      await request(`/parent/children/${childId}/leave/${id}/cancel`, { method: "POST" });
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't withdraw it");
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <h2 className="text-base font-semibold text-neutral-800 dark:text-white/90">
            Ask for leave for {firstName}
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <SelectField
              id="pl-type"
              label="Reason"
              value={form.type}
              options={LEAVE_TYPES.map((t) => ({ value: t.key, label: t.label }))}
              onChange={(type) => setForm((f) => ({ ...f, type }))}
            />
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pl-from">From</Label>
              <Input
                id="pl-from"
                type="date"
                value={form.fromDate}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    fromDate: e.target.value,
                    toDate: f.toDate < e.target.value ? e.target.value : f.toDate,
                  }))
                }
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pl-to">To (last day)</Label>
              <Input
                id="pl-to"
                type="date"
                value={form.toDate}
                onChange={(e) => setForm((f) => ({ ...f, toDate: e.target.value }))}
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="pl-reason">A few words for the centre</Label>
            <Input
              id="pl-reason"
              value={form.reason}
              placeholder="Fever, family function, school exam…"
              onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
            />
          </div>
          {error ? <FieldError>{error}</FieldError> : null}
          <div className="flex items-center justify-end gap-3">
            {sent ? (
              <span role="status" className="text-sm text-success-700 dark:text-success-400">
                Sent. You&rsquo;ll be notified when it&rsquo;s decided.
              </span>
            ) : null}
            <Button type="submit" loading={saving} disabled={form.reason.trim().length < 3}>
              Send request
            </Button>
          </div>
        </form>
      </Card>
      <Card>
        <h2 className="mb-3 text-base font-semibold text-neutral-800 dark:text-white/90">
          Requests
        </h2>
        {status === "loading" || status === "idle" ? (
          <Skeleton className="h-20 w-full" />
        ) : status === "error" || !data ? (
          <RetryInline message="Couldn't load leave requests" onRetry={load} />
        ) : data.length === 0 ? (
          <p className="text-sm text-neutral-500">No leave asked for yet.</p>
        ) : (
          <ul className="divide-y divide-neutral-100 text-sm dark:divide-neutral-800">
            {data.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-neutral-800 dark:text-white/90">
                    {day(l.fromDate)}
                    {l.toDate !== l.fromDate ? ` – ${day(l.toDate)}` : ""} ·{" "}
                    {LEAVE_TYPES.find((t) => t.key === l.type)?.label ?? l.type}
                  </p>
                  <p className="text-xs text-neutral-500">
                    &ldquo;{l.reason}&rdquo;
                    {l.requestedBy
                      ? ` · asked by ${l.requestedBy.name}`
                      : ` · asked by ${firstName}`}
                    {l.decisionNote ? ` · “${l.decisionNote}”` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Chip tone={LEAVE[l.status].tone}>{LEAVE[l.status].label}</Chip>
                  {l.status === "PENDING" ? (
                    <Button size="xss" variant="ghost" onClick={() => void withdraw(l.id)}>
                      Withdraw
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function ChildContent() {
  const { childId } = useParams<{ childId: string }>();
  const { user } = useAuth();
  const modules = user?.client?.modules ?? [];
  const { data: c, status, load } = useLoad<ParentChildView>(`/parent/children/${childId}`);
  const tabs = [
    ["overview", "Attendance & tests"],
    ...(modules.includes("fees") ? [["fees", "Fees"]] : []),
    ...(modules.includes("ptm") ? [["meetings", "Meetings"]] : []),
    ["leave", "Leave"],
    ["messages", "Messages"],
  ] as [string, string][];
  const [tab, setTab] = React.useState("overview");
  const [openThread, setOpenThread] = React.useState<string | null>(null);
  const inbox = useLoad<FamilyInbox>(`/parent/children/${childId}/messages`);
  // A notification links here with ?tab=messages&thread=<id>.
  React.useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const wanted = q.get("tab");
    if (wanted && ["overview", "fees", "meetings", "leave", "messages"].includes(wanted))
      setTab(wanted);
    if (q.get("thread")) setOpenThread(q.get("thread"));
  }, []);

  if (status === "loading" || status === "idle") return <Skeleton className="h-96 w-full" />;
  if (status === "error" || !c)
    return <RetryInline message="Couldn't load this child" onRetry={load} />;
  const guardian = [user?.firstName, user?.lastName].filter(Boolean).join(" ");

  return (
    <main className="flex flex-col gap-6">
      <Link
        href="/parent"
        className="inline-flex items-center gap-1 text-sm font-medium text-primary-700 hover:underline dark:text-primary-300"
      >
        <ArrowLeft size={15} aria-hidden="true" /> My children
      </Link>
      <PageHeader
        title={c.name}
        subtitle={`${c.batches.join(", ") || "No batch yet"}${c.instituteName ? ` · ${c.instituteName}` : ""}`}
      />
      <div className="flex flex-wrap gap-1" role="tablist" aria-label={`About ${c.firstName}`}>
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={
              tab === key
                ? "rounded-full bg-primary-600 px-3 py-1.5 text-sm font-medium text-white"
                : "rounded-full px-3 py-1.5 text-sm font-medium text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-white/5"
            }
          >
            {label}
            {key === "meetings" && c.meetingsToBook ? (
              <span className="ml-1 rounded-full bg-warning-500 px-1.5 text-xs text-white">!</span>
            ) : null}
            {key === "messages" && inbox.data?.unread ? (
              <span className="ml-1 rounded-full bg-primary-600 px-1.5 text-xs text-white">
                {inbox.data.unread}
                <span className="sr-only"> new</span>
              </span>
            ) : null}
          </button>
        ))}
      </div>
      {tab === "overview" ? <Overview c={c} /> : null}
      {tab === "fees" ? <Fees childId={c.id} /> : null}
      {tab === "meetings" ? <Meetings childId={c.id} guardianName={guardian} /> : null}
      {tab === "leave" ? <Leave childId={c.id} firstName={c.firstName} /> : null}
      {tab === "messages" ? (
        <FamilyMessages
          childId={c.id}
          firstName={c.firstName}
          initialThread={openThread}
          onUnreadChange={inbox.load}
        />
      ) : null}
    </main>
  );
}

export default function ParentChildPage() {
  return (
    <RequireAuth>
      <ChildContent />
    </RequireAuth>
  );
}
