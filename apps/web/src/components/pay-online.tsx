"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, CreditCard, FlaskConical, XCircle } from "lucide-react";
import { ApiError, useAuth } from "@examora/auth-client";
import {
  formatRupees,
  type FeeAccountView,
  type FeeCheckoutView,
  type FeeOnlineAvailability,
  type FeeOnlineResult,
} from "@examora/types";
import { Button, FieldError, Input, Label, ModalDefault } from "@examora/ui";
import { openFeeCheckout } from "@/lib/razorpay";

type Step = "choose" | "practice" | "gateway" | "waiting" | "done" | "failed";

/** What's due now: the overdue part, or else the next instalment (matches the API). */
function dueNow(a: FeeAccountView) {
  if (a.overdue > 0) return Math.min(a.overdue, a.balance);
  if (a.nextDue) return Math.min(a.nextDue.amount, a.balance);
  return a.balance;
}

/**
 * Paying a fee online (phase 8, ADR-0031), for a student (`apiBase` =
 * "/me/fees") or a parent ("/parent/children/<id>/fees"). Opens Razorpay on
 * the centre's own account, or a practice payment where that's switched on.
 */
export function PayOnlineButton({
  a,
  online,
  apiBase,
  receiptHref,
  onPaid,
}: {
  a: FeeAccountView;
  online: FeeOnlineAvailability;
  apiBase: string;
  receiptHref: (paymentId: string) => string;
  onPaid: () => void;
}) {
  const { request } = useAuth();
  const now = dueNow(a);
  const [open, setOpen] = React.useState(false);
  const [choice, setChoice] = React.useState<"now" | "all" | "other">(
    now < a.balance ? "now" : "all",
  );
  const [other, setOther] = React.useState("");
  const [step, setStep] = React.useState<Step>("choose");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [checkout, setCheckout] = React.useState<FeeCheckoutView | null>(null);
  const [result, setResult] = React.useState<FeeOnlineResult | null>(null);
  const paidRef = React.useRef(false);

  const amount = choice === "now" ? now : choice === "all" ? a.balance : Number(other);
  const amountOk = Number.isInteger(amount) && amount >= 1 && amount <= a.balance;

  function reset() {
    setStep("choose");
    setError(null);
    setCheckout(null);
    setResult(null);
    setBusy(false);
  }

  function close() {
    if (busy && step !== "choose") return;
    setOpen(false);
    if (paidRef.current) {
      paidRef.current = false;
      onPaid();
    }
    reset();
  }

  function finished(r: FeeOnlineResult) {
    setResult(r);
    if (r.status === "PAID") {
      paidRef.current = true;
      setStep("done");
    } else if (r.status === "FAILED") setStep("failed");
  }

  /** The webhook may get there first, or later: ask for a minute. */
  async function waitForIt(id: string) {
    setStep("waiting");
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      try {
        const r = await request<FeeOnlineResult>(`${apiBase}/online/${id}`, { method: "GET" });
        if (r.status !== "CREATED") return finished(r);
      } catch {
        // keep waiting
      }
    }
    setBusy(false);
  }

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const c = await request<FeeCheckoutView>(`${apiBase}/accounts/${a.id}/pay-online`, {
        method: "POST",
        body: { amount },
      });
      setCheckout(c);
      if (c.provider === "TEST") {
        setStep("practice");
        setBusy(false);
        return;
      }
      setStep("gateway");
      await openFeeCheckout(c, {
        onPaid: async ({ paymentId, signature }) => {
          try {
            finished(
              await request<FeeOnlineResult>(`${apiBase}/online/${c.id}/confirm`, {
                method: "POST",
                body: { gatewayPaymentId: paymentId, signature },
              }),
            );
          } catch {
            await waitForIt(c.id);
          }
          setBusy(false);
        },
        onDismiss: () => {
          setBusy(false);
          setStep("choose");
          setError("The payment wasn't completed. Nothing was charged.");
        },
        onFailed: (reason) => setError(reason),
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't start the payment");
      setStep("choose");
      setBusy(false);
    }
  }

  async function practice(pay: boolean) {
    if (!checkout) return;
    setBusy(true);
    setError(null);
    try {
      finished(
        await request<FeeOnlineResult>(
          `${apiBase}/online/${checkout.id}/${pay ? "confirm" : "decline"}`,
          { method: "POST", body: {} },
        ),
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't finish the payment");
    }
    setBusy(false);
  }

  const options: { key: "now" | "all" | "other"; label: string; hint: string }[] = [
    ...(now < a.balance
      ? [
          {
            key: "now" as const,
            label: formatRupees(now),
            hint: a.overdue > 0 ? "What's overdue" : "The next instalment",
          },
        ]
      : []),
    { key: "all", label: formatRupees(a.balance), hint: "Everything still owed" },
    ...(online.anyAmount ? [{ key: "other" as const, label: "Another amount", hint: "" }] : []),
  ];

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <CreditCard size={15} aria-hidden="true" /> Pay online
      </Button>
      <ModalDefault
        open={open}
        onClose={close}
        dismissible={!busy}
        title={step === "done" ? "Payment received" : `Pay ${a.title}`}
      >
        {step === "choose" ? (
          <div className="flex flex-col gap-4">
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium text-neutral-700 dark:text-neutral-300">
                How much?
              </legend>
              {options.map((o) => (
                <label
                  key={o.key}
                  className={`flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2.5 text-sm ${
                    choice === o.key
                      ? "border-primary-500 bg-primary-50 dark:bg-primary-500/10"
                      : "border-neutral-200 dark:border-neutral-700"
                  }`}
                >
                  <input
                    type="radio"
                    name={`amount-${a.id}`}
                    checked={choice === o.key}
                    onChange={() => setChoice(o.key)}
                    className="accent-primary-600"
                  />
                  <span className="font-medium tabular-nums text-neutral-800 dark:text-white/90">
                    {o.label}
                  </span>
                  {o.hint ? <span className="text-xs text-neutral-500">{o.hint}</span> : null}
                </label>
              ))}
            </fieldset>
            {choice === "other" ? (
              <div>
                <Label htmlFor={`other-${a.id}`}>Amount in rupees</Label>
                <Input
                  id={`other-${a.id}`}
                  inputMode="numeric"
                  value={other}
                  onChange={(e) => setOther(e.target.value.replace(/[^0-9]/g, ""))}
                  placeholder={`Up to ${a.balance}`}
                />
              </div>
            ) : null}
            {online.provider === "TEST" ? (
              <p className="flex items-start gap-2 rounded-md bg-warning-50 px-3 py-2 text-xs text-warning-800 dark:bg-warning-500/10 dark:text-warning-300">
                <FlaskConical size={14} aria-hidden="true" className="mt-0.5 shrink-0" />
                Practice mode: no money moves. The centre is trying online payment out.
              </p>
            ) : (
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                You&rsquo;ll pay by UPI, card or net banking in a secure Razorpay window. The money
                goes straight to the centre, and your receipt appears here.
              </p>
            )}
            {error ? <FieldError>{error}</FieldError> : null}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={close}>
                Cancel
              </Button>
              <Button size="sm" loading={busy} disabled={!amountOk} onClick={() => void start()}>
                Pay {amountOk ? formatRupees(amount) : ""}
              </Button>
            </div>
          </div>
        ) : step === "practice" && checkout ? (
          <div className="flex flex-col gap-4">
            <div className="rounded-md border border-dashed border-warning-400 p-4 text-center">
              <FlaskConical size={22} aria-hidden="true" className="mx-auto text-warning-600" />
              <p className="mt-2 text-sm font-medium text-neutral-800 dark:text-white/90">
                Practice payment of {formatRupees(checkout.amount)}
              </p>
              <p className="mt-1 text-xs text-neutral-500">
                Stands in for the bank. Choose what happens.
              </p>
            </div>
            {error ? <FieldError>{error}</FieldError> : null}
            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => void practice(false)}
              >
                Make it fail
              </Button>
              <Button size="sm" loading={busy} onClick={() => void practice(true)}>
                Pay {formatRupees(checkout.amount)}
              </Button>
            </div>
          </div>
        ) : step === "gateway" ? (
          <div className="flex flex-col gap-3 text-sm text-neutral-600 dark:text-neutral-300">
            <p>Finish the payment in the Razorpay window.</p>
            {error ? <FieldError>{error}</FieldError> : null}
          </div>
        ) : step === "waiting" ? (
          <div className="flex flex-col gap-3 text-sm text-neutral-600 dark:text-neutral-300">
            <p role="status">
              {busy
                ? "Confirming your payment with the bank…"
                : "We haven't heard back from the bank yet. If money left your account, your receipt will appear here shortly; you don't need to pay again."}
            </p>
            {!busy ? (
              <div className="flex justify-end">
                <Button size="sm" variant="ghost" onClick={close}>
                  Close
                </Button>
              </div>
            ) : null}
          </div>
        ) : step === "done" && result ? (
          <div className="flex flex-col items-center gap-3 text-center">
            <CheckCircle2 size={36} aria-hidden="true" className="text-success-600" />
            <p className="text-sm text-neutral-700 dark:text-neutral-300" role="status">
              {formatRupees(result.amount)} paid towards {a.title}. Receipt{" "}
              <strong className="font-mono">{result.receiptNo}</strong>.
            </p>
            {result.excess > 0 ? (
              <p className="rounded-md bg-warning-50 px-3 py-2 text-xs text-warning-800 dark:bg-warning-500/10 dark:text-warning-300">
                That&rsquo;s {formatRupees(result.excess)} more than was still owed (a payment came
                in at the office meanwhile). The centre will refund the difference.
              </p>
            ) : null}
            <div className="flex gap-2">
              {result.paymentId ? (
                <Link
                  href={receiptHref(result.paymentId)}
                  className="inline-flex h-9 items-center rounded-md px-3 text-sm font-medium text-primary-700 hover:bg-primary-50 dark:text-primary-300 dark:hover:bg-white/5"
                >
                  View receipt
                </Link>
              ) : null}
              <Button size="sm" onClick={close}>
                Done
              </Button>
            </div>
          </div>
        ) : step === "failed" ? (
          <div className="flex flex-col items-center gap-3 text-center">
            <XCircle size={36} aria-hidden="true" className="text-danger-600" />
            <p className="text-sm text-neutral-700 dark:text-neutral-300" role="status">
              The payment didn&rsquo;t go through
              {result?.failureReason ? `: ${result.failureReason}` : ""}. Nothing was charged.
            </p>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={close}>
                Close
              </Button>
              <Button size="sm" onClick={reset}>
                Try again
              </Button>
            </div>
          </div>
        ) : null}
      </ModalDefault>
    </>
  );
}
