"use client";

import * as React from "react";
import { ApiError } from "@examora/auth-client";
import { GST_RATES, type FeeGstSettingsView } from "@examora/types";
import { Button, FieldError, Input, Label } from "@examora/ui";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { SelectField } from "@/components/ui/select-field";
import { useFeesApi } from "@/lib/fees-api";

const message = (err: unknown, fallback: string) =>
  err instanceof ApiError ? err.message : fallback;

/** Letters and digits of the centre code, at most 5 (matches the API's default). */
const defaultPrefix = (name: string) =>
  name
    .replace(/[^a-z0-9]/gi, "")
    .toUpperCase()
    .slice(0, 5) || "FEE";

function CentreRow({
  c,
  canEdit,
  onSaved,
}: {
  c: FeeGstSettingsView["centres"][number];
  canEdit: boolean;
  onSaved: (v: FeeGstSettingsView) => void;
}) {
  const api = useFeesApi();
  const [gstin, setGstin] = React.useState(c.gstin ?? "");
  const [prefix, setPrefix] = React.useState(c.receiptPrefix ?? "");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const dirty = gstin !== (c.gstin ?? "") || prefix !== (c.receiptPrefix ?? "");
  const shown = (prefix || defaultPrefix(c.name)).toUpperCase();

  async function save() {
    setSaving(true);
    setError(null);
    try {
      onSaved(
        await api.updateGstCentre(c.id, {
          gstin: gstin.trim() || null,
          receiptPrefix: prefix.trim() || null,
        }),
      );
    } catch (err) {
      setError(message(err, "Couldn't save the centre"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="grid gap-3 py-3 md:grid-cols-[minmax(0,1fr)_14rem_7rem_auto] md:items-end">
      <div className="min-w-0">
        <p className="font-medium text-neutral-800 dark:text-white/90">{c.name}</p>
        <p className="text-xs text-neutral-500">
          {c.gstin ? (
            <>
              Invoices read <span className="font-mono">{shown}/2627/00001</span>
            </>
          ) : (
            "No GSTIN: receipts stay ordinary receipts"
          )}
        </p>
      </div>
      <div>
        <Label htmlFor={`gstin-${c.id}`}>GSTIN</Label>
        <Input
          id={`gstin-${c.id}`}
          value={gstin}
          disabled={!canEdit}
          maxLength={15}
          className="font-mono uppercase"
          placeholder="27AAAAA0000A1Z5"
          onChange={(e) => setGstin(e.target.value.toUpperCase())}
        />
      </div>
      <div>
        <Label htmlFor={`prefix-${c.id}`}>Invoice prefix</Label>
        <Input
          id={`prefix-${c.id}`}
          value={prefix}
          disabled={!canEdit}
          maxLength={5}
          className="font-mono uppercase"
          placeholder={defaultPrefix(c.name)}
          onChange={(e) => setPrefix(e.target.value.toUpperCase())}
        />
      </div>
      {canEdit ? (
        <Button
          size="sm"
          variant="normal"
          loading={saving}
          disabled={!dirty}
          onClick={() => void save()}
        >
          Save
        </Button>
      ) : (
        <span />
      )}
      {error ? (
        <div className="md:col-span-4">
          <FieldError>{error}</FieldError>
        </div>
      ) : null}
    </li>
  );
}

/** GST on fees (phase 10, ADR-0033): head office only. */
export function FeeGstSettings({
  initial,
  canEdit,
}: {
  initial: FeeGstSettingsView;
  canEdit: boolean;
}) {
  const api = useFeesApi();
  const [s, setS] = React.useState(initial);
  const [enabled, setEnabled] = React.useState(initial.enabled);
  const [rate, setRate] = React.useState(String(initial.rate));
  const [sac, setSac] = React.useState(initial.sac);
  const [legalName, setLegalName] = React.useState(initial.legalName ?? "");
  const [saving, setSaving] = React.useState(false);
  const [saved, setSaved] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const missing = s.centres.filter((c) => !c.gstin).length;

  async function save() {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const v = await api.updateGstSettings({
        enabled,
        rate: Number(rate),
        sac: sac.trim(),
        legalName: legalName.trim() || null,
      });
      setS(v);
      setSaved(true);
    } catch (err) {
      setError(message(err, "Couldn't save the GST settings"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-neutral-800 dark:text-white/90">GST</h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Fees are quoted including GST. Each payment at a centre with a GSTIN gets a tax invoice
            showing the taxable value, CGST and SGST.
          </p>
        </div>
        {s.enabled ? <Chip tone="success">On</Chip> : <Chip tone="neutral">Off</Chip>}
      </div>

      <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
        {s.centres.map((c) => (
          <CentreRow
            key={`${c.id}-${c.gstin}-${c.receiptPrefix}`}
            c={c}
            canEdit={canEdit}
            onSaved={setS}
          />
        ))}
      </ul>

      <div className="flex flex-col gap-4 border-t border-neutral-100 pt-4 dark:border-neutral-800">
        <label className="flex items-center gap-1.5 text-sm text-neutral-700 dark:text-neutral-300">
          <input
            type="checkbox"
            className="size-4 rounded border-neutral-300 text-primary-600"
            checked={enabled}
            disabled={!canEdit}
            onChange={(e) => {
              setEnabled(e.target.checked);
              setSaved(false);
            }}
          />
          Charge GST on fees
        </label>
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField
            id="gst-rate"
            label="Rate"
            value={rate}
            onChange={setRate}
            options={GST_RATES.map((r) => ({ value: String(r), label: `${r}%` }))}
          />
          <div>
            <Label htmlFor="gst-sac">SAC code</Label>
            <Input
              id="gst-sac"
              value={sac}
              disabled={!canEdit}
              inputMode="numeric"
              className="font-mono"
              onChange={(e) => setSac(e.target.value.replace(/\D/g, ""))}
            />
            <p className="mt-1 text-xs text-neutral-500">
              999293: commercial training and coaching
            </p>
          </div>
          <div>
            <Label htmlFor="gst-legal">Legal name on invoices</Label>
            <Input
              id="gst-legal"
              value={legalName}
              disabled={!canEdit}
              placeholder={s.organisationName}
              onChange={(e) => setLegalName(e.target.value)}
            />
          </div>
        </div>
        {enabled && missing ? (
          <p className="text-xs text-warning-700 dark:text-warning-300">
            {missing} centre{missing === 1 ? " has" : "s have"} no GSTIN and will keep issuing
            ordinary receipts.
          </p>
        ) : null}
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          Mark fee heads collected for others, such as an exam form fee, as &ldquo;No GST&rdquo; on
          the fee plan or the student&rsquo;s fee. Receipts already issued keep the GST they were
          issued with.
        </p>
      </div>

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
