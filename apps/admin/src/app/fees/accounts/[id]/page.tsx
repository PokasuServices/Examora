"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { BellRing, Pencil, Printer, ReceiptIndianRupee } from "lucide-react";
import { ApiError, useAuth } from "@examora/auth-client";
import {
  PAYMENT_MODES,
  type FeeAccountView,
  type FeeCustomFieldView,
  type FeeCustomValues,
  type FeeItem,
  type FeePaymentView,
  type FeeScheduleRow,
  type PaymentMode,
} from "@examora/types";
import { Button, FieldError, Input, Label } from "@examora/ui";
import {
  CustomFieldInputs,
  InstalmentChip,
  ItemsEditor,
  modeLabel,
  money,
  ScheduleEditor,
  shortDate,
  StandingChip,
  StatTile,
  sum,
  todayIso,
  useAsync,
} from "@/components/fees-ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { SelectField } from "@/components/ui/select-field";
import { Skeleton } from "@/components/ui/skeleton";
import { useFeesApi } from "@/lib/fees-api";

const message = (err: unknown, fallback: string) =>
  err instanceof ApiError ? err.message : fallback;

const REF_LABEL: Partial<Record<PaymentMode, string>> = {
  UPI: "UPI reference",
  CARD: "Card slip / last 4 digits",
  BANK_TRANSFER: "Bank reference (UTR)",
  CHEQUE: "Cheque number",
  ONLINE: "Transaction id",
};

function PaymentForm({
  account,
  fields,
  onDone,
  onCancel,
}: {
  account: FeeAccountView;
  fields: FeeCustomFieldView[];
  onDone: (p: FeePaymentView) => void;
  onCancel: () => void;
}) {
  const api = useFeesApi();
  const suggested = account.overdue || account.nextDue?.amount || account.balance;
  const [amount, setAmount] = React.useState(String(suggested));
  const [mode, setMode] = React.useState<PaymentMode>("UPI");
  const [reference, setReference] = React.useState("");
  const [paidOn, setPaidOn] = React.useState(todayIso());
  const [notes, setNotes] = React.useState("");
  const [custom, setCustom] = React.useState<FeeCustomValues>({});
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const p = await api.pay(account.id, {
        amount: Math.round(Number(amount.replace(/[^0-9]/g, ""))),
        mode,
        reference: reference || null,
        paidOn,
        notes: notes || null,
        customFields: custom,
      });
      onDone(p);
    } catch (err) {
      setError(message(err, "Couldn't record the payment"));
      setSaving(false);
    }
  }

  return (
    <Card className="border-primary-300 dark:border-primary-500/40">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <h2 className="text-base font-semibold text-neutral-800 dark:text-white/90">
          Record a payment
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Label htmlFor="pay-amount">Amount (₹)</Label>
            <Input
              id="pay-amount"
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <p className="mt-1 text-xs text-neutral-500">Up to {money(account.balance)}</p>
          </div>
          <SelectField
            id="pay-mode"
            label="Paid by"
            value={mode}
            onChange={(v) => setMode(v as PaymentMode)}
            options={PAYMENT_MODES.map((m) => ({ value: m.key, label: m.label }))}
          />
          <div>
            <Label htmlFor="pay-ref">{REF_LABEL[mode] ?? "Reference"}</Label>
            <Input
              id="pay-ref"
              value={reference}
              disabled={mode === "CASH"}
              placeholder={mode === "CASH" ? "Not needed for cash" : ""}
              onChange={(e) => setReference(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="pay-date">Paid on</Label>
            <Input
              id="pay-date"
              type="date"
              value={paidOn}
              max={todayIso()}
              onChange={(e) => setPaidOn(e.target.value)}
            />
          </div>
        </div>
        <CustomFieldInputs
          idPrefix="pay"
          fields={fields}
          target="PAYMENT"
          values={custom}
          onChange={setCustom}
        />
        <div>
          <Label htmlFor="pay-notes">Note (optional)</Label>
          <Input id="pay-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        {error ? <FieldError>{error}</FieldError> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="normal" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={saving}>
            Save and make receipt
          </Button>
        </div>
      </form>
    </Card>
  );
}

function EditFee({
  account,
  fields,
  gstEnabled,
  onSaved,
  onCancel,
}: {
  account: FeeAccountView;
  fields: FeeCustomFieldView[];
  gstEnabled: boolean;
  onSaved: (a: FeeAccountView) => void;
  onCancel: () => void;
}) {
  const api = useFeesApi();
  const [title, setTitle] = React.useState(account.title);
  const [items, setItems] = React.useState<FeeItem[]>(account.items.map((i) => ({ ...i })));
  const [discount, setDiscount] = React.useState(account.discount);
  const [reason, setReason] = React.useState(account.discountReason ?? "");
  const [schedule, setSchedule] = React.useState<FeeScheduleRow[]>(
    account.instalments.map((i) => ({ label: i.label, amount: i.amount, dueDate: i.dueDate })),
  );
  const [custom, setCustom] = React.useState<FeeCustomValues>(account.customFields);
  const [notes, setNotes] = React.useState(account.notes ?? "");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const net = Math.max(0, sum(items) - discount);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      onSaved(
        await api.updateAccount(account.id, {
          title,
          items,
          discount,
          discountReason: reason || null,
          instalments: schedule,
          customFields: custom,
          notes: notes || null,
        }),
      );
    } catch (err) {
      setError(message(err, "Couldn't save the changes"));
      setSaving(false);
    }
  }

  return (
    <Card className="flex flex-col gap-5 border-primary-300 dark:border-primary-500/40">
      <h2 className="text-base font-semibold text-neutral-800 dark:text-white/90">
        Change the fee or its instalments
      </h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="sm:col-span-1">
          <Label htmlFor="edit-title">Name on the receipt</Label>
          <Input id="edit-title" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="edit-discount">Discount (₹)</Label>
          <Input
            id="edit-discount"
            inputMode="numeric"
            value={discount || ""}
            onChange={(e) =>
              setDiscount(
                Math.max(0, Math.round(Number(e.target.value.replace(/[^0-9]/g, "")) || 0)),
              )
            }
          />
        </div>
        <div>
          <Label htmlFor="edit-reason">Reason</Label>
          <Input id="edit-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
      </div>
      <div>
        <p className="mb-2 text-xs font-medium text-neutral-500 dark:text-neutral-400">Fee heads</p>
        <ItemsEditor items={items} onChange={setItems} showGst={gstEnabled} />
      </div>
      <div>
        <p className="mb-2 text-xs font-medium text-neutral-500 dark:text-neutral-400">
          Instalments · {money(account.paid)} already paid is applied to them in order
        </p>
        <ScheduleEditor rows={schedule} net={net} onChange={setSchedule} />
      </div>
      <CustomFieldInputs
        idPrefix="edit"
        fields={fields}
        target="ACCOUNT"
        values={custom}
        onChange={setCustom}
      />
      <div>
        <Label htmlFor="edit-notes">Notes for staff</Label>
        <Input id="edit-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      {error ? <FieldError>{error}</FieldError> : null}
      <div className="flex justify-end gap-2">
        <Button variant="normal" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          size="sm"
          loading={saving}
          disabled={sum(schedule) !== net}
          onClick={() => void save()}
        >
          Save changes
        </Button>
      </div>
    </Card>
  );
}

function PaymentRow({
  p,
  canVoid,
  onVoid,
}: {
  p: FeePaymentView;
  canVoid: boolean;
  onVoid: (reason: string) => Promise<void>;
}) {
  const [asking, setAsking] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const voided = p.status === "VOID";
  return (
    <tr className="border-t border-neutral-100 align-top dark:border-neutral-800">
      <th scope="row" className="py-3 pr-3 text-left font-normal">
        <span
          className={
            voided
              ? "text-neutral-400 line-through"
              : "font-medium text-neutral-800 dark:text-white/90"
          }
        >
          {p.receiptNo}
        </span>
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          {shortDate(p.paidOn)} · {modeLabel(p.mode)}
          {p.reference ? ` · ${p.reference}` : ""}
          {p.recordedBy ? ` · by ${p.recordedBy.name}` : ""}
        </p>
        {voided ? (
          <p className="mt-1 text-xs text-danger-700 dark:text-danger-400">
            Void{p.voidedBy ? ` by ${p.voidedBy.name}` : ""}: {p.voidReason}
          </p>
        ) : null}
        {asking ? (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Input
              aria-label={`Why receipt ${p.receiptNo} is void`}
              placeholder="Why? e.g. cheque bounced"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-64"
            />
            <Button
              size="xs"
              variant="danger"
              loading={busy}
              disabled={reason.trim().length < 3}
              onClick={async () => {
                setBusy(true);
                await onVoid(reason.trim());
                setBusy(false);
                setAsking(false);
              }}
            >
              Void receipt
            </Button>
            <Button size="xs" variant="ghost" onClick={() => setAsking(false)}>
              Keep it
            </Button>
          </div>
        ) : null}
      </th>
      <td
        className={
          voided
            ? "py-3 pr-3 text-right tabular-nums text-neutral-400 line-through"
            : "py-3 pr-3 text-right font-medium tabular-nums"
        }
      >
        {money(p.amount)}
      </td>
      <td className="py-3 text-right">
        <div className="flex justify-end gap-1">
          <Link
            href={`/fees/receipts/${p.id}`}
            className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-primary-700 hover:bg-primary-50 dark:text-primary-300 dark:hover:bg-primary-500/10"
          >
            <Printer size={14} aria-hidden="true" /> Receipt
          </Link>
          {canVoid && !voided && !asking ? (
            <Button size="xss" variant="ghost" onClick={() => setAsking(true)}>
              Void
            </Button>
          ) : null}
        </div>
      </td>
    </tr>
  );
}

function AccountContent() {
  const { id } = useParams<{ id: string }>();
  const api = useFeesApi();
  const { user } = useAuth();
  const canVoid = !!user?.permissions.includes("fees:configure");
  const { data: a, status, reload, setData } = useAsync(() => api.account(id), [id]);
  const options = useAsync(() => api.options(), []);
  const [panel, setPanel] = React.useState<"" | "pay" | "edit">("");
  const [justPaid, setJustPaid] = React.useState<FeePaymentView | null>(null);
  const [note, setNote] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = React.useState(false);
  const [cancelling, setCancelling] = React.useState(false);
  const fields = options.data?.fields ?? [];

  if (status === "loading") return <Skeleton className="h-64 w-full" />;
  if (status === "error" || !a)
    return <RetryInline message="Couldn't load this fee account" onRetry={reload} />;

  const shownFields = fields.filter(
    (f) =>
      f.appliesTo === "ACCOUNT" &&
      a.customFields[f.key] !== undefined &&
      a.customFields[f.key] !== null,
  );

  async function remind() {
    setError(null);
    try {
      const r = await api.remind([a!.id]);
      setNote(
        r.sent
          ? `${a!.student.name} has been reminded.`
          : "Nothing to remind about, or they were reminded in the last day.",
      );
      reload();
    } catch (err) {
      setError(message(err, "Couldn't send the reminder"));
    }
  }

  async function setStatus(next: "ACTIVE" | "CANCELLED") {
    setError(null);
    try {
      setData(await api.updateAccount(a!.id, { status: next }));
    } catch (err) {
      setError(message(err, "Couldn't change it"));
    }
  }

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title={a.student.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            {a.title}
            {a.cohort ? ` · ${a.cohort.name}` : ""} · {a.instituteName}
            <StandingChip standing={a.standing} />
          </span>
        }
        actions={
          a.status === "ACTIVE" ? (
            <>
              {a.balance > 0 ? (
                <Button size="sm" variant="normal" onClick={() => void remind()}>
                  <BellRing size={15} aria-hidden="true" /> Remind
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="normal"
                onClick={() => setPanel(panel === "edit" ? "" : "edit")}
              >
                <Pencil size={15} aria-hidden="true" /> Change
              </Button>
              {a.balance > 0 ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setPanel("pay");
                    setJustPaid(null);
                  }}
                >
                  <ReceiptIndianRupee size={16} aria-hidden="true" /> Record payment
                </Button>
              ) : null}
            </>
          ) : undefined
        }
      />
      {note ? (
        <p className="text-sm text-success-700 dark:text-success-400" role="status">
          {note}
        </p>
      ) : null}
      {error ? <FieldError>{error}</FieldError> : null}

      {justPaid ? (
        <Card
          className="flex flex-wrap items-center justify-between gap-3 border-success-300 bg-success-50 dark:border-success-500/30 dark:bg-success-500/10"
          role="status"
        >
          <p className="text-sm text-success-800 dark:text-success-300">
            {money(justPaid.amount)} received · receipt <strong>{justPaid.receiptNo}</strong>. The
            student has been sent a copy.
          </p>
          <Link href={`/fees/receipts/${justPaid.id}`}>
            <Button size="sm" variant="success">
              <Printer size={15} aria-hidden="true" /> Print receipt
            </Button>
          </Link>
        </Card>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Fee"
          value={money(a.net)}
          note={
            a.discount
              ? `${money(a.gross)} less ${money(a.discount)}${a.discountReason ? ` (${a.discountReason})` : ""}`
              : undefined
          }
        />
        <StatTile label="Paid" value={money(a.paid)} tone="success" />
        <StatTile
          label="Balance"
          value={money(a.balance)}
          note={
            a.nextDue
              ? `Next: ${money(a.nextDue.amount)} on ${shortDate(a.nextDue.date, false)}`
              : undefined
          }
        />
        <StatTile
          label="Overdue"
          value={money(a.overdue)}
          tone={a.overdue ? "danger" : "neutral"}
        />
      </div>

      {panel === "pay" ? (
        <PaymentForm
          account={a}
          fields={fields}
          onCancel={() => setPanel("")}
          onDone={(p) => {
            setJustPaid(p);
            setPanel("");
            reload();
          }}
        />
      ) : null}
      {panel === "edit" ? (
        <EditFee
          account={a}
          fields={fields}
          gstEnabled={options.data?.gstEnabled ?? false}
          onCancel={() => setPanel("")}
          onSaved={(next) => {
            setData(next);
            setPanel("");
          }}
        />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 text-base font-semibold text-neutral-800 dark:text-white/90">
            Instalments
          </h2>
          <div className="overflow-x-auto">
            <table className="table-stack w-full min-w-[28rem] text-sm">
              <caption className="sr-only">Instalments and what has been paid towards each</caption>
              <thead>
                <tr className="text-left text-xs text-neutral-500 dark:text-neutral-400">
                  <th scope="col" className="pb-2 font-medium">
                    Instalment
                  </th>
                  <th scope="col" className="pb-2 pr-3 text-right font-medium">
                    Amount
                  </th>
                  <th scope="col" className="pb-2 pr-3 text-right font-medium">
                    Paid
                  </th>
                  <th scope="col" className="pb-2 text-right font-medium">
                    <span className="sr-only">Status</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {a.instalments.map((i) => (
                  <tr key={i.id} className="border-t border-neutral-100 dark:border-neutral-800">
                    <th scope="row" className="py-2.5 pr-3 text-left font-normal">
                      <span className="font-medium text-neutral-800 dark:text-white/90">
                        {i.label}
                      </span>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">
                        Due {shortDate(i.dueDate)}
                        {i.lastRemindedAt
                          ? ` · reminded ${shortDate(i.lastRemindedAt.slice(0, 10), false)}`
                          : ""}
                      </p>
                    </th>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{money(i.amount)}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">
                      {i.paid ? money(i.paid) : "—"}
                    </td>
                    <td className="py-2.5 text-right">
                      <InstalmentChip status={i.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <h2 className="mb-3 text-base font-semibold text-neutral-800 dark:text-white/90">
            Payments
          </h2>
          {a.payments.length === 0 ? (
            <p className="text-sm text-neutral-500 dark:text-neutral-400">Nothing paid yet.</p>
          ) : (
            <table className="w-full text-sm">
              <caption className="sr-only">Payments and receipts</caption>
              <tbody>
                {a.payments.map((p) => (
                  <PaymentRow
                    key={p.id}
                    p={p}
                    canVoid={canVoid}
                    onVoid={async (reason) => {
                      setError(null);
                      try {
                        await api.voidPayment(p.id, reason);
                        reload();
                      } catch (err) {
                        setError(message(err, "Couldn't void the receipt"));
                      }
                    }}
                  />
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>

      <Card>
        <h2 className="mb-3 text-base font-semibold text-neutral-800 dark:text-white/90">
          Details
        </h2>
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-xs text-neutral-500 dark:text-neutral-400">Student</dt>
            <dd className="text-neutral-800 dark:text-white/90">
              {a.student.email}
              {a.student.phone ? ` · ${a.student.phone}` : ""}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-neutral-500 dark:text-neutral-400">Starts on</dt>
            <dd className="text-neutral-800 dark:text-white/90">{shortDate(a.startDate)}</dd>
          </div>
          <div>
            <dt className="text-xs text-neutral-500 dark:text-neutral-400">Fee heads</dt>
            <dd className="text-neutral-800 dark:text-white/90">
              {a.items.map((i) => `${i.label} ${money(i.amount)}`).join(" · ")}
            </dd>
          </div>
          {shownFields.map((f) => {
            const v = a.customFields[f.key];
            return (
              <div key={f.key}>
                <dt className="text-xs text-neutral-500 dark:text-neutral-400">{f.label}</dt>
                <dd className="text-neutral-800 dark:text-white/90">
                  {typeof v === "boolean"
                    ? v
                      ? "Yes"
                      : "No"
                    : f.type === "DATE"
                      ? shortDate(String(v))
                      : String(v)}
                </dd>
              </div>
            );
          })}
          {a.notes ? (
            <div className="sm:col-span-2 lg:col-span-3">
              <dt className="text-xs text-neutral-500 dark:text-neutral-400">Notes for staff</dt>
              <dd className="text-neutral-800 dark:text-white/90">{a.notes}</dd>
            </div>
          ) : null}
        </dl>
        <div className="mt-5 flex items-center justify-between border-t border-neutral-100 pt-4 dark:border-neutral-800">
          {a.status === "CANCELLED" ? (
            <>
              <Chip tone="neutral">This fee is cancelled; nothing more is owed on it.</Chip>
              <Button size="xs" variant="normal" onClick={() => void setStatus("ACTIVE")}>
                Reopen
              </Button>
            </>
          ) : (
            <>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Student left or fee entered by mistake? Cancelling keeps its receipts.
              </p>
              <Button size="xs" variant="dangernormal" onClick={() => setConfirmCancel(true)}>
                Cancel this fee
              </Button>
            </>
          )}
        </div>
      </Card>
      <ConfirmDialog
        open={confirmCancel}
        title="Cancel this fee?"
        message={`${a.student.name} will owe nothing more on ${a.title}. Receipts already issued stay as they are. You can reopen it later.`}
        confirmLabel="Cancel the fee"
        tone="danger"
        submitting={cancelling}
        onCancel={() => setConfirmCancel(false)}
        onConfirm={async () => {
          setCancelling(true);
          await setStatus("CANCELLED");
          setCancelling(false);
          setConfirmCancel(false);
        }}
      />
    </main>
  );
}

export default function FeeAccountPage() {
  return (
    <RequirePermission permission="fees:collect">
      <AccountContent />
    </RequirePermission>
  );
}
