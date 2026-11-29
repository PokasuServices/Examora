"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError } from "@examora/auth-client";
import type { PlanView } from "@examora/types";
import { Button, FieldError } from "@examora/ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SelectField } from "@/components/ui/select-field";
import {
  SectionTitle,
  TextField,
  generatePassword,
  toCode,
} from "@/components/platform/platform-ui";
import { dayEnd, dayStart, formatInr, formatLimit, usePlatformApi } from "@/lib/platform-api";

const today = () => new Date().toISOString().slice(0, 10);
const inAYear = () => {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
};

function NewClientContent() {
  const api = usePlatformApi();
  const router = useRouter();
  const [plans, setPlans] = React.useState<PlanView[]>([]);
  const [form, setForm] = React.useState({
    name: "",
    slug: "",
    planId: "",
    startsAt: today(),
    endsAt: inAYear(),
    contactName: "",
    contactEmail: "",
    contactPhone: "",
    notes: "",
    hoName: "Head office",
    hoCode: "head-office",
    hoCity: "",
    adminFirst: "",
    adminLast: "",
    adminEmail: "",
    adminPassword: generatePassword(),
  });
  const [slugTouched, setSlugTouched] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    api
      .plans()
      .then((rows) => {
        const usable = rows.filter((p) => p.isActive);
        setPlans(usable);
        setForm((f) => (f.planId ? f : { ...f, planId: usable[0]?.id ?? "" }));
      })
      .catch(() => setError("Couldn't load plans"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (key: keyof typeof form) => (value: string) =>
    setForm((f) => ({
      ...f,
      [key]: value,
      ...(key === "name" && !slugTouched ? { slug: toCode(value) } : {}),
    }));

  const plan = plans.find((p) => p.id === form.planId);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const created = await api.createClient({
        name: form.name,
        slug: form.slug,
        planId: form.planId,
        startsAt: dayStart(form.startsAt),
        endsAt: dayEnd(form.endsAt),
        contactName: form.contactName || null,
        contactEmail: form.contactEmail || null,
        contactPhone: form.contactPhone || null,
        notes: form.notes || null,
        headOffice: { name: form.hoName, code: form.hoCode, city: form.hoCity || null },
        admin: {
          email: form.adminEmail,
          firstName: form.adminFirst,
          lastName: form.adminLast || null,
          password: form.adminPassword,
        },
      });
      router.push(`/platform/clients/${created.id}?created=1`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't create the client");
      setSaving(false);
    }
  }

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="New client"
        subtitle="Sets up the licence, the head office and the client's first admin in one go."
        trail={[{ label: "Clients", href: "/platform/clients" }]}
      />
      <form onSubmit={submit} className="flex flex-col gap-6">
        <Card>
          <SectionTitle title="Client" />
          <div className="grid gap-4 md:grid-cols-2">
            <TextField
              id="name"
              label="Name"
              value={form.name}
              onChange={set("name")}
              placeholder="Shree Design Academy"
              required
            />
            <TextField
              id="slug"
              label="Code"
              value={form.slug}
              onChange={(v) => {
                setSlugTouched(true);
                set("slug")(v);
              }}
              hint="Lowercase letters, numbers and hyphens. Identifies the client in links."
              required
            />
          </div>
        </Card>

        <Card>
          <SectionTitle title="Licence" />
          <div className="grid gap-4 md:grid-cols-3">
            <SelectField
              id="plan"
              label="Plan"
              value={form.planId}
              options={plans.map((p) => ({
                value: p.id,
                label: `${p.name} · ${formatInr(p.priceMonthly)}/month`,
              }))}
              onChange={set("planId")}
            />
            <TextField
              id="startsAt"
              label="Starts"
              type="date"
              value={form.startsAt}
              onChange={set("startsAt")}
            />
            <TextField
              id="endsAt"
              label="Ends"
              type="date"
              value={form.endsAt}
              onChange={set("endsAt")}
              hint="Leave empty for no end date."
            />
          </div>
          {plan ? (
            <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-400">
              {formatLimit(plan.limits.institutes)} franchisee
              {plan.limits.institutes === 1 ? "" : "s"} ·{" "}
              {formatLimit(plan.limits.staffPerInstitute)} staff and{" "}
              {formatLimit(plan.limits.studentsPerInstitute)} students per franchisee ·{" "}
              {plan.modules.length} module{plan.modules.length === 1 ? "" : "s"}. Limits and add-ons
              can be adjusted for this client after it&rsquo;s created.
            </p>
          ) : null}
        </Card>

        <Card>
          <SectionTitle
            title="Head office"
            body="Every client starts with one institute. More franchisees can be added later."
          />
          <div className="grid gap-4 md:grid-cols-3">
            <TextField
              id="hoName"
              label="Name"
              value={form.hoName}
              onChange={set("hoName")}
              required
            />
            <TextField
              id="hoCode"
              label="Code"
              value={form.hoCode}
              onChange={set("hoCode")}
              required
            />
            <TextField id="hoCity" label="City" value={form.hoCity} onChange={set("hoCity")} />
          </div>
        </Card>

        <Card>
          <SectionTitle
            title="First admin"
            body="Can sign in straight away. Share the password with them securely; they can change it from their profile."
          />
          <div className="grid gap-4 md:grid-cols-2">
            <TextField
              id="adminFirst"
              label="First name"
              value={form.adminFirst}
              onChange={set("adminFirst")}
              required
            />
            <TextField
              id="adminLast"
              label="Last name"
              value={form.adminLast}
              onChange={set("adminLast")}
            />
            <TextField
              id="adminEmail"
              label="Email"
              type="email"
              value={form.adminEmail}
              onChange={set("adminEmail")}
              required
            />
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <TextField
                  id="adminPassword"
                  label="Password"
                  value={form.adminPassword}
                  onChange={set("adminPassword")}
                  hint="At least 12 characters."
                  required
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                className="mb-6"
                onClick={() => set("adminPassword")(generatePassword())}
              >
                New
              </Button>
            </div>
          </div>
        </Card>

        <Card>
          <SectionTitle
            title="Contact"
            body="Who to talk to about the licence. Only Examora sees this."
          />
          <div className="grid gap-4 md:grid-cols-3">
            <TextField
              id="contactName"
              label="Name"
              value={form.contactName}
              onChange={set("contactName")}
            />
            <TextField
              id="contactEmail"
              label="Email"
              type="email"
              value={form.contactEmail}
              onChange={set("contactEmail")}
            />
            <TextField
              id="contactPhone"
              label="Phone"
              value={form.contactPhone}
              onChange={set("contactPhone")}
            />
          </div>
          <div className="mt-4">
            <TextField id="notes" label="Notes" value={form.notes} onChange={set("notes")} />
          </div>
        </Card>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <FieldError>{error}</FieldError>
          <Link href="/platform/clients">
            <Button type="button" variant="secondary">
              Cancel
            </Button>
          </Link>
          <Button type="submit" loading={saving} disabled={!form.planId}>
            Create client
          </Button>
        </div>
      </form>
    </main>
  );
}

export default function NewClientPage() {
  return (
    <RequirePermission permission="platform:manage">
      <NewClientContent />
    </RequirePermission>
  );
}
