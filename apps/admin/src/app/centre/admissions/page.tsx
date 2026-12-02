"use client";

import * as React from "react";
import { Inbox, Plus } from "lucide-react";
import { ApiError } from "@examora/auth-client";
import {
  ENQUIRY_SOURCES,
  ENQUIRY_STATUSES,
  type EnquiryCounts,
  type EnquiryInput,
  type EnquiryStatus,
  type EnquiryView,
} from "@examora/types";
import { Button, FieldError, Input, ModalDefault } from "@examora/ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { Chip, type ChipTone } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { SelectField } from "@/components/ui/select-field";
import { Skeleton } from "@/components/ui/skeleton";
import { TextField, generatePassword } from "@/components/platform/platform-ui";
import { dayLabel, todayIso, useCentreApi, type AdmissionOptions } from "@/lib/centre-api";

const TH =
  "whitespace-nowrap border-b border-neutral-200 dark:border-neutral-800 px-4 py-3 text-sm font-medium text-neutral-700 dark:text-neutral-300";

const STATUS_TONE: Record<EnquiryStatus, ChipTone> = {
  NEW: "primary",
  CONTACTED: "accent",
  VISITED: "warning",
  ADMITTED: "success",
  LOST: "neutral",
};
const statusLabel = (s: string) => ENQUIRY_STATUSES.find((x) => x.key === s)?.label ?? s;
const sourceLabel = (s: string) => ENQUIRY_SOURCES.find((x) => x.key === s)?.label ?? s;
const message = (err: unknown, fallback: string) =>
  err instanceof ApiError ? err.message : fallback;

const TABS: { key: string; label: string; count?: (c: EnquiryCounts) => number }[] = [
  { key: "OPEN", label: "Open", count: (c) => c.NEW + c.CONTACTED + c.VISITED },
  { key: "NEW", label: "New", count: (c) => c.NEW },
  { key: "CONTACTED", label: "Contacted", count: (c) => c.CONTACTED },
  { key: "VISITED", label: "Visited", count: (c) => c.VISITED },
  { key: "ADMITTED", label: "Admitted", count: (c) => c.ADMITTED },
  { key: "LOST", label: "Not joining", count: (c) => c.LOST },
  { key: "", label: "All" },
];

type Form = {
  instituteId: string;
  name: string;
  phone: string;
  email: string;
  interest: string;
  examYear: string;
  source: string;
  status: string;
  followUpAt: string;
  notes: string;
  assignedToId: string;
};

const toForm = (e?: EnquiryView, centreId = ""): Form => ({
  instituteId: e?.instituteId ?? centreId,
  name: e?.name ?? "",
  phone: e?.phone ?? "",
  email: e?.email ?? "",
  interest: e?.interest ?? "",
  examYear: e?.examYear ? String(e.examYear) : "",
  source: e?.source ?? "WALK_IN",
  status: e?.status ?? "NEW",
  followUpAt: e?.followUpAt ? e.followUpAt.slice(0, 10) : "",
  notes: e?.notes ?? "",
  assignedToId: e?.assignedTo?.id ?? "",
});

function EnquiryForm({
  initial,
  options,
  onSubmit,
  onCancel,
  saving,
  error,
}: {
  initial: Form;
  options: AdmissionOptions | null;
  onSubmit: (f: Form) => void;
  onCancel: () => void;
  saving: boolean;
  error: string | null;
}) {
  const [f, setF] = React.useState(initial);
  const set = (k: keyof Form) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const centres = options?.centres ?? [];
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(f);
      }}
      className="flex flex-col gap-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="e-name" label="Name" value={f.name} onChange={set("name")} required />
        <TextField id="e-phone" label="Phone" value={f.phone} onChange={set("phone")} required />
        <TextField
          id="e-email"
          label="Email"
          type="email"
          value={f.email}
          onChange={set("email")}
        />
        <TextField
          id="e-interest"
          label="Interested in"
          value={f.interest}
          placeholder="NID 2027, NIFT…"
          onChange={set("interest")}
        />
        <TextField
          id="e-year"
          label="Exam year"
          type="number"
          value={f.examYear}
          onChange={set("examYear")}
        />
        <SelectField
          id="e-source"
          label="Came from"
          value={f.source}
          options={ENQUIRY_SOURCES.map((s) => ({ value: s.key, label: s.label }))}
          onChange={set("source")}
        />
        <SelectField
          id="e-status"
          label="Stage"
          value={f.status}
          options={ENQUIRY_STATUSES.filter(
            (s) => s.key !== "ADMITTED" || f.status === "ADMITTED",
          ).map((s) => ({ value: s.key, label: s.label }))}
          onChange={set("status")}
        />
        <TextField
          id="e-follow"
          label="Follow up on"
          type="date"
          value={f.followUpAt}
          onChange={set("followUpAt")}
        />
        <SelectField
          id="e-assigned"
          label="Handled by"
          value={f.assignedToId}
          options={[
            { value: "", label: "— nobody yet —" },
            ...(options?.staff ?? [])
              .filter((s) => !f.instituteId || !s.instituteId || s.instituteId === f.instituteId)
              .map((s) => ({ value: s.id, label: s.name })),
          ]}
          onChange={set("assignedToId")}
        />
        {centres.length > 1 ? (
          <SelectField
            id="e-centre"
            label="Centre"
            value={f.instituteId}
            options={centres.map((c) => ({ value: c.id, label: c.name }))}
            onChange={set("instituteId")}
          />
        ) : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="e-notes"
          className="text-sm font-medium text-neutral-700 dark:text-neutral-300"
        >
          Notes
        </label>
        <textarea
          id="e-notes"
          rows={3}
          value={f.notes}
          onChange={(e) => set("notes")(e.target.value)}
          className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 dark:border-neutral-800 dark:bg-neutral-900 dark:text-white/90"
        />
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3">
        <FieldError>{error}</FieldError>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          Save
        </Button>
      </div>
    </form>
  );
}

const fromForm = (f: Form): EnquiryInput => ({
  instituteId: f.instituteId || undefined,
  name: f.name,
  phone: f.phone,
  email: f.email || null,
  interest: f.interest || null,
  examYear: f.examYear ? Number(f.examYear) : null,
  source: f.source as EnquiryInput["source"],
  status: f.status as EnquiryInput["status"],
  followUpAt: f.followUpAt ? `${f.followUpAt}T10:00:00+05:30` : null,
  notes: f.notes || null,
  assignedToId: f.assignedToId || null,
});

function AdmissionsContent() {
  const api = useCentreApi();
  const [tab, setTab] = React.useState("OPEN");
  const [search, setSearch] = React.useState("");
  const [rows, setRows] = React.useState<EnquiryView[]>([]);
  const [counts, setCounts] = React.useState<EnquiryCounts | null>(null);
  const [options, setOptions] = React.useState<AdmissionOptions | null>(null);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const [editing, setEditing] = React.useState<EnquiryView | "new" | null>(null);
  const [admitting, setAdmitting] = React.useState<EnquiryView | null>(null);
  const [admitForm, setAdmitForm] = React.useState({ email: "", password: "", cohortId: "" });
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [note, setNote] = React.useState<string | null>(null);

  const load = React.useCallback(
    (t = tab, q = search) => {
      setStatus((s) => (s === "ready" ? s : "loading"));
      Promise.all([api.enquiries(t || undefined, q || undefined), api.enquiryCounts()])
        .then(([r, c]) => {
          setRows(r);
          setCounts(c);
          setStatus("ready");
        })
        .catch(() => setStatus("error"));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tab, search],
  );

  React.useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);
  React.useEffect(() => {
    api
      .admissionOptions()
      .then(setOptions)
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save(f: Form) {
    setSaving(true);
    setError(null);
    try {
      if (editing === "new") await api.addEnquiry(fromForm(f));
      else if (editing) await api.updateEnquiry(editing.id, fromForm(f));
      setEditing(null);
      load();
    } catch (err) {
      setError(message(err, "Couldn't save the enquiry"));
    } finally {
      setSaving(false);
    }
  }

  async function quickStatus(e: EnquiryView, next: string) {
    setNote(null);
    try {
      await api.updateEnquiry(e.id, { status: next as EnquiryStatus });
      load();
    } catch (err) {
      setNote(message(err, "Couldn't change the stage"));
    }
  }

  function openAdmit(e: EnquiryView) {
    setAdmitting(e);
    setAdmitForm({ email: e.email ?? "", password: generatePassword(), cohortId: "" });
    setError(null);
  }

  async function admit(event: React.FormEvent) {
    event.preventDefault();
    if (!admitting) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.admit(admitting.id, {
        email: admitForm.email,
        password: admitForm.password,
        cohortId: admitForm.cohortId || null,
      });
      setNote(
        res.created
          ? `${admitting.name} is admitted. They can sign in as ${admitForm.email} with the password ${admitForm.password}${res.batch ? ` and are in ${res.batch}` : ""}. Share it securely; it isn't shown again.`
          : `${admitting.name} already had an account; it is now linked${res.batch ? ` and added to ${res.batch}` : ""}.`,
      );
      setAdmitting(null);
      load();
    } catch (err) {
      setError(message(err, "Couldn't admit them"));
    } finally {
      setSaving(false);
    }
  }

  const today = todayIso();
  const centreBatches = (options?.batches ?? []).filter(
    (b) => !admitting || b.instituteId === admitting.instituteId,
  );

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Admissions"
        subtitle="Enquiries from your website, walk-ins and calls, from first contact to a student account."
        actions={
          <Button
            icon={<Plus size={16} aria-hidden="true" />}
            onClick={() => {
              setEditing("new");
              setError(null);
            }}
          >
            New enquiry
          </Button>
        }
      />
      {note ? (
        <div
          role="status"
          className="rounded-md border border-success-200 bg-success-50 p-3 text-sm text-success-800 dark:border-success-500/30 dark:bg-success-500/10 dark:text-success-300"
        >
          {note}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Stage">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={
                tab === t.key
                  ? "rounded-full bg-primary-600 px-3 py-1.5 text-sm font-medium text-white"
                  : "rounded-full px-3 py-1.5 text-sm font-medium text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-white/5"
              }
            >
              {t.label}
              {counts && t.count ? (
                <span className="ml-1.5 tabular-nums opacity-80">{t.count(counts)}</span>
              ) : null}
            </button>
          ))}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            load(tab, search);
          }}
        >
          <Input
            aria-label="Search enquiries"
            placeholder="Name, phone or interest"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-56"
          />
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>
      </div>
      {counts?.dueFollowUps ? (
        <p className="text-sm text-warning-700 dark:text-warning-300">
          {counts.dueFollowUps} follow-up{counts.dueFollowUps === 1 ? " is" : "s are"} due today or
          overdue.
        </p>
      ) : null}

      <Card density="compact" className="min-w-0">
        {status === "loading" ? (
          <div className="flex flex-col gap-2 p-4">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : status === "error" ? (
          <RetryInline message="Couldn't load enquiries" onRetry={() => load()} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Inbox}
            heading="No enquiries here"
            body="Enquiries from your website's Enquire form land here, or add one yourself."
          />
        ) : (
          <div className="overflow-x-auto contain-layout">
            <table className="table-stack w-full min-w-[920px] text-left text-sm">
              <thead className="bg-neutral-50 dark:bg-white/[0.03]">
                <tr>
                  <th className={TH}>Person</th>
                  <th className={TH}>Interested in</th>
                  <th className={TH}>Came from</th>
                  <th className={TH}>Stage</th>
                  <th className={TH}>Follow up</th>
                  <th className={TH}>Handled by</th>
                  <th className={TH}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {rows.map((e) => {
                  const due = e.followUpAt && e.followUpAt.slice(0, 10) <= today;
                  const open = e.status !== "ADMITTED" && e.status !== "LOST";
                  return (
                    <tr key={e.id} className="hover:bg-neutral-50 dark:hover:bg-white/[0.03]">
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          className="text-left font-medium text-primary-600 hover:underline dark:text-primary-400"
                          onClick={() => {
                            setEditing(e);
                            setError(null);
                          }}
                        >
                          {e.name}
                        </button>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400">
                          {e.phone}
                          {e.email ? ` · ${e.email}` : ""}
                        </p>
                        {options && options.centres.length > 1 ? (
                          <p className="text-xs text-neutral-400">{e.instituteName}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-neutral-700 dark:text-neutral-300">
                        {e.interest ?? "—"}
                        {e.examYear ? (
                          <span className="text-neutral-500"> · {e.examYear}</span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <Chip>{sourceLabel(e.source)}</Chip>
                      </td>
                      <td className="px-4 py-3">
                        {open ? (
                          <select
                            aria-label={`Stage for ${e.name}`}
                            value={e.status}
                            onChange={(ev) => void quickStatus(e, ev.target.value)}
                            className="h-8 rounded-md border border-neutral-200 bg-white px-2 text-sm dark:border-neutral-800 dark:bg-neutral-900 dark:text-white/90"
                          >
                            {ENQUIRY_STATUSES.filter((s) => s.key !== "ADMITTED").map((s) => (
                              <option key={s.key} value={s.key}>
                                {s.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <Chip tone={STATUS_TONE[e.status]}>{statusLabel(e.status)}</Chip>
                        )}
                      </td>
                      <td
                        className={
                          due && open
                            ? "px-4 py-3 font-medium text-warning-700 dark:text-warning-300"
                            : "px-4 py-3 text-neutral-600 dark:text-neutral-400"
                        }
                      >
                        {e.followUpAt ? dayLabel(e.followUpAt.slice(0, 10)) : "—"}
                      </td>
                      <td className="px-4 py-3 text-neutral-600 dark:text-neutral-400">
                        {e.assignedTo?.name ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {e.status === "ADMITTED" ? (
                          <span className="text-xs text-success-700 dark:text-success-400">
                            {e.student?.email}
                          </span>
                        ) : e.status !== "LOST" ? (
                          <Button size="xs" onClick={() => openAdmit(e)}>
                            Admit
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ModalDefault
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "New enquiry" : editing ? editing.name : ""}
        widthClassName="max-w-2xl"
      >
        {editing !== null ? (
          <EnquiryForm
            key={editing === "new" ? "new" : editing.id}
            initial={toForm(editing === "new" ? undefined : editing, options?.centres[0]?.id)}
            options={options}
            saving={saving}
            error={error}
            onSubmit={(f) => void save(f)}
            onCancel={() => setEditing(null)}
          />
        ) : null}
      </ModalDefault>

      <ModalDefault
        open={admitting !== null}
        onClose={() => setAdmitting(null)}
        title={admitting ? `Admit ${admitting.name}` : ""}
      >
        {admitting ? (
          <form onSubmit={admit} className="flex flex-col gap-4">
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              Creates their student account at {admitting.instituteName} (they can sign in straight
              away) and, if you choose one, puts them in a batch.
            </p>
            <TextField
              id="ad-email"
              label="Email for their account"
              type="email"
              value={admitForm.email}
              onChange={(email) => setAdmitForm((f) => ({ ...f, email }))}
              required
            />
            <TextField
              id="ad-password"
              label="Password"
              value={admitForm.password}
              onChange={(password) => setAdmitForm((f) => ({ ...f, password }))}
              hint="At least 12 characters. Ignored if they already have an account."
              required
            />
            <SelectField
              id="ad-batch"
              label="Batch"
              value={admitForm.cohortId}
              options={[
                { value: "", label: "— add to a batch later —" },
                ...centreBatches.map((b) => ({ value: b.id, label: b.name })),
              ]}
              onChange={(cohortId) => setAdmitForm((f) => ({ ...f, cohortId }))}
            />
            <div className="flex flex-wrap items-center justify-end gap-3">
              <FieldError>{error}</FieldError>
              <Button type="button" variant="ghost" onClick={() => setAdmitting(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                Admit
              </Button>
            </div>
          </form>
        ) : null}
      </ModalDefault>
    </main>
  );
}

export default function AdmissionsPage() {
  return (
    <RequirePermission permission="admissions:manage">
      <AdmissionsContent />
    </RequirePermission>
  );
}
