"use client";

import * as React from "react";
import { CheckCircle2 } from "lucide-react";
import { ApiError, brandInitials, useAuth } from "@examora/auth-client";
import type { BrandColor, OrganisationView } from "@examora/types";
import { Button, FieldError } from "@examora/ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionTitle, TextField } from "@/components/platform/platform-ui";
import { BrandColorPicker, BrandPreview, LogoField } from "@/components/platform/branding-ui";
import { applyBrandColor } from "@/lib/brand-theme";
import { runsOrganisation, useOrganisationApi } from "@/lib/organisation-api";

function BrandingContent() {
  const { user, refetchUser } = useAuth();
  const api = useOrganisationApi();
  const [org, setOrg] = React.useState<OrganisationView | null>(null);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const [form, setForm] = React.useState({
    shortName: "",
    brandColor: null as BrandColor | null,
    logoUrl: "",
  });
  const [saving, setSaving] = React.useState(false);
  const [saved, setSaved] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const headOffice = runsOrganisation(user);

  const load = React.useCallback(() => {
    setStatus("loading");
    api
      .view()
      .then((o) => {
        setOrg(o);
        setForm({
          shortName: o.branding.shortName ?? "",
          brandColor: o.branding.brandColor,
          logoUrl: o.branding.logoUrl ?? "",
        });
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    if (headOffice) load();
  }, [headOffice, load]);

  // Try the colour on the whole page while choosing; put the saved one back on leaving.
  const savedColor = user?.client?.brandColor ?? null;
  React.useEffect(() => {
    applyBrandColor(form.brandColor);
  }, [form.brandColor]);
  React.useEffect(() => () => applyBrandColor(savedColor), [savedColor]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    setSaving(true);
    try {
      const next = await api.updateBranding({
        shortName: form.shortName || null,
        brandColor: form.brandColor,
        logoUrl: form.logoUrl || null,
      });
      setOrg(next);
      await refetchUser();
      setSaved(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save the branding");
    } finally {
      setSaving(false);
    }
  }

  /** The logo saves on its own; keep the form and the menu in step. */
  async function logoChanged(next: OrganisationView) {
    setOrg(next);
    setForm((f) => ({ ...f, logoUrl: next.branding.logoUrl ?? "" }));
    await refetchUser();
  }

  if (!headOffice) {
    return (
      <main>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          Branding is managed by your head office.
        </p>
      </main>
    );
  }

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Branding"
        trail={[{ label: "Organisation", href: "/organisation" }]}
        subtitle="How your institute looks to your students and staff, in the apps and on your website."
      />
      {status === "loading" && !org ? (
        <Skeleton className="h-80 w-full" />
      ) : status === "error" || !org ? (
        <Card>
          <RetryInline message="Couldn't load your branding" onRetry={load} />
        </Card>
      ) : (
        <form onSubmit={save} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Card>
            <SectionTitle
              title={org.branding.name}
              body="Your institute's name is set by Examora. Everything else here is yours to change."
            />
            <div className="flex flex-col gap-5">
              <TextField
                id="b-short"
                label="Short name"
                value={form.shortName}
                placeholder={brandInitials({ name: org.branding.name, shortName: null })}
                onChange={(shortName) => setForm((f) => ({ ...f, shortName }))}
                hint="Up to 4 letters, shown in the logo tile. Empty: your initials."
              />
              <BrandColorPicker
                value={form.brandColor}
                onChange={(brandColor) => setForm((f) => ({ ...f, brandColor }))}
              />
              <LogoField
                logoUrl={form.logoUrl || null}
                onUpload={async (data) => logoChanged(await api.uploadLogo(data))}
                onRemove={async () => logoChanged(await api.removeLogo())}
              />
            </div>
            <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
              <FieldError>{error}</FieldError>
              {saved ? (
                <span className="inline-flex items-center gap-1 text-sm text-success-700 dark:text-success-400">
                  <CheckCircle2 size={16} aria-hidden="true" /> Saved
                </span>
              ) : null}
              <Button type="submit" loading={saving}>
                Save branding
              </Button>
            </div>
          </Card>
          <div className="flex flex-col gap-3">
            <BrandPreview
              name={org.branding.name}
              shortName={form.shortName}
              logoUrl={form.logoUrl}
              brandColor={form.brandColor}
            />
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Students and staff see the change the next time a page loads. &ldquo;Powered by
              Examora&rdquo; stays at the foot of the menu.
            </p>
          </div>
        </form>
      )}
    </main>
  );
}

export default function BrandingPage() {
  return (
    <RequirePermission permission="organisation:manage">
      <BrandingContent />
    </RequirePermission>
  );
}
