"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, MinusCircle } from "lucide-react";
import { ApiError, useAuth } from "@examora/auth-client";
import { LICENCE_MODULES, type OrganisationView } from "@examora/types";
import { Button, FieldError } from "@examora/ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionTitle, TextField, UsageMeter, toCode } from "@/components/platform/platform-ui";
import { runsOrganisation, useOrganisationApi } from "@/lib/organisation-api";
import { formatDate, formatLimit } from "@/lib/platform-api";

const TH =
  "whitespace-nowrap border-b border-neutral-200 dark:border-neutral-800 px-4 py-3 text-sm font-medium text-neutral-700 dark:text-neutral-300";

const message = (err: unknown, fallback: string) =>
  err instanceof ApiError ? err.message : fallback;

function LicenceCard({ org }: { org: OrganisationView }) {
  const l = org.licence;
  const days = l.endsAt
    ? Math.ceil((new Date(l.endsAt).getTime() - Date.now()) / 86_400_000)
    : null;
  return (
    <Card>
      <SectionTitle
        title="Your licence"
        body="Set by Examora. To change your plan, limits or modules, contact Examora."
      />
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="text-xs text-neutral-500 dark:text-neutral-400">Plan</dt>
          <dd className="text-lg font-semibold text-neutral-800 dark:text-white/90">
            {l.planName ?? "—"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-neutral-500 dark:text-neutral-400">Valid until</dt>
          <dd className="text-lg font-semibold text-neutral-800 dark:text-white/90">
            {l.endsAt ? formatDate(l.endsAt) : "No end date"}
          </dd>
          {days !== null && days <= 30 ? (
            <dd>
              <Chip tone="warning">{days <= 0 ? "Ends today" : `Ends in ${days} days`}</Chip>
            </dd>
          ) : null}
        </div>
        <div>
          <dt className="text-xs text-neutral-500 dark:text-neutral-400">Centres allowed</dt>
          <dd className="text-lg font-semibold text-neutral-800 dark:text-white/90">
            {formatLimit(l.limits.institutes)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-neutral-500 dark:text-neutral-400">Per centre</dt>
          <dd className="text-sm font-medium text-neutral-800 dark:text-white/90">
            {formatLimit(l.limits.staffPerInstitute)} staff ·{" "}
            {formatLimit(l.limits.studentsPerInstitute)} students
          </dd>
        </div>
        {l.modules.includes("messaging") ? (
          <div>
            <dt className="text-xs text-neutral-500 dark:text-neutral-400">Texts a month</dt>
            <dd className="text-lg font-semibold text-neutral-800 dark:text-white/90">
              {formatLimit(l.limits.messagesPerMonth)}
            </dd>
          </div>
        ) : null}
      </dl>
      <div className="mt-5">
        <p className="mb-2 text-sm font-medium text-neutral-700 dark:text-neutral-300">Modules</p>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {LICENCE_MODULES.filter((m) => m.available).map((m) => {
            const on = l.modules.includes(m.key);
            return (
              <li key={m.key} className="flex items-center gap-2 text-sm">
                {on ? (
                  <CheckCircle2
                    size={16}
                    className="shrink-0 text-success-600"
                    aria-hidden="true"
                  />
                ) : (
                  <MinusCircle size={16} className="shrink-0 text-neutral-400" aria-hidden="true" />
                )}
                <span
                  className={
                    on
                      ? "text-neutral-800 dark:text-white/90"
                      : "text-neutral-500 dark:text-neutral-400"
                  }
                >
                  {m.name}
                  <span className="sr-only">{on ? " (included)" : " (not included)"}</span>
                </span>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
          Courses, batches, quizzes, mentoring and notifications are part of every plan.
        </p>
      </div>
    </Card>
  );
}

function CentresCard({
  org,
  onChange,
}: {
  org: OrganisationView;
  onChange: (o: OrganisationView) => void;
}) {
  const api = useOrganisationApi();
  const [adding, setAdding] = React.useState(false);
  const [form, setForm] = React.useState({ name: "", code: "", city: "" });
  const [codeTouched, setCodeTouched] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const limits = org.licence.limits;
  const open = org.centres.filter((c) => c.isActive).length;
  const full = limits.institutes !== null && open >= limits.institutes;

  async function add(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy("add");
    try {
      onChange(await api.addCentre({ name: form.name, code: form.code, city: form.city || null }));
      setForm({ name: "", code: "", city: "" });
      setCodeTouched(false);
      setAdding(false);
    } catch (err) {
      setError(message(err, "Couldn't add the centre"));
    } finally {
      setBusy(null);
    }
  }

  async function toggle(id: string, isActive: boolean) {
    setError(null);
    setBusy(id);
    try {
      onChange(await api.updateCentre(id, { isActive }));
    } catch (err) {
      setError(message(err, "Couldn't update the centre"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card density="compact" className="min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-3 p-2">
        <SectionTitle
          title="Centres"
          body={`${open} open of ${formatLimit(limits.institutes).toLowerCase()} allowed. Open a centre to see its people and batches, or move them.`}
        />
        {!adding ? (
          <Button
            variant="secondary"
            disabled={full}
            title={full ? "Your licence allows no more centres" : undefined}
            onClick={() => setAdding(true)}
          >
            Add centre
          </Button>
        ) : null}
      </div>
      {adding ? (
        <form
          onSubmit={add}
          className="mx-2 mb-4 grid gap-3 rounded-md border border-neutral-200 p-4 dark:border-neutral-800 md:grid-cols-[2fr_1fr_1fr_auto]"
        >
          <TextField
            id="c-name"
            label="Name"
            value={form.name}
            placeholder="Aurangabad – Cidco"
            onChange={(name) =>
              setForm((f) => ({ ...f, name, ...(codeTouched ? {} : { code: toCode(name) }) }))
            }
            required
          />
          <TextField
            id="c-code"
            label="Code"
            value={form.code}
            onChange={(code) => {
              setCodeTouched(true);
              setForm((f) => ({ ...f, code }));
            }}
            required
          />
          <TextField
            id="c-city"
            label="City"
            value={form.city}
            onChange={(city) => setForm((f) => ({ ...f, city }))}
          />
          <div className="flex items-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy === "add"}>
              Add
            </Button>
          </div>
        </form>
      ) : null}
      {error ? (
        <div className="px-4 pb-3">
          <FieldError>{error}</FieldError>
        </div>
      ) : null}
      <div className="overflow-x-auto contain-layout">
        <table className="table-stack w-full min-w-[720px] text-left text-sm">
          <thead className="bg-neutral-50 dark:bg-white/[0.03]">
            <tr>
              <th className={TH}>Centre</th>
              <th className={TH}>City</th>
              <th className={TH}>Staff</th>
              <th className={TH}>Students</th>
              <th className={TH}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {org.centres.map((c) => (
              <tr key={c.id} className={c.isActive ? "" : "opacity-60"}>
                <td className="px-4 py-3">
                  <Link
                    href={`/organisation/centres/${c.id}`}
                    className="font-medium text-primary-600 hover:underline dark:text-primary-400"
                  >
                    {c.name}
                  </Link>
                  <span className="ml-2 inline-flex gap-1 align-middle">
                    {c.isMain ? <Chip tone="primary">Head office</Chip> : null}
                    {!c.isActive ? <Chip>Closed</Chip> : null}
                  </span>
                </td>
                <td className="px-4 py-3 text-neutral-600 dark:text-neutral-400">
                  {c.city ?? "—"}
                </td>
                <td className="px-4 py-3">
                  <UsageMeter
                    used={c.staff}
                    limit={limits.staffPerInstitute}
                    label={`${c.name} staff`}
                  />
                </td>
                <td className="px-4 py-3">
                  <UsageMeter
                    used={c.students}
                    limit={limits.studentsPerInstitute}
                    label={`${c.name} students`}
                  />
                </td>
                <td className="px-4 py-3 text-right">
                  {c.isMain ? null : (
                    <Button
                      variant="ghost"
                      size="xs"
                      loading={busy === c.id}
                      onClick={() => void toggle(c.id, !c.isActive)}
                    >
                      {c.isActive ? "Close" : "Reopen"}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="px-4 pt-3 text-xs text-neutral-500 dark:text-neutral-400">
        Admins who run every centre count at the head office. Closing a centre keeps its people and
        data and frees its place in your licence.
      </p>
    </Card>
  );
}

function OrganisationContent() {
  const { user } = useAuth();
  const api = useOrganisationApi();
  const [org, setOrg] = React.useState<OrganisationView | null>(null);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const headOffice = runsOrganisation(user);

  const load = React.useCallback(() => {
    setStatus("loading");
    api
      .view()
      .then((o) => {
        setOrg(o);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    if (headOffice) load();
  }, [headOffice, load]);

  if (!headOffice) {
    return (
      <main>
        <PageHeader title="Organisation" />
        <p className="mt-4 text-sm text-neutral-600 dark:text-neutral-400">
          You run {user?.institute?.name ?? "one centre"}. The licence and the other centres are
          managed by your head office.
        </p>
      </main>
    );
  }

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Organisation"
        subtitle={org ? `${org.branding.name}: your licence, centres and branding.` : undefined}
        actions={
          <Link href="/organisation/branding">
            <Button variant="secondary">Branding</Button>
          </Link>
        }
      />
      {status === "loading" && !org ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : status === "error" || !org ? (
        <Card>
          <RetryInline message="Couldn't load your organisation" onRetry={load} />
        </Card>
      ) : (
        <>
          <LicenceCard org={org} />
          <CentresCard org={org} onChange={setOrg} />
        </>
      )}
    </main>
  );
}

export default function OrganisationPage() {
  return (
    <RequirePermission permission="organisation:manage">
      <OrganisationContent />
    </RequirePermission>
  );
}
