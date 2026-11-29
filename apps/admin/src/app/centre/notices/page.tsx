"use client";

import * as React from "react";
import { Megaphone, X } from "lucide-react";
import { ApiError, useAuth } from "@examora/auth-client";
import type { CohortView, NoticeAudienceKind, NoticeView } from "@examora/types";
import { Button, FieldError, Input, cn } from "@examora/ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { SelectField } from "@/components/ui/select-field";
import { TextField } from "@/components/platform/platform-ui";
import { useCentreApi } from "@/lib/centre-api";
import { useOrganisationApi, runsOrganisation } from "@/lib/organisation-api";
import { useStudentAdminApi } from "@/lib/student-admin-api";

type Person = { id: string; name: string; email: string };

function NoticesContent() {
  const { user } = useAuth();
  const api = useCentreApi();
  const studentApi = useStudentAdminApi();
  const orgApi = useOrganisationApi();
  const headOffice = runsOrganisation(user);
  const [history, setHistory] = React.useState<NoticeView[]>([]);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const [batches, setBatches] = React.useState<CohortView[]>([]);
  const [centres, setCentres] = React.useState<{ id: string; name: string; isMain: boolean }[]>([]);
  const [kind, setKind] = React.useState<NoticeAudienceKind>("centre");
  const [centre, setCentre] = React.useState("");
  const [chosenBatches, setChosenBatches] = React.useState<string[]>([]);
  const [people, setPeople] = React.useState<Person[]>([]);
  const [search, setSearch] = React.useState("");
  const [found, setFound] = React.useState<Person[]>([]);
  const [includeStaff, setIncludeStaff] = React.useState(false);
  const [includeParents, setIncludeParents] = React.useState(false);
  const parentsOn = !!user?.client?.modules?.includes("parents");
  const [email, setEmail] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [sent, setSent] = React.useState<string | null>(null);

  const load = React.useCallback(() => {
    api
      .notices()
      .then((h) => {
        setHistory(h);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    load();
    studentApi
      .cohorts()
      .then((b) => setBatches(b.filter((x) => x.isActive)))
      .catch(() => undefined);
    if (headOffice) {
      orgApi
        .view()
        .then((o) => setCentres(o.centres.filter((c) => c.isActive)))
        .catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [headOffice]);

  React.useEffect(() => {
    if (kind !== "people" || search.trim().length < 2) {
      setFound([]);
      return;
    }
    const t = window.setTimeout(() => {
      api
        .noticePeople(search)
        .then(setFound)
        .catch(() => setFound([]));
    }, 250);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, kind]);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    setSending(true);
    setError(null);
    setSent(null);
    try {
      const n = await api.sendNotice({
        title,
        body,
        email,
        audience: {
          kind,
          includeStaff,
          includeParents: parentsOn && includeParents,
          ...(kind === "batches" ? { cohortIds: chosenBatches } : {}),
          ...(kind === "people" ? { userIds: people.map((p) => p.id) } : {}),
          ...(headOffice && kind === "centre"
            ? centre === "*"
              ? { allCentres: true }
              : centre
                ? { instituteId: centre }
                : {}
            : {}),
        },
      });
      setSent(
        `Sent to ${n.recipientCount} ${n.recipientCount === 1 ? "person" : "people"} (${n.audienceLabel}).`,
      );
      setTitle("");
      setBody("");
      setPeople([]);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't send the notice");
    } finally {
      setSending(false);
    }
  }

  const kinds: { key: NoticeAudienceKind; label: string }[] = [
    {
      key: "centre",
      label: headOffice
        ? "A whole centre"
        : user?.institute
          ? `All of ${user.institute.name}`
          : "Whole centre",
    },
    { key: "batches", label: "Some batches" },
    { key: "people", label: "Chosen people" },
  ];

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Notices"
        subtitle="Holidays, timetable changes, fee reminders… They arrive in the notification bell, and by email if you choose."
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <form onSubmit={send} className="flex flex-col gap-4">
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-neutral-700 dark:text-neutral-300">
                Send to
              </legend>
              <div className="flex flex-wrap gap-2">
                {kinds.map((k) => (
                  <label
                    key={k.key}
                    className={cn(
                      "cursor-pointer rounded-full border px-3 py-1.5 text-sm font-medium focus-within:ring-2 focus-within:ring-primary-500",
                      kind === k.key
                        ? "border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-500/15 dark:text-primary-300"
                        : "border-neutral-200 text-neutral-700 dark:border-neutral-800 dark:text-neutral-300",
                    )}
                  >
                    <input
                      type="radio"
                      name="audience"
                      className="sr-only"
                      checked={kind === k.key}
                      onChange={() => setKind(k.key)}
                    />
                    {k.label}
                  </label>
                ))}
              </div>
            </fieldset>

            {kind === "centre" && headOffice && centres.length > 0 ? (
              <SelectField
                id="n-centre"
                label="Centre"
                value={centre}
                options={[
                  { value: "", label: centres.find((c) => c.isMain)?.name ?? "Head office" },
                  ...centres.filter((c) => !c.isMain).map((c) => ({ value: c.id, label: c.name })),
                  { value: "*", label: "Every centre" },
                ]}
                onChange={setCentre}
              />
            ) : null}

            {kind === "batches" ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {batches.map((b) => (
                  <label
                    key={b.id}
                    className="flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300"
                  >
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-primary-600"
                      checked={chosenBatches.includes(b.id)}
                      onChange={(e) =>
                        setChosenBatches((c) =>
                          e.target.checked ? [...c, b.id] : c.filter((x) => x !== b.id),
                        )
                      }
                    />
                    {b.name}
                  </label>
                ))}
              </div>
            ) : null}

            {kind === "people" ? (
              <div className="flex flex-col gap-2">
                <Input
                  aria-label="Find people"
                  placeholder="Type a name or email"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {found.length > 0 ? (
                  <ul className="max-h-48 overflow-y-auto rounded-md border border-neutral-200 dark:border-neutral-800">
                    {found
                      .filter((p) => !people.some((x) => x.id === p.id))
                      .map((p) => (
                        <li key={p.id}>
                          <button
                            type="button"
                            className="w-full px-3 py-2 text-left text-sm hover:bg-neutral-50 dark:hover:bg-white/5"
                            onClick={() => setPeople((x) => [...x, p])}
                          >
                            {p.name} <span className="text-neutral-500">{p.email}</span>
                          </button>
                        </li>
                      ))}
                  </ul>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  {people.map((p) => (
                    <span
                      key={p.id}
                      className="inline-flex items-center gap-1 rounded-full bg-neutral-100 px-2.5 py-1 text-xs dark:bg-white/10"
                    >
                      {p.name}
                      <button
                        type="button"
                        aria-label={`Remove ${p.name}`}
                        onClick={() => setPeople((x) => x.filter((y) => y.id !== p.id))}
                      >
                        <X size={12} aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {kind !== "people" ? (
              <label className="flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-primary-600"
                  checked={includeStaff}
                  onChange={(e) => setIncludeStaff(e.target.checked)}
                />
                Include mentors and staff
              </label>
            ) : null}
            {parentsOn ? (
              <label className="flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-primary-600"
                  checked={includeParents}
                  onChange={(e) => setIncludeParents(e.target.checked)}
                />
                Also send to the students&rsquo; parents
              </label>
            ) : null}

            <TextField
              id="n-title"
              label="Title"
              value={title}
              onChange={setTitle}
              placeholder="Centre closed on Monday"
              required
            />
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="n-body"
                className="text-sm font-medium text-neutral-700 dark:text-neutral-300"
              >
                Message
              </label>
              <textarea
                id="n-body"
                rows={5}
                required
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 dark:border-neutral-800 dark:bg-neutral-900 dark:text-white/90"
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300">
              <input
                type="checkbox"
                className="h-4 w-4 accent-primary-600"
                checked={email}
                onChange={(e) => setEmail(e.target.checked)}
              />
              Also send by email
            </label>
            <div className="flex flex-wrap items-center justify-end gap-3">
              {sent ? (
                <span className="text-sm text-success-700 dark:text-success-400">{sent}</span>
              ) : null}
              <FieldError>{error}</FieldError>
              <Button
                type="submit"
                loading={sending}
                icon={<Megaphone size={16} aria-hidden="true" />}
              >
                Send notice
              </Button>
            </div>
          </form>
        </Card>

        <Card>
          <h2 className="text-lg font-medium text-neutral-800 dark:text-white/90">Sent</h2>
          {status === "error" ? (
            <RetryInline message="Couldn't load sent notices" onRetry={load} />
          ) : history.length === 0 ? (
            <EmptyState
              icon={Megaphone}
              heading="Nothing sent yet"
              body="Notices you send show up here."
            />
          ) : (
            <ul className="mt-2 divide-y divide-neutral-200 dark:divide-neutral-800">
              {history.map((n) => (
                <li key={n.id} className="py-3">
                  <p className="font-medium text-neutral-800 dark:text-white/90">{n.title}</p>
                  <p className="line-clamp-2 text-sm text-neutral-600 dark:text-neutral-400">
                    {n.body}
                  </p>
                  <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                    {n.audienceLabel} · {n.recipientCount} people · {n.sentBy.name} ·{" "}
                    {new Date(n.createdAt).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      timeZone: "Asia/Kolkata",
                    })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </main>
  );
}

export default function NoticesPage() {
  return (
    <RequirePermission permission="notification:manage">
      <NoticesContent />
    </RequirePermission>
  );
}
