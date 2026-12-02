"use client";

import * as React from "react";
import { useParams, useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { ApiError } from "@examora/auth-client";
import type { ClientDetailView, LicenceModuleKey, PlanView } from "@examora/types";
import { Button, FieldError } from "@examora/ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { SelectField } from "@/components/ui/select-field";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ModulePicker,
  NumberField,
  SectionTitle,
  TextField,
  UsageMeter,
  fromLimit,
  generatePassword,
  toCode,
  toLimit,
} from "@/components/platform/platform-ui";
import { BrandColorPicker, BrandPreview, LogoField } from "@/components/platform/branding-ui";
import {
  dayEnd,
  dayStart,
  formatDate,
  formatLimit,
  licenceState,
  toDateInput,
  usePlatformApi,
} from "@/lib/platform-api";

const TH =
  "whitespace-nowrap border-b border-neutral-200 dark:border-neutral-800 px-4 py-3 text-sm font-medium text-neutral-700 dark:text-neutral-300";

type Api = ReturnType<typeof usePlatformApi>;

const message = (err: unknown, fallback: string) =>
  err instanceof ApiError ? err.message : fallback;

/** Small "Saved" tick that fades after a moment. */
function useSaved(): [boolean, () => void] {
  const [saved, setSaved] = React.useState(false);
  const flash = React.useCallback(() => {
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2500);
  }, []);
  return [saved, flash];
}

function Saved({ show }: { show: boolean }) {
  return show ? (
    <span className="inline-flex items-center gap-1 text-sm text-success-700 dark:text-success-400">
      <CheckCircle2 size={16} aria-hidden="true" /> Saved
    </span>
  ) : null;
}

// ------------------------------------------------------------------ licence

function LicenceCard({
  client,
  plans,
  api,
  onChange,
}: {
  client: ClientDetailView;
  plans: PlanView[];
  api: Api;
  onChange: (c: ClientDetailView) => void;
}) {
  const init = React.useCallback(
    () => ({
      planId: client.licence.planId ?? "",
      startsAt: toDateInput(client.licence.startsAt),
      endsAt: toDateInput(client.licence.endsAt),
      institutes: fromLimit(client.overrides.institutes),
      staff: fromLimit(client.overrides.staffPerInstitute),
      students: fromLimit(client.overrides.studentsPerInstitute),
      messages: fromLimit(client.overrides.messagesPerMonth),
      extra: client.extraModules,
    }),
    [client],
  );
  const [f, setF] = React.useState(init);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [saved, flash] = useSaved();
  React.useEffect(() => setF(init()), [init]);

  const plan = plans.find((p) => p.id === f.planId);
  const planModules = plan?.modules ?? [];
  const planLimit = (n: number | null | undefined) =>
    `Plan: ${n === undefined ? "—" : formatLimit(n ?? null)}`;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const next = await api.updateLicence(client.id, {
        planId: f.planId || undefined,
        startsAt: dayStart(f.startsAt),
        endsAt: dayEnd(f.endsAt),
        maxInstitutes: toLimit(f.institutes),
        maxStaffPerInstitute: toLimit(f.staff),
        maxStudentsPerInstitute: toLimit(f.students),
        maxMessagesPerMonth: toLimit(f.messages),
        // Modules the plan already has needn't be stored as add-ons.
        extraModules: f.extra.filter((k) => !planModules.includes(k)),
      });
      onChange(next);
      flash();
    } catch (err) {
      setError(message(err, "Couldn't save the licence"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <SectionTitle
        title="Licence"
        body="Limits come from the plan unless you set this client's own. Add-on modules are on top of the plan's."
      />
      <form onSubmit={save} className="flex flex-col gap-5">
        <div className="grid gap-4 md:grid-cols-3">
          <SelectField
            id="plan"
            label="Plan"
            value={f.planId}
            options={[
              ...(f.planId ? [] : [{ value: "", label: "— choose —" }]),
              ...plans
                .filter((p) => p.isActive || p.id === f.planId)
                .map((p) => ({ value: p.id, label: p.isActive ? p.name : `${p.name} (retired)` })),
            ]}
            onChange={(planId) => setF({ ...f, planId })}
          />
          <TextField
            id="lic-start"
            label="Starts"
            type="date"
            value={f.startsAt}
            onChange={(startsAt) => setF({ ...f, startsAt })}
          />
          <TextField
            id="lic-end"
            label="Ends"
            type="date"
            value={f.endsAt}
            onChange={(endsAt) => setF({ ...f, endsAt })}
            hint="Empty: no end date. After this day, nobody at the client can sign in."
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <NumberField
            id="lim-inst"
            label="Franchisees"
            value={f.institutes}
            placeholder={planLimit(plan?.limits.institutes)}
            onChange={(institutes) => setF({ ...f, institutes })}
          />
          <NumberField
            id="lim-staff"
            label="Staff per franchisee"
            value={f.staff}
            placeholder={planLimit(plan?.limits.staffPerInstitute)}
            onChange={(staff) => setF({ ...f, staff })}
          />
          <NumberField
            id="lim-students"
            label="Students per franchisee"
            value={f.students}
            placeholder={planLimit(plan?.limits.studentsPerInstitute)}
            onChange={(students) => setF({ ...f, students })}
          />
          <NumberField
            id="lim-messages"
            label="Texts a month (SMS & WhatsApp)"
            value={f.messages}
            placeholder={planLimit(plan?.limits.messagesPerMonth)}
            onChange={(messages) => setF({ ...f, messages })}
          />
        </div>
        <div>
          <p className="mb-2 text-sm font-medium text-neutral-700 dark:text-neutral-300">Modules</p>
          <ModulePicker
            idPrefix="client-mod"
            value={f.extra as LicenceModuleKey[]}
            included={planModules}
            onChange={(extra) => setF({ ...f, extra })}
          />
          <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
            Courses, batches, quizzes, mentoring and notifications are part of every plan.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <FieldError>{error}</FieldError>
          <Saved show={saved} />
          <Button type="submit" loading={saving}>
            Save licence
          </Button>
        </div>
      </form>
    </Card>
  );
}

// --------------------------------------------------------------- franchisees

function FranchiseesCard({
  client,
  api,
  onChange,
}: {
  client: ClientDetailView;
  api: Api;
  onChange: (c: ClientDetailView) => void;
}) {
  const [adding, setAdding] = React.useState(false);
  const [form, setForm] = React.useState({ name: "", code: "", city: "" });
  const [codeTouched, setCodeTouched] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);
  const limits = client.licence.limits;
  const open = client.instituteUsage.filter((i) => i.isActive).length;
  const full = limits.institutes !== null && open >= limits.institutes;

  async function add(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy("add");
    try {
      onChange(
        await api.addInstitute(client.id, {
          name: form.name,
          code: form.code,
          city: form.city || null,
        }),
      );
      setForm({ name: "", code: "", city: "" });
      setCodeTouched(false);
      setAdding(false);
    } catch (err) {
      setError(message(err, "Couldn't add the franchisee"));
    } finally {
      setBusy(null);
    }
  }

  async function toggle(id: string, isActive: boolean) {
    setError(null);
    setBusy(id);
    try {
      onChange(await api.updateInstitute(client.id, id, { isActive }));
    } catch (err) {
      setError(message(err, "Couldn't update the franchisee"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card density="compact" className="min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-3 p-2">
        <SectionTitle
          title="Franchisees"
          body={`${open} open of ${formatLimit(limits.institutes).toLowerCase()} allowed. Staff and student limits apply to each one.`}
        />
        {!adding ? (
          <Button
            variant="secondary"
            onClick={() => setAdding(true)}
            disabled={full}
            title={full ? "The licence limit is reached; raise it above first" : undefined}
          >
            Add franchisee
          </Button>
        ) : null}
      </div>
      {adding ? (
        <form
          onSubmit={add}
          className="mx-2 mb-4 grid gap-3 rounded-md border border-neutral-200 p-4 dark:border-neutral-800 md:grid-cols-[2fr_1fr_1fr_auto]"
        >
          <TextField
            id="fr-name"
            label="Name"
            value={form.name}
            placeholder="Nashik – College Road"
            onChange={(name) =>
              setForm((f) => ({ ...f, name, ...(codeTouched ? {} : { code: toCode(name) }) }))
            }
            required
          />
          <TextField
            id="fr-code"
            label="Code"
            value={form.code}
            onChange={(code) => {
              setCodeTouched(true);
              setForm((f) => ({ ...f, code }));
            }}
            required
          />
          <TextField
            id="fr-city"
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
              <th className={TH}>Franchisee</th>
              <th className={TH}>City</th>
              <th className={TH}>Staff</th>
              <th className={TH}>Students</th>
              <th className={TH}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {client.instituteUsage.map((i) => (
              <tr key={i.id} className={i.isActive ? "" : "opacity-60"}>
                <td className="px-4 py-3">
                  <span className="font-medium text-neutral-800 dark:text-white/90">{i.name}</span>
                  <span className="ml-2 inline-flex gap-1 align-middle">
                    {i.isMain ? <Chip tone="primary">Head office</Chip> : null}
                    {!i.isActive ? <Chip>Closed</Chip> : null}
                  </span>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">{i.code}</p>
                </td>
                <td className="px-4 py-3 text-neutral-600 dark:text-neutral-400">
                  {i.city ?? "—"}
                </td>
                <td className="px-4 py-3">
                  <UsageMeter
                    used={i.staff}
                    limit={limits.staffPerInstitute}
                    label={`${i.name} staff`}
                  />
                </td>
                <td className="px-4 py-3">
                  <UsageMeter
                    used={i.students}
                    limit={limits.studentsPerInstitute}
                    label={`${i.name} students`}
                  />
                </td>
                <td className="px-4 py-3 text-right">
                  {i.isMain ? null : (
                    <Button
                      variant="ghost"
                      size="xs"
                      loading={busy === i.id}
                      onClick={() => void toggle(i.id, !i.isActive)}
                    >
                      {i.isActive ? "Close" : "Reopen"}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="px-4 pt-3 text-xs text-neutral-500 dark:text-neutral-400">
        Client-wide staff, such as the client&rsquo;s own admins, count at the head office. A closed
        franchisee keeps its people and data but frees its place in the licence.
      </p>
    </Card>
  );
}

// ------------------------------------------------------------------- admins

function AdminsCard({
  client,
  api,
  onChange,
}: {
  client: ClientDetailView;
  api: Api;
  onChange: (c: ClientDetailView) => void;
}) {
  const [adding, setAdding] = React.useState(false);
  const blank = () => ({ firstName: "", lastName: "", email: "", password: generatePassword() });
  const [form, setForm] = React.useState(blank);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [created, setCreated] = React.useState<{ email: string; password: string } | null>(null);
  const institute = new Map(client.instituteUsage.map((i) => [i.id, i.name]));

  async function add(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      onChange(
        await api.addAdmin(client.id, {
          email: form.email,
          firstName: form.firstName,
          lastName: form.lastName || null,
          password: form.password,
        }),
      );
      setCreated({ email: form.email, password: form.password });
      setForm(blank());
      setAdding(false);
    } catch (err) {
      setError(message(err, "Couldn't add the admin"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <SectionTitle
          title="Admins"
          body="The client's own administrators. They add mentors, students and batches themselves."
        />
        {!adding ? (
          <Button variant="secondary" onClick={() => setAdding(true)}>
            Add admin
          </Button>
        ) : null}
      </div>
      {created ? (
        <div className="mb-4 rounded-md border border-success-200 bg-success-50 p-3 text-sm text-success-800 dark:border-success-500/30 dark:bg-success-500/10 dark:text-success-300">
          {created.email} can sign in now with the password{" "}
          <code className="rounded bg-white/70 px-1.5 py-0.5 font-mono dark:bg-black/30">
            {created.password}
          </code>
          . Share it securely; it isn&rsquo;t shown again.
        </div>
      ) : null}
      {adding ? (
        <form
          onSubmit={add}
          className="mb-4 grid gap-3 rounded-md border border-neutral-200 p-4 dark:border-neutral-800 md:grid-cols-2"
        >
          <TextField
            id="ad-first"
            label="First name"
            value={form.firstName}
            onChange={(firstName) => setForm((f) => ({ ...f, firstName }))}
            required
          />
          <TextField
            id="ad-last"
            label="Last name"
            value={form.lastName}
            onChange={(lastName) => setForm((f) => ({ ...f, lastName }))}
          />
          <TextField
            id="ad-email"
            label="Email"
            type="email"
            value={form.email}
            onChange={(email) => setForm((f) => ({ ...f, email }))}
            required
          />
          <TextField
            id="ad-password"
            label="Password"
            value={form.password}
            onChange={(password) => setForm((f) => ({ ...f, password }))}
            hint="At least 12 characters."
            required
          />
          <div className="flex flex-wrap items-center justify-end gap-2 md:col-span-2">
            <FieldError>{error}</FieldError>
            <Button type="button" variant="ghost" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Add admin
            </Button>
          </div>
        </form>
      ) : null}
      {client.admins.length === 0 ? (
        <p className="text-sm text-neutral-500 dark:text-neutral-400">No admins yet.</p>
      ) : (
        <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {client.admins.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div className="min-w-0">
                <p className="font-medium text-neutral-800 dark:text-white/90">
                  {[a.firstName, a.lastName].filter(Boolean).join(" ") || a.email}
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">{a.email}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-neutral-500 dark:text-neutral-400">
                  {a.instituteId
                    ? (institute.get(a.instituteId) ?? "One franchisee")
                    : "All franchisees"}
                </span>
                {a.status !== "ACTIVE" ? (
                  <Chip tone="warning">{a.status.toLowerCase()}</Chip>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ contact

function ContactCard({
  client,
  api,
  onChange,
}: {
  client: ClientDetailView;
  api: Api;
  onChange: (c: ClientDetailView) => void;
}) {
  const init = React.useCallback(
    () => ({
      name: client.name,
      contactName: client.contactName ?? "",
      contactEmail: client.contactEmail ?? "",
      contactPhone: client.contactPhone ?? "",
      notes: client.notes ?? "",
    }),
    [client],
  );
  const [f, setF] = React.useState(init);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [saved, flash] = useSaved();
  React.useEffect(() => setF(init()), [init]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      onChange(await api.updateClient(client.id, f));
      flash();
    } catch (err) {
      setError(message(err, "Couldn't save"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <SectionTitle title="Details & contact" body="Only Examora sees the contact and notes." />
      <form onSubmit={save} className="flex flex-col gap-4">
        <TextField
          id="c-name"
          label="Client name"
          value={f.name}
          onChange={(name) => setF({ ...f, name })}
          required
        />
        <div className="grid gap-4 md:grid-cols-3">
          <TextField
            id="c-cname"
            label="Contact"
            value={f.contactName}
            onChange={(contactName) => setF({ ...f, contactName })}
          />
          <TextField
            id="c-cemail"
            label="Email"
            type="email"
            value={f.contactEmail}
            onChange={(contactEmail) => setF({ ...f, contactEmail })}
          />
          <TextField
            id="c-cphone"
            label="Phone"
            value={f.contactPhone}
            onChange={(contactPhone) => setF({ ...f, contactPhone })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="c-notes"
            className="text-sm font-medium text-neutral-700 dark:text-neutral-300"
          >
            Notes
          </label>
          <textarea
            id="c-notes"
            rows={3}
            value={f.notes}
            onChange={(e) => setF({ ...f, notes: e.target.value })}
            className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 dark:border-neutral-800 dark:bg-neutral-900 dark:text-white/90"
          />
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <FieldError>{error}</FieldError>
          <Saved show={saved} />
          <Button type="submit" variant="secondary" loading={saving}>
            Save details
          </Button>
        </div>
      </form>
    </Card>
  );
}

// ----------------------------------------------------------------- branding

const WEB_ORIGIN = process.env.NEXT_PUBLIC_WEB_ORIGIN ?? "http://localhost:3000";

function BrandingCard({
  client,
  api,
  onChange,
}: {
  client: ClientDetailView;
  api: Api;
  onChange: (c: ClientDetailView) => void;
}) {
  const init = React.useCallback(
    () => ({
      shortName: client.branding.shortName ?? "",
      brandColor: client.branding.brandColor,
      logoUrl: client.branding.logoUrl ?? "",
      domain: client.domain ?? "",
    }),
    [client],
  );
  const [f, setF] = React.useState(init);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [saved, flash] = useSaved();
  // Reset only for another client: a logo upload must not undo an unsaved colour.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  React.useEffect(() => setF(init()), [client.id]);

  /** The logo saves on its own request. */
  function logoChanged(next: ClientDetailView) {
    onChange(next);
    setF((prev) => ({ ...prev, logoUrl: next.branding.logoUrl ?? "" }));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      onChange(
        await api.updateClient(client.id, {
          shortName: f.shortName || null,
          brandColor: f.brandColor,
          logoUrl: f.logoUrl || null,
          domain: f.domain || null,
        }),
      );
      flash();
    } catch (err) {
      setError(message(err, "Couldn't save"));
    } finally {
      setSaving(false);
    }
  }

  const link = `${WEB_ORIGIN}/?client=${client.slug}`;
  return (
    <Card>
      <SectionTitle
        title="Branding & web address"
        body="The client's admins can change the short name, colour and logo themselves too."
      />
      <form onSubmit={save} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="flex flex-col gap-4">
          <TextField
            id="br-short"
            label="Short name"
            value={f.shortName}
            onChange={(shortName) => setF({ ...f, shortName })}
            hint="Up to 4 letters; empty = initials."
          />
          <LogoField
            logoUrl={f.logoUrl || null}
            onUpload={async (data) => logoChanged(await api.uploadLogo(client.id, data))}
            onRemove={async () => logoChanged(await api.removeLogo(client.id))}
          />
          <BrandColorPicker
            value={f.brandColor}
            onChange={(brandColor) => setF({ ...f, brandColor })}
          />
          <TextField
            id="br-domain"
            label="Own web address"
            value={f.domain}
            placeholder="learn.vds.in"
            onChange={(domain) => setF({ ...f, domain })}
            hint={
              <>
                Point the address at the Examora website, then enter it here (no https://). Until
                then, share <span className="font-mono">{link}</span>.
              </>
            }
          />
          <div className="flex flex-wrap items-center justify-end gap-3">
            <FieldError>{error}</FieldError>
            <Saved show={saved} />
            <Button type="submit" variant="secondary" loading={saving}>
              Save branding
            </Button>
          </div>
        </div>
        <BrandPreview
          name={client.name}
          shortName={f.shortName}
          logoUrl={f.logoUrl}
          brandColor={f.brandColor}
        />
      </form>
    </Card>
  );
}

// --------------------------------------------------------------------- page

function ClientContent() {
  const { id } = useParams<{ id: string }>();
  const justCreated = useSearchParams()?.get("created") === "1";
  const api = usePlatformApi();
  const [client, setClient] = React.useState<ClientDetailView | null>(null);
  const [plans, setPlans] = React.useState<PlanView[]>([]);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const [suspendOpen, setSuspendOpen] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [statusBusy, setStatusBusy] = React.useState(false);
  const [statusError, setStatusError] = React.useState<string | null>(null);

  const load = React.useCallback(() => {
    setStatus("loading");
    Promise.all([api.client(id), api.plans()])
      .then(([c, p]) => {
        setClient(c);
        setPlans(p);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  React.useEffect(() => load(), [load]);

  async function changeStatus(suspend: boolean) {
    if (!client) return;
    setStatusBusy(true);
    setStatusError(null);
    try {
      setClient(suspend ? await api.suspend(client.id, reason) : await api.reactivate(client.id));
      setSuspendOpen(false);
      setReason("");
    } catch (err) {
      setStatusError(message(err, "Couldn't change the status"));
    } finally {
      setStatusBusy(false);
    }
  }

  if (status === "loading" && !client) {
    return (
      <main className="flex flex-col gap-4">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-64 w-full" />
      </main>
    );
  }
  if (status === "error" || !client) {
    return (
      <main>
        <RetryInline message="Couldn't load this client" onRetry={load} />
      </main>
    );
  }

  const state = licenceState(client);
  const suspended = client.status === "SUSPENDED";

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title={client.name}
        trail={[{ label: "Clients", href: "/platform/clients" }]}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <Chip tone={state.tone}>{state.label}</Chip>
            <span>
              {client.licence.planName ?? "No plan"} · code {client.slug} · since{" "}
              {formatDate(client.createdAt)}
            </span>
          </span>
        }
        actions={
          suspended ? (
            <Button variant="success" loading={statusBusy} onClick={() => void changeStatus(false)}>
              Reactivate
            </Button>
          ) : (
            <Button variant="dangernormal" onClick={() => setSuspendOpen(true)}>
              Suspend
            </Button>
          )
        }
      />

      {justCreated ? (
        <div className="rounded-md border border-success-200 bg-success-50 p-4 text-sm text-success-800 dark:border-success-500/30 dark:bg-success-500/10 dark:text-success-300">
          {client.name} is set up. Its first admin can sign in now with the password you set.
        </div>
      ) : null}

      {client.licence.block ? (
        <div className="flex gap-3 rounded-md border border-danger-200 bg-danger-50 p-4 text-sm text-danger-800 dark:border-danger-500/30 dark:bg-danger-500/10 dark:text-danger-300">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-medium">
              {client.licence.block === "SUSPENDED"
                ? "Suspended: nobody at this client can sign in or use Examora."
                : client.licence.block === "EXPIRED"
                  ? `The licence ended on ${formatDate(client.licence.endsAt)}: nobody at this client can sign in.`
                  : `The licence starts on ${formatDate(client.licence.startsAt)}.`}
            </p>
            {client.statusReason ? <p className="mt-1">Reason: {client.statusReason}</p> : null}
            <p className="mt-1">Their data is kept and comes back as it was.</p>
          </div>
        </div>
      ) : null}
      {statusError ? <FieldError>{statusError}</FieldError> : null}

      <LicenceCard client={client} plans={plans} api={api} onChange={setClient} />
      <FranchiseesCard client={client} api={api} onChange={setClient} />
      <div className="grid gap-6 xl:grid-cols-2">
        <AdminsCard client={client} api={api} onChange={setClient} />
        <ContactCard client={client} api={api} onChange={setClient} />
      </div>
      <BrandingCard client={client} api={api} onChange={setClient} />

      <ConfirmDialog
        open={suspendOpen}
        title={`Suspend ${client.name}?`}
        message={
          <div className="flex flex-col gap-3">
            <p>
              Everyone at {client.name} is signed out the next time their app talks to Examora, and
              can&rsquo;t sign back in until you reactivate it. Nothing is deleted.
            </p>
            <TextField
              id="suspend-reason"
              label="Reason (only Examora sees this)"
              value={reason}
              onChange={setReason}
              placeholder="Invoice overdue"
            />
          </div>
        }
        confirmLabel="Suspend"
        tone="danger"
        submitting={statusBusy}
        error={statusError}
        onConfirm={() => void changeStatus(true)}
        onCancel={() => setSuspendOpen(false)}
      />
    </main>
  );
}

export default function PlatformClientPage() {
  return (
    <RequirePermission permission="platform:manage">
      <React.Suspense fallback={null}>
        <ClientContent />
      </React.Suspense>
    </RequirePermission>
  );
}
