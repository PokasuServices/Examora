"use client";

import * as React from "react";
import { Copy, FlaskConical, ShieldCheck } from "lucide-react";
import { ApiError } from "@examora/auth-client";
import type { FeeOnlineProvider, FeeOnlineSettingsView } from "@examora/types";
import { Button, FieldError, Input, Label } from "@examora/ui";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { useFeesApi } from "@/lib/fees-api";

const PROVIDERS: { key: FeeOnlineProvider; label: string; hint: string }[] = [
  { key: "OFF", label: "Off", hint: "Fees are paid at the centre office only." },
  {
    key: "RAZORPAY",
    label: "Razorpay",
    hint: "Students and parents pay by UPI, card or net banking. Money goes to your own Razorpay account.",
  },
  {
    key: "TEST",
    label: "Practice mode",
    hint: "Try the whole flow with pretend payments. Receipts are real, so use it on a test setup only.",
  },
];

/** Online payment settings (phase 8, ADR-0031): head office only. */
export function FeeOnlineSettings({
  initial,
  canEdit,
}: {
  initial: FeeOnlineSettingsView;
  canEdit: boolean;
}) {
  const api = useFeesApi();
  const [s, setS] = React.useState(initial);
  const [provider, setProvider] = React.useState(initial.provider);
  const [anyAmount, setAnyAmount] = React.useState(initial.anyAmount);
  const [keyId, setKeyId] = React.useState(initial.razorpayKeyId ?? "");
  const [keySecret, setKeySecret] = React.useState("");
  const [hookSecret, setHookSecret] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [saved, setSaved] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const choices = PROVIDERS.filter(
    (p) => p.key !== "TEST" || s.testAvailable || s.provider === "TEST",
  );

  async function save() {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const next = await api.updateOnlineSettings({
        provider,
        anyAmount,
        razorpayKeyId: keyId.trim() || null,
        ...(keySecret.trim() ? { razorpayKeySecret: keySecret.trim() } : {}),
        ...(hookSecret.trim() ? { razorpayWebhookSecret: hookSecret.trim() } : {}),
      });
      setS(next);
      setKeySecret("");
      setHookSecret("");
      setSaved(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save the settings");
    } finally {
      setSaving(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(s.webhookUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // The address stays visible to copy by hand.
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-neutral-800 dark:text-white/90">
            Online payment
          </h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Let students and parents pay fees from their own login. Each payment gets a receipt
            straight away, numbered like the office&rsquo;s.
          </p>
        </div>
        {s.provider === "RAZORPAY" ? (
          <Chip tone="success">Taking payments</Chip>
        ) : s.provider === "TEST" ? (
          <Chip tone="warning">Practice mode</Chip>
        ) : (
          <Chip tone="neutral">Off</Chip>
        )}
      </div>

      <fieldset className="grid gap-2 sm:grid-cols-3" disabled={!canEdit}>
        <legend className="sr-only">How to take payments</legend>
        {choices.map((p) => (
          <label
            key={p.key}
            className={`flex cursor-pointer flex-col gap-1 rounded-md border p-3 text-sm ${
              provider === p.key
                ? "border-primary-500 bg-primary-50 dark:bg-primary-500/10"
                : "border-neutral-200 dark:border-neutral-700"
            }`}
          >
            <span className="flex items-center gap-2 font-medium text-neutral-800 dark:text-white/90">
              <input
                type="radio"
                name="online-provider"
                checked={provider === p.key}
                onChange={() => setProvider(p.key)}
                className="accent-primary-600"
              />
              {p.key === "TEST" ? <FlaskConical size={14} aria-hidden="true" /> : null}
              {p.label}
            </span>
            <span className="text-xs text-neutral-500 dark:text-neutral-400">{p.hint}</span>
          </label>
        ))}
      </fieldset>

      {provider === "RAZORPAY" ? (
        <div className="flex flex-col gap-4 rounded-md bg-neutral-50 p-4 dark:bg-white/5">
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            In the Razorpay dashboard: <strong>Account &amp; Settings → API keys</strong> for the
            key id and secret, and turn on <strong>automatic capture</strong> of payments.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="rzp-key">Key id</Label>
              <Input
                id="rzp-key"
                value={keyId}
                disabled={!canEdit}
                placeholder="rzp_live_…"
                autoComplete="off"
                onChange={(e) => setKeyId(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="rzp-secret">Key secret</Label>
              <Input
                id="rzp-secret"
                type="password"
                value={keySecret}
                disabled={!canEdit}
                autoComplete="new-password"
                placeholder={s.hasKeySecret ? "Saved; type to replace" : "Paste the key secret"}
                onChange={(e) => setKeySecret(e.target.value)}
              />
            </div>
          </div>
          <div>
            <Label htmlFor="rzp-hook-url">Webhook address</Label>
            <div className="flex gap-2">
              <Input
                id="rzp-hook-url"
                value={s.webhookUrl}
                readOnly
                className="font-mono text-xs"
              />
              <Button type="button" size="sm" variant="ghost" onClick={() => void copy()}>
                <Copy size={14} aria-hidden="true" /> {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            <p className="mt-1 text-xs text-neutral-500">
              Add it under <strong>Webhooks</strong> with the events <code>payment.captured</code>,{" "}
              <code>payment.failed</code> and <code>order.paid</code>. It confirms payments even
              when someone closes the window too soon.
            </p>
          </div>
          <div className="sm:w-1/2">
            <Label htmlFor="rzp-hook-secret">Webhook secret</Label>
            <Input
              id="rzp-hook-secret"
              type="password"
              value={hookSecret}
              disabled={!canEdit}
              autoComplete="new-password"
              placeholder={
                s.hasWebhookSecret ? "Saved; type to replace" : "The secret you set on the webhook"
              }
              onChange={(e) => setHookSecret(e.target.value)}
            />
          </div>
          <p className="flex items-center gap-1.5 text-xs text-neutral-500">
            <ShieldCheck size={14} aria-hidden="true" /> Secrets are stored encrypted and never
            shown again.
          </p>
        </div>
      ) : null}

      {provider !== "OFF" ? (
        <label className="flex items-center gap-1.5 text-sm text-neutral-700 dark:text-neutral-300">
          <input
            type="checkbox"
            className="size-4 rounded border-neutral-300 text-primary-600"
            checked={anyAmount}
            disabled={!canEdit}
            onChange={(e) => setAnyAmount(e.target.checked)}
          />
          Let payers type their own amount (otherwise: what&rsquo;s due now, or the whole balance)
        </label>
      ) : null}

      {error ? <FieldError>{error}</FieldError> : null}
      {canEdit ? (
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
      ) : null}
    </Card>
  );
}
