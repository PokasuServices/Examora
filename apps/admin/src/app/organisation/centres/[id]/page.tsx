"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { ApiError, useAuth } from "@examora/auth-client";
import type { CentreDetailView, CentreStaffInput, InstituteUsage } from "@examora/types";
import { Button, FieldError, Input } from "@examora/ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { SelectField } from "@/components/ui/select-field";
import { Skeleton } from "@/components/ui/skeleton";
import {
  SectionTitle,
  TextField,
  UsageMeter,
  generatePassword,
} from "@/components/platform/platform-ui";
import { runsOrganisation, useOrganisationApi } from "@/lib/organisation-api";

const TH =
  "whitespace-nowrap border-b border-neutral-200 dark:border-neutral-800 px-4 py-3 text-sm font-medium text-neutral-700 dark:text-neutral-300";

const ROLE_LABEL: Record<string, string> = {
  ADMINISTRATOR: "Admin",
  COORDINATOR: "Coordinator",
  MENTOR: "Mentor",
  REVIEWER: "Reviewer",
  STUDENT: "Student",
  GUARDIAN: "Guardian",
};

const message = (err: unknown, fallback: string) =>
  err instanceof ApiError ? err.message : fallback;

const nameOf = (p: { firstName: string | null; lastName: string | null; email: string }) =>
  [p.firstName, p.lastName].filter(Boolean).join(" ") || p.email;

type Api = ReturnType<typeof useOrganisationApi>;

/** A "Move to" select + button for one row. */
function MoveControl({
  options,
  label,
  busy,
  onMove,
}: {
  options: { value: string; label: string }[];
  label: string;
  busy: boolean;
  onMove: (to: string) => void;
}) {
  const [to, setTo] = React.useState("");
  if (options.length === 0) return null;
  return (
    <div className="flex items-center justify-end gap-2">
      <select
        aria-label={label}
        value={to}
        onChange={(e) => setTo(e.target.value)}
        className="h-9 rounded-md border border-neutral-200 bg-white px-2 text-sm text-neutral-800 dark:border-neutral-800 dark:bg-neutral-900 dark:text-white/90"
      >
        <option value="">Move to…</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <Button
        size="xs"
        variant="secondary"
        disabled={!to}
        loading={busy}
        onClick={() => onMove(to)}
      >
        Move
      </Button>
    </div>
  );
}

function AddStaff({
  centreId,
  api,
  onDone,
}: {
  centreId: string;
  api: Api;
  onDone: (d: CentreDetailView, note: string) => void;
}) {
  const blank = (): CentreStaffInput & { lastName: string } => ({
    role: "MENTOR",
    firstName: "",
    lastName: "",
    email: "",
    password: generatePassword(),
  });
  const [form, setForm] = React.useState(blank);
  const [open, setOpen] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const next = await api.addStaff(centreId, { ...form, lastName: form.lastName || null });
      onDone(
        next,
        `${form.email} can sign in now with the password ${form.password} — share it securely; it isn't shown again.`,
      );
      setForm(blank());
      setOpen(false);
    } catch (err) {
      setError(message(err, "Couldn't add the person"));
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Add staff
      </Button>
    );
  }
  return (
    <form
      onSubmit={submit}
      className="grid w-full gap-3 rounded-md border border-neutral-200 p-4 dark:border-neutral-800 md:grid-cols-3"
    >
      <SelectField
        id="st-role"
        label="Role"
        value={form.role}
        options={[
          { value: "MENTOR", label: "Mentor" },
          { value: "COORDINATOR", label: "Coordinator" },
          { value: "ADMINISTRATOR", label: "Centre admin (runs this centre)" },
        ]}
        onChange={(role) => setForm((f) => ({ ...f, role: role as CentreStaffInput["role"] }))}
      />
      <TextField
        id="st-first"
        label="First name"
        value={form.firstName}
        onChange={(firstName) => setForm((f) => ({ ...f, firstName }))}
        required
      />
      <TextField
        id="st-last"
        label="Last name"
        value={form.lastName}
        onChange={(lastName) => setForm((f) => ({ ...f, lastName }))}
      />
      <TextField
        id="st-email"
        label="Email"
        type="email"
        value={form.email}
        onChange={(email) => setForm((f) => ({ ...f, email }))}
        required
      />
      <TextField
        id="st-password"
        label="Password"
        value={form.password}
        onChange={(password) => setForm((f) => ({ ...f, password }))}
        hint="At least 12 characters."
        required
      />
      <div className="flex flex-wrap items-end justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          Add
        </Button>
      </div>
      {error ? (
        <div className="md:col-span-3">
          <FieldError>{error}</FieldError>
        </div>
      ) : null}
    </form>
  );
}

function CentreContent() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const api = useOrganisationApi();
  const [detail, setDetail] = React.useState<CentreDetailView | null>(null);
  const [centres, setCentres] = React.useState<InstituteUsage[]>([]);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const [tab, setTab] = React.useState<"people" | "batches">("people");
  const [search, setSearch] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [note, setNote] = React.useState<string | null>(null);
  const [withStudents, setWithStudents] = React.useState(true);

  const load = React.useCallback(
    (q?: string) => {
      setStatus((s) => (s === "ready" ? s : "loading"));
      Promise.all([api.centre(id, q), api.view()])
        .then(([d, org]) => {
          setDetail(d);
          setCentres(org.centres);
          setStatus("ready");
        })
        .catch(() => setStatus("error"));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [id],
  );

  React.useEffect(() => {
    if (runsOrganisation(user)) load();
  }, [user, load]);

  if (!runsOrganisation(user)) {
    return (
      <main>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          Centres are managed by your head office.
        </p>
      </main>
    );
  }
  if (status === "loading" && !detail) {
    return (
      <main className="flex flex-col gap-4">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-72 w-full" />
      </main>
    );
  }
  if (status === "error" || !detail) {
    return (
      <main>
        <RetryInline message="Couldn't load this centre" onRetry={() => load()} />
      </main>
    );
  }

  const c = detail.centre;
  const others = centres.filter((x) => x.id !== c.id && x.isActive);
  const centreOptions = others.map((x) => ({ value: x.id, label: x.name }));

  async function movePerson(userId: string, to: string) {
    setError(null);
    setNote(null);
    setBusy(userId);
    try {
      const res = await api.movePerson(userId, to === "*" ? null : to);
      const where = to === "*" ? "all centres" : others.find((o) => o.id === to)?.name;
      setNote(
        `Moved to ${where}.` +
          (res.leftBatches > 0
            ? ` They left ${res.leftBatches} batch${res.leftBatches === 1 ? "" : "es"} here; add them to a batch there.`
            : ""),
      );
      load(search);
    } catch (err) {
      setError(message(err, "Couldn't move them"));
    } finally {
      setBusy(null);
    }
  }

  async function moveBatch(cohortId: string, to: string) {
    setError(null);
    setNote(null);
    setBusy(cohortId);
    try {
      const res = await api.moveBatch(cohortId, to, withStudents);
      const where = others.find((o) => o.id === to)?.name;
      setNote(
        `Batch moved to ${where}` +
          (res.students ? `, with ${res.students} student${res.students === 1 ? "" : "s"}` : "") +
          "." +
          (res.mentorsRemoved
            ? ` ${res.mentorsRemoved} mentor${res.mentorsRemoved === 1 ? "" : "s"} from this centre came off it; give it a mentor there.`
            : ""),
      );
      load(search);
    } catch (err) {
      setError(message(err, "Couldn't move the batch"));
    } finally {
      setBusy(null);
    }
  }

  const tabClass = (on: boolean) =>
    on
      ? "border-primary-600 text-primary-700 dark:text-primary-300"
      : "border-transparent text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-white/90";

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title={c.name}
        trail={[{ label: "Organisation", href: "/organisation" }]}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            {c.isMain ? <Chip tone="primary">Head office</Chip> : null}
            {!c.isActive ? <Chip>Closed</Chip> : null}
            <span>{c.city ?? ""}</span>
          </span>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Card density="compact">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
            Staff
          </p>
          <UsageMeter used={c.staff} limit={detail.limits.staffPerInstitute} label="Staff" />
        </Card>
        <Card density="compact">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
            Students
          </p>
          <UsageMeter
            used={c.students}
            limit={detail.limits.studentsPerInstitute}
            label="Students"
          />
        </Card>
      </div>

      {note ? (
        <div
          role="status"
          className="rounded-md border border-success-200 bg-success-50 p-3 text-sm text-success-800 dark:border-success-500/30 dark:bg-success-500/10 dark:text-success-300"
        >
          {note}
        </div>
      ) : null}
      {error ? <FieldError>{error}</FieldError> : null}

      <div
        className="flex gap-4 border-b border-neutral-200 dark:border-neutral-800"
        role="tablist"
      >
        {(
          [
            ["people", `People (${detail.people.length})`],
            ["batches", `Batches (${detail.batches.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`-mb-px border-b-2 px-1 pb-2 text-sm font-medium ${tabClass(tab === key)}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "people" ? (
        <Card density="compact" className="min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-3 p-2">
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                load(search);
              }}
            >
              <Input
                aria-label="Search people"
                placeholder="Search by name or email"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-64"
              />
              <Button type="submit" variant="secondary">
                Search
              </Button>
            </form>
            {c.isActive ? (
              <AddStaff
                centreId={c.id}
                api={api}
                onDone={(d, n) => {
                  setDetail(d);
                  setNote(n);
                }}
              />
            ) : null}
          </div>
          <div className="overflow-x-auto contain-layout">
            <table className="table-stack w-full min-w-[760px] text-left text-sm">
              <thead className="bg-neutral-50 dark:bg-white/[0.03]">
                <tr>
                  <th className={TH}>Person</th>
                  <th className={TH}>Role</th>
                  <th className={TH}>Batches</th>
                  <th className={TH}>
                    <span className="sr-only">Move</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {detail.people.map((p) => {
                  const admin = p.roles.includes("ADMINISTRATOR");
                  const options = [
                    ...(admin && p.instituteId !== null
                      ? [{ value: "*", label: "All centres" }]
                      : []),
                    ...centreOptions,
                  ];
                  return (
                    <tr key={p.id}>
                      <td className="px-4 py-3">
                        <span className="font-medium text-neutral-800 dark:text-white/90">
                          {nameOf(p)}
                        </span>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400">{p.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="flex flex-wrap gap-1">
                          {p.roles.map((r) => (
                            <Chip key={r} tone={r === "STUDENT" ? "neutral" : "primary"}>
                              {ROLE_LABEL[r] ?? r}
                            </Chip>
                          ))}
                          {p.instituteId === null ? <Chip tone="accent">All centres</Chip> : null}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-neutral-600 dark:text-neutral-400">
                        {p.batches.length ? p.batches.join(", ") : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <MoveControl
                          label={`Move ${nameOf(p)} to another centre`}
                          options={options}
                          busy={busy === p.id}
                          onMove={(to) => void movePerson(p.id, to)}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {detail.people.length === 0 ? (
            <p className="p-4 text-sm text-neutral-500 dark:text-neutral-400">Nobody here yet.</p>
          ) : null}
          <p className="px-4 pt-3 text-xs text-neutral-500 dark:text-neutral-400">
            Moving someone takes them out of this centre&rsquo;s batches; their history moves with
            them. The other centre needs a free place in your licence.
          </p>
        </Card>
      ) : (
        <Card density="compact" className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 p-2">
            <SectionTitle title="Batches" />
            <label className="flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300">
              <input
                type="checkbox"
                className="h-4 w-4 accent-primary-600"
                checked={withStudents}
                onChange={(e) => setWithStudents(e.target.checked)}
              />
              Move a batch&rsquo;s students with it
            </label>
          </div>
          <div className="overflow-x-auto contain-layout">
            <table className="table-stack w-full min-w-[720px] text-left text-sm">
              <thead className="bg-neutral-50 dark:bg-white/[0.03]">
                <tr>
                  <th className={TH}>Batch</th>
                  <th className={TH}>Course</th>
                  <th className={TH}>Students</th>
                  <th className={TH}>Mentors</th>
                  <th className={TH}>
                    <span className="sr-only">Move</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {detail.batches.map((b) => (
                  <tr key={b.id}>
                    <td className="px-4 py-3 font-medium text-neutral-800 dark:text-white/90">
                      {b.name}
                    </td>
                    <td className="px-4 py-3 text-neutral-600 dark:text-neutral-400">
                      {b.courseTitle ?? "—"}
                    </td>
                    <td className="px-4 py-3 tabular-nums">{b.students}</td>
                    <td className="px-4 py-3 text-neutral-600 dark:text-neutral-400">
                      {b.mentors.join(", ") || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <MoveControl
                        label={`Move ${b.name} to another centre`}
                        options={centreOptions}
                        busy={busy === b.id}
                        onMove={(to) => void moveBatch(b.id, to)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {detail.batches.length === 0 ? (
            <p className="p-4 text-sm text-neutral-500 dark:text-neutral-400">No batches here.</p>
          ) : null}
        </Card>
      )}
    </main>
  );
}

export default function CentrePage() {
  return (
    <RequirePermission permission="organisation:manage">
      <CentreContent />
    </RequirePermission>
  );
}
