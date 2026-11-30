"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { ApiError, useAuth } from "@examora/auth-client";
import {
  FEE_FIELD_TYPES,
  type FeeCustomFieldView,
  type FeeFieldTarget,
  type FeeFieldType,
  type FeeSettingsView,
} from "@examora/types";
import { Button, FieldError, Input, Label } from "@examora/ui";
import { FeeGstSettings } from "@/components/fee-gst-settings";
import { FeeOnlineSettings } from "@/components/fee-online-settings";
import { useAsync } from "@/components/fees-ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { SelectField } from "@/components/ui/select-field";
import { Skeleton } from "@/components/ui/skeleton";
import { useFeesApi } from "@/lib/fees-api";

const message = (err: unknown, fallback: string) =>
  err instanceof ApiError ? err.message : fallback;
const typeLabel = (t: FeeFieldType) => FEE_FIELD_TYPES.find((x) => x.key === t)?.label ?? t;

function Toggle({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-1.5 text-xs text-neutral-700 dark:text-neutral-300">
      <input
        type="checkbox"
        className="size-4 rounded border-neutral-300 text-primary-600"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

function AddField({ target, onAdded }: { target: FeeFieldTarget; onAdded: () => void }) {
  const api = useFeesApi();
  const [label, setLabel] = React.useState("");
  const [type, setType] = React.useState<FeeFieldType>("TEXT");
  const [options, setOptions] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  async function add(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.createField({
        appliesTo: target,
        label,
        type,
        options:
          type === "SELECT"
            ? options
                .split(",")
                .map((o) => o.trim())
                .filter(Boolean)
            : [],
      });
      setLabel("");
      setOptions("");
      setType("TEXT");
      onAdded();
    } catch (err) {
      setError(message(err, "Couldn't add the field"));
    } finally {
      setSaving(false);
    }
  }
  return (
    <form
      onSubmit={add}
      className="mt-4 flex flex-col gap-2 border-t border-neutral-100 pt-4 dark:border-neutral-800"
    >
      <div className="grid gap-2 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
        <div>
          <Label htmlFor={`add-${target}`}>New field</Label>
          <Input
            id={`add-${target}`}
            value={label}
            placeholder={target === "ACCOUNT" ? "e.g. Admission form no." : "e.g. Paid by"}
            onChange={(e) => setLabel(e.target.value)}
          />
        </div>
        <SelectField
          id={`add-${target}-type`}
          label="Kind"
          value={type}
          onChange={(v) => setType(v as FeeFieldType)}
          options={FEE_FIELD_TYPES.map((t) => ({ value: t.key, label: t.label }))}
        />
        <Button type="submit" size="sm" loading={saving} disabled={label.trim().length < 2}>
          <Plus size={15} aria-hidden="true" /> Add
        </Button>
      </div>
      {type === "SELECT" ? (
        <div>
          <Label htmlFor={`add-${target}-opts`}>Choices, separated by commas</Label>
          <Input
            id={`add-${target}-opts`}
            value={options}
            placeholder="e.g. Student, Parent, Guardian"
            onChange={(e) => setOptions(e.target.value)}
          />
        </div>
      ) : null}
      {error ? <FieldError>{error}</FieldError> : null}
    </form>
  );
}

function FieldList({
  title,
  hint,
  target,
  fields,
  canEdit,
  onChanged,
}: {
  title: string;
  hint: string;
  target: FeeFieldTarget;
  fields: FeeCustomFieldView[];
  canEdit: boolean;
  onChanged: () => void;
}) {
  const api = useFeesApi();
  const [error, setError] = React.useState<string | null>(null);
  const mine = fields.filter((f) => f.appliesTo === target);
  async function patch(f: FeeCustomFieldView, body: Partial<FeeCustomFieldView>) {
    setError(null);
    try {
      await api.updateField(f.id, body);
      onChanged();
    } catch (err) {
      setError(message(err, "Couldn't change the field"));
    }
  }
  return (
    <Card>
      <h2 className="text-base font-semibold text-neutral-800 dark:text-white/90">{title}</h2>
      <p className="mb-3 text-sm text-neutral-500 dark:text-neutral-400">{hint}</p>
      {mine.length === 0 ? (
        <p className="text-sm text-neutral-500">None yet.</p>
      ) : (
        <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
          {mine.map((f) => (
            <li
              key={f.id}
              className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p
                  className={
                    f.isActive
                      ? "font-medium text-neutral-800 dark:text-white/90"
                      : "font-medium text-neutral-400 line-through"
                  }
                >
                  {f.label}
                </p>
                <p className="text-xs text-neutral-500">
                  {typeLabel(f.type)}
                  {f.type === "SELECT" ? `: ${f.options.join(", ")}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Toggle
                  label="Required"
                  checked={f.required}
                  disabled={!canEdit}
                  onChange={(v) => void patch(f, { required: v })}
                />
                <Toggle
                  label="On receipt"
                  checked={f.onReceipt}
                  disabled={!canEdit}
                  onChange={(v) => void patch(f, { onReceipt: v })}
                />
                {canEdit ? (
                  <Button
                    size="xss"
                    variant="ghost"
                    onClick={() => void patch(f, { isActive: !f.isActive })}
                  >
                    {f.isActive ? "Stop asking" : "Ask again"}
                  </Button>
                ) : f.isActive ? null : (
                  <Chip tone="neutral">Not asked</Chip>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {error ? <FieldError>{error}</FieldError> : null}
      {canEdit ? <AddField target={target} onAdded={onChanged} /> : null}
    </Card>
  );
}

function ReminderSettings({ initial, canEdit }: { initial: FeeSettingsView; canEdit: boolean }) {
  const api = useFeesApi();
  const [s, setS] = React.useState(initial);
  const [saving, setSaving] = React.useState(false);
  const [saved, setSaved] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  async function save() {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      setS(await api.updateSettings(s));
      setSaved(true);
    } catch (err) {
      setError(message(err, "Couldn't save the settings"));
    } finally {
      setSaving(false);
    }
  }
  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-base font-semibold text-neutral-800 dark:text-white/90">
          Reminders and receipts
        </h2>
        <p className="text-sm text-neutral-500 dark:text-neutral-400">
          Reminders go out every morning at 9 to students with fees due, in the app and by email.
        </p>
      </div>
      <Toggle
        label="Send fee reminders automatically"
        checked={s.autoReminders}
        disabled={!canEdit}
        onChange={(v) => setS({ ...s, autoReminders: v })}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="set-before">Remind this many days before a due date</Label>
          <Input
            id="set-before"
            type="number"
            min={0}
            max={30}
            disabled={!canEdit || !s.autoReminders}
            value={s.remindDaysBefore}
            onChange={(e) =>
              setS({
                ...s,
                remindDaysBefore: Math.max(0, Math.min(30, Number(e.target.value) || 0)),
              })
            }
          />
        </div>
        <div>
          <Label htmlFor="set-every">While overdue, remind again every (days)</Label>
          <Input
            id="set-every"
            type="number"
            min={1}
            max={60}
            disabled={!canEdit || !s.autoReminders}
            value={s.overdueEveryDays}
            onChange={(e) =>
              setS({
                ...s,
                overdueEveryDays: Math.max(1, Math.min(60, Number(e.target.value) || 1)),
              })
            }
          />
        </div>
      </div>
      <div>
        <Label htmlFor="set-note">Small print on every receipt</Label>
        <textarea
          id="set-note"
          rows={2}
          disabled={!canEdit}
          value={s.receiptNote ?? ""}
          placeholder="e.g. Fees once paid are not refundable."
          onChange={(e) => setS({ ...s, receiptNote: e.target.value })}
          className="w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm disabled:opacity-60 dark:border-neutral-800 dark:bg-neutral-900"
        />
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

function SettingsContent() {
  const api = useFeesApi();
  const { user } = useAuth();
  const canEdit = !user?.institute;
  const fields = useAsync(() => api.fields(), []);
  const settings = useAsync(() => api.settings(), []);
  const online = useAsync(() => api.onlineSettings(), []);
  const gst = useAsync(() => api.gstSettings(), []);

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Fee settings"
        subtitle={
          canEdit
            ? "Online payment, your own fields on fee accounts and payments, reminders and the receipt's small print — the same for every centre."
            : "Set by head office for every centre. Ask them to change these."
        }
      />
      {fields.status === "loading" ||
      settings.status === "loading" ||
      online.status === "loading" ||
      gst.status === "loading" ? (
        <Skeleton className="h-48 w-full" />
      ) : fields.status === "error" ||
        settings.status === "error" ||
        online.status === "error" ||
        gst.status === "error" ||
        !fields.data ||
        !settings.data ||
        !online.data ||
        !gst.data ? (
        <RetryInline
          message="Couldn't load fee settings"
          onRetry={() => {
            fields.reload();
            settings.reload();
            online.reload();
            gst.reload();
          }}
        />
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            <FieldList
              title="On each student's fee"
              hint="Asked when a fee is applied, e.g. admission form number or scholarship."
              target="ACCOUNT"
              fields={fields.data}
              canEdit={canEdit}
              onChanged={fields.reload}
            />
            <FieldList
              title="On each payment"
              hint="Asked when a payment is recorded, e.g. who paid or the bank."
              target="PAYMENT"
              fields={fields.data}
              canEdit={canEdit}
              onChanged={fields.reload}
            />
          </div>
          <FeeOnlineSettings initial={online.data} canEdit={canEdit} />
          <FeeGstSettings initial={gst.data} canEdit={canEdit} />
          <ReminderSettings initial={settings.data} canEdit={canEdit} />
        </>
      )}
    </main>
  );
}

export default function FeeSettingsPage() {
  return (
    <RequirePermission permission="fees:configure">
      <SettingsContent />
    </RequirePermission>
  );
}
