"use client";

import * as React from "react";
import { AlertTriangle, MessageCircle, Smartphone } from "lucide-react";
import { ApiError } from "@examora/auth-client";
import {
  MESSAGE_TOPICS,
  type MessageAudience,
  type MessageTopic,
  type MessagingSettingsView,
  type TextChannel,
  type TextMessageLog,
  type TextMessageStatus,
} from "@examora/types";
import { Button, FieldError } from "@examora/ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganisationApi } from "@/lib/organisation-api";

const STATUS: Record<
  TextMessageStatus,
  { label: string; tone: "success" | "danger" | "warning" | "neutral" | "primary" }
> = {
  SENT: { label: "Sent", tone: "success" },
  LOGGED: { label: "Logged only", tone: "neutral" },
  QUEUED: { label: "Sending", tone: "primary" },
  FAILED: { label: "Failed", tone: "danger" },
  SKIPPED: { label: "Not sent", tone: "warning" },
};

const REASONS: Record<string, string> = {
  no_mobile_number: "No mobile number",
  monthly_limit_reached: "Monthly allowance used up",
  channel_opted_out: "Turned off texts in their settings",
  category_muted: "Muted this kind of alert",
  dnd_window: "Quiet hours",
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });

function Usage({ s }: { s: MessagingSettingsView }) {
  const { sent, limit, failed, skipped } = s.usage;
  const pct = limit ? Math.min(100, Math.round((sent / limit) * 100)) : 0;
  const month = new Date(`${s.usage.month}-01T00:00:00Z`).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-neutral-800 dark:text-white/90">{month}</h2>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          <strong className="text-lg tabular-nums text-neutral-800 dark:text-white/90">
            {sent}
          </strong>
          {limit !== null ? <> of {limit.toLocaleString("en-IN")} texts</> : " texts (no limit)"}
        </p>
      </div>
      {limit !== null ? (
        <div
          className="h-2 overflow-hidden rounded-full bg-neutral-100 dark:bg-white/10"
          role="progressbar"
          aria-label="Monthly allowance used"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <div
            className={
              pct >= 90
                ? "h-full rounded-full bg-warning-500"
                : "h-full rounded-full bg-primary-600"
            }
            style={{ width: `${pct}%` }}
          />
        </div>
      ) : null}
      <p className="text-xs text-neutral-500 dark:text-neutral-400">
        {failed} failed · {skipped} not sent (no mobile number, allowance used up, or turned off by
        the person). The allowance comes with your Examora plan.
      </p>
    </Card>
  );
}

function MessagesContent() {
  const api = useOrganisationApi();
  const [s, setS] = React.useState<MessagingSettingsView | null>(null);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const [channel, setChannel] = React.useState<TextChannel>("SMS");
  const [parents, setParents] = React.useState<MessageTopic[]>([]);
  const [students, setStudents] = React.useState<MessageTopic[]>([]);
  const [saving, setSaving] = React.useState(false);
  const [saved, setSaved] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [log, setLog] = React.useState<TextMessageLog | null>(null);
  const [logFilter, setLogFilter] = React.useState<"" | "FAILED" | "SKIPPED">("");

  const load = React.useCallback(() => {
    setStatus("loading");
    api
      .messaging()
      .then((v) => {
        setS(v);
        setChannel(v.channel);
        setParents(v.parentTopics);
        setStudents(v.studentTopics);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  React.useEffect(() => load(), [load]);
  React.useEffect(() => {
    api
      .messageLog(logFilter || undefined)
      .then(setLog)
      .catch(() => setLog({ rows: [] }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logFilter]);

  function toggle(audience: MessageAudience, topic: MessageTopic, on: boolean) {
    const [list, set] = audience === "parent" ? [parents, setParents] : [students, setStudents];
    set(on ? [...list, topic] : list.filter((t) => t !== topic));
    setSaved(false);
  }

  async function save() {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const v = await api.updateMessaging({
        channel,
        parentTopics: parents,
        studentTopics: students,
      });
      setS(v);
      setSaved(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save the settings");
    } finally {
      setSaving(false);
    }
  }

  if (status === "loading") return <Skeleton className="h-96 w-full" />;
  if (status === "error" || !s)
    return <RetryInline message="Couldn't load the text message settings" onRetry={load} />;

  const ready = channel === "WHATSAPP" ? s.providerReady.whatsapp : s.providerReady.sms;

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Text messages"
        subtitle="Choose which alerts also go to parents' and students' phones by SMS or WhatsApp. Everyone still gets them in the app."
      />

      {!s.licensed ? (
        <Card>
          <EmptyState
            icon={Smartphone}
            heading="SMS & WhatsApp isn't in your plan"
            body="Ask Examora to add it. Your plan then comes with a monthly allowance of texts."
          />
        </Card>
      ) : (
        <>
          {!ready ? (
            <p className="flex items-start gap-2 rounded-md bg-warning-50 px-4 py-3 text-sm text-warning-800 dark:bg-warning-500/10 dark:text-warning-300">
              <AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
              Examora hasn&rsquo;t connected the {channel === "WHATSAPP" ? "WhatsApp" : "SMS"}{" "}
              service on this server yet, so texts are written to the server log instead of being
              sent. Everything else works as it will when live.
            </p>
          ) : null}

          <Usage s={s} />

          <Card className="flex flex-col gap-5">
            <div>
              <h2 className="text-base font-semibold text-neutral-800 dark:text-white/90">
                Send by
              </h2>
              <fieldset className="mt-3 grid gap-2 sm:grid-cols-2">
                <legend className="sr-only">Send by</legend>
                {(
                  [
                    ["SMS", "SMS", "Reaches every mobile. Best for short alerts.", Smartphone],
                    [
                      "WHATSAPP",
                      "WhatsApp",
                      "Falls back to SMS when the number has no WhatsApp.",
                      MessageCircle,
                    ],
                  ] as const
                ).map(([key, label, hint, Icon]) => (
                  <label
                    key={key}
                    aria-label={`${label}: ${hint}`}
                    className={`flex cursor-pointer gap-3 rounded-md border p-3 text-sm ${
                      channel === key
                        ? "border-primary-500 bg-primary-50 dark:bg-primary-500/10"
                        : "border-neutral-200 dark:border-neutral-700"
                    }`}
                  >
                    <input
                      type="radio"
                      name="text-channel"
                      checked={channel === key}
                      onChange={() => {
                        setChannel(key);
                        setSaved(false);
                      }}
                      className="mt-1 accent-primary-600"
                    />
                    <span>
                      <span className="flex items-center gap-1.5 font-medium text-neutral-800 dark:text-white/90">
                        <Icon size={15} aria-hidden="true" /> {label}
                      </span>
                      <span className="text-xs text-neutral-500 dark:text-neutral-400">{hint}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
            </div>

            <div>
              <h2 className="text-base font-semibold text-neutral-800 dark:text-white/90">
                What goes by text
              </h2>
              <div className="mt-3 overflow-x-auto">
                <table className="table-stack w-full text-sm">
                  <caption className="sr-only">
                    Alerts sent by text, to parents and to students
                  </caption>
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-neutral-500">
                      <th scope="col" className="py-2 pr-3 font-medium">
                        Alert
                      </th>
                      <th scope="col" className="w-28 py-2 pr-3 text-center font-medium">
                        Parents
                      </th>
                      <th scope="col" className="w-28 py-2 text-center font-medium">
                        Students
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {MESSAGE_TOPICS.map((t) => (
                      <tr
                        key={t.key}
                        className="border-t border-neutral-100 dark:border-neutral-800"
                      >
                        <th scope="row" className="py-3 pr-3 text-left font-normal">
                          <span className="font-medium text-neutral-800 dark:text-white/90">
                            {t.label}
                          </span>
                          <p className="text-xs text-neutral-500">{t.hint}</p>
                        </th>
                        {(["parent", "student"] as const).map((aud) => {
                          const allowed = (t.audiences as readonly string[]).includes(aud);
                          const list = aud === "parent" ? parents : students;
                          return (
                            <td key={aud} className="py-3 text-center">
                              {allowed ? (
                                <input
                                  type="checkbox"
                                  className="size-4 rounded border-neutral-300 text-primary-600"
                                  aria-label={`${t.label} to ${aud === "parent" ? "parents" : "students"}`}
                                  checked={list.includes(t.key)}
                                  onChange={(e) => toggle(aud, t.key, e.target.checked)}
                                />
                              ) : (
                                <span
                                  className="text-neutral-300 dark:text-neutral-600"
                                  aria-label="Not offered"
                                >
                                  —
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {s.withoutPhone.parents + s.withoutPhone.students > 0 ? (
                <p className="mt-3 text-xs text-neutral-500 dark:text-neutral-400">
                  {s.withoutPhone.parents} parent{s.withoutPhone.parents === 1 ? "" : "s"} and{" "}
                  {s.withoutPhone.students} student{s.withoutPhone.students === 1 ? "" : "s"} have
                  no mobile number, so they won&rsquo;t get texts. Add numbers under Centre →
                  Parents or the student&rsquo;s profile.
                </p>
              ) : null}
            </div>

            {error ? <FieldError>{error}</FieldError> : null}
            <div className="flex items-center justify-end gap-3">
              {saved ? (
                <span role="status" className="text-sm text-success-700 dark:text-success-400">
                  Saved
                </span>
              ) : null}
              <Button size="sm" loading={saving} onClick={() => void save()}>
                Save
              </Button>
            </div>
          </Card>

          <Card className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-neutral-800 dark:text-white/90">
                Recent texts
              </h2>
              <div className="flex gap-1" role="tablist" aria-label="Show">
                {(
                  [
                    ["", "All"],
                    ["FAILED", "Failed"],
                    ["SKIPPED", "Not sent"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key || "all"}
                    type="button"
                    role="tab"
                    aria-selected={logFilter === key}
                    onClick={() => setLogFilter(key)}
                    className={
                      logFilter === key
                        ? "rounded-full bg-primary-600 px-3 py-1 text-sm font-medium text-white"
                        : "rounded-full px-3 py-1 text-sm font-medium text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-white/5"
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {!log ? (
              <Skeleton className="h-24 w-full" />
            ) : log.rows.length === 0 ? (
              <p className="text-sm text-neutral-500">No texts yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="table-stack w-full text-sm">
                  <caption className="sr-only">Recent text messages</caption>
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-neutral-500">
                      <th scope="col" className="py-2 pr-3 font-medium">
                        When
                      </th>
                      <th scope="col" className="py-2 pr-3 font-medium">
                        To
                      </th>
                      <th scope="col" className="py-2 pr-3 font-medium">
                        Alert
                      </th>
                      <th scope="col" className="py-2 font-medium">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {log.rows.map((r) => (
                      <tr
                        key={r.id}
                        className="border-t border-neutral-100 align-top dark:border-neutral-800"
                      >
                        <td className="whitespace-nowrap py-2 pr-3 text-neutral-600 dark:text-neutral-400">
                          {when(r.at)}
                        </td>
                        <td className="py-2 pr-3">
                          <span className="text-neutral-800 dark:text-white/90">
                            {r.recipient.name}
                          </span>
                          <span className="text-xs text-neutral-500">
                            {" "}
                            · {r.recipient.isParent ? "Parent" : "Student"}
                          </span>
                          <p className="font-mono text-xs text-neutral-500">
                            {r.recipient.phone ?? "no number"} ·{" "}
                            {r.channel === "WHATSAPP" ? "WhatsApp" : "SMS"}
                          </p>
                        </td>
                        <td className="py-2 pr-3 text-neutral-700 dark:text-neutral-300">
                          {r.title}
                        </td>
                        <td className="py-2">
                          <Chip tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Chip>
                          {r.reason ? (
                            <p className="mt-1 text-xs text-neutral-500">
                              {REASONS[r.reason] ?? r.reason}
                            </p>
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

export default function TextMessagesPage() {
  return (
    <RequirePermission permission="organisation:manage">
      <MessagesContent />
    </RequirePermission>
  );
}
