import { formatRupees, PAYMENT_MODES, type FeeReceiptView } from "@examora/types";

const date = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

/**
 * Only the receipt is printed: everything else on the page is hidden for
 * print, and the receipt fills the sheet.
 */
export const RECEIPT_PRINT_CSS = `
@media print {
  @page { size: A5 landscape; margin: 10mm; }
  body * { visibility: hidden !important; }
  #fee-receipt, #fee-receipt * { visibility: visible !important; }
  #fee-receipt { position: absolute; inset: 0; margin: 0; border: none !important; box-shadow: none !important; }
}`;

/** A fee receipt (ADR-0028); the same layout on the student site. */
export function FeeReceipt({ r }: { r: FeeReceiptView }) {
  const p = r.payment;
  const mode = PAYMENT_MODES.find((m) => m.key === p.mode)?.label ?? p.mode;
  const voided = p.status === "VOID";
  return (
    <article
      id="fee-receipt"
      className="relative mx-auto w-full max-w-3xl overflow-hidden rounded-card border border-neutral-200 bg-white p-6 text-neutral-900 shadow-soft sm:p-8 print:text-black"
      aria-label={`Fee receipt ${p.receiptNo}`}
    >
      {voided ? (
        <p
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center text-7xl font-black uppercase tracking-widest text-danger-500/15 [transform:rotate(-18deg)]"
        >
          Void
        </p>
      ) : null}
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-200 pb-4">
        <div className="flex items-center gap-3">
          {r.organisation.logoUrl ? (
            <img src={r.organisation.logoUrl} alt="" className="size-12 rounded object-contain" />
          ) : null}
          <div>
            <p className="text-lg font-semibold">{r.organisation.name}</p>
            <p className="text-sm text-neutral-600">
              {r.centre.name}
              {r.centre.city && !r.centre.name.includes(r.centre.city) ? `, ${r.centre.city}` : ""}
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-xs font-semibold uppercase tracking-widest text-neutral-500">
            Fee receipt
          </p>
          <p className="font-mono text-base font-semibold">{p.receiptNo}</p>
          <p className="text-sm text-neutral-600">{date(p.paidOn)}</p>
        </div>
      </header>

      <section className="grid gap-4 py-4 sm:grid-cols-2">
        <div>
          <p className="text-xs uppercase tracking-wide text-neutral-500">Received from</p>
          <p className="font-medium">{r.student.name}</p>
          <p className="text-sm text-neutral-600">
            {r.student.email}
            {r.student.phone ? ` · ${r.student.phone}` : ""}
          </p>
        </div>
        <div className="sm:text-right">
          <p className="text-xs uppercase tracking-wide text-neutral-500">Towards</p>
          <p className="font-medium">{r.account.title}</p>
          <p className="text-sm text-neutral-600">
            {mode}
            {p.reference ? ` · ${p.reference}` : ""}
          </p>
        </div>
      </section>

      <section className="rounded-md bg-neutral-50 px-4 py-3 print:bg-transparent print:px-0">
        <div className="flex items-baseline justify-between gap-4">
          <p className="text-sm text-neutral-600">Amount received</p>
          <p className="text-2xl font-semibold tabular-nums">{formatRupees(p.amount)}</p>
        </div>
        <p className="mt-1 text-sm italic text-neutral-700">{r.amountInWords}</p>
      </section>

      <section className="grid gap-x-6 gap-y-2 py-4 text-sm sm:grid-cols-3">
        <div>
          <p className="text-xs text-neutral-500">Total fee</p>
          <p className="tabular-nums">{formatRupees(r.account.net)}</p>
        </div>
        <div>
          <p className="text-xs text-neutral-500">Paid so far</p>
          <p className="tabular-nums">{formatRupees(r.account.paidAfter)}</p>
        </div>
        <div>
          <p className="text-xs text-neutral-500">Balance</p>
          <p className="tabular-nums">{formatRupees(r.account.balanceAfter)}</p>
        </div>
        {r.fields.map((f) => (
          <div key={f.label}>
            <p className="text-xs text-neutral-500">{f.label}</p>
            <p>{f.value}</p>
          </div>
        ))}
      </section>

      {voided ? (
        <p className="border-t border-neutral-200 pt-3 text-sm font-medium text-danger-700">
          This receipt is void{p.voidReason ? `: ${p.voidReason}` : ""}. The amount is not counted
          as paid.
        </p>
      ) : null}

      <footer className="flex flex-wrap items-end justify-between gap-4 border-t border-neutral-200 pt-4 text-xs text-neutral-500">
        <p className="max-w-md">
          {r.note ? <span className="block text-neutral-700">{r.note}</span> : null}
          This is a computer-generated receipt and needs no signature.
        </p>
        {p.recordedBy ? <p>Received by {p.recordedBy.name}</p> : null}
      </footer>
    </article>
  );
}
