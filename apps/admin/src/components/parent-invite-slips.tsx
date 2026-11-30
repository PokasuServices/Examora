"use client";

import { ArrowLeft, Printer } from "lucide-react";
import type { ParentInviteCode } from "@examora/types";
import { Button } from "@examora/ui";

/** Only the slips are printed; they flow two to a row on A4. */
export const SLIPS_PRINT_CSS = `
@media print {
  @page { size: A4; margin: 10mm; }
  body * { visibility: hidden !important; }
  #invite-slips, #invite-slips * { visibility: visible !important; }
  #invite-slips { position: absolute; inset: 0; margin: 0; }
  .slip { break-inside: avoid; }
}`;

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

/** Cut-out slips for families: the code and how to use it (phase 12, ADR-0035). */
export function ParentInviteSlips({
  slips,
  organisation,
  joinUrl,
  onClose,
}: {
  slips: ParentInviteCode[];
  organisation: string;
  joinUrl: string;
  onClose: () => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <style>{SLIPS_PRINT_CSS}</style>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button size="sm" variant="ghost" onClick={onClose}>
          <ArrowLeft size={15} aria-hidden="true" /> Back to the list
        </Button>
        <Button size="sm" onClick={() => window.print()}>
          <Printer size={15} aria-hidden="true" /> Print {slips.length} slip
          {slips.length === 1 ? "" : "s"}
        </Button>
      </div>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        These codes are shown only now. Print them, or note them down; you can always make a new one
        (the old one then stops working).
      </p>
      <div id="invite-slips" className="grid gap-3 sm:grid-cols-2">
        {slips.map((s) => (
          <article
            key={s.studentId}
            className="slip rounded-md border border-dashed border-neutral-400 bg-white p-4 text-neutral-900"
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
              {organisation}
            </p>
            <p className="mt-1 text-sm">
              Parent login for <strong>{s.studentName}</strong>
              {s.batches.length ? ` · ${s.batches.join(", ")}` : ""}
            </p>
            <p className="mt-3 text-xs text-neutral-600">
              Go to <span className="font-mono">{joinUrl}</span> and enter:
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tracking-widest">{s.code}</p>
            <p className="mt-2 text-xs text-neutral-600">
              Works until {day(s.expiresAt)} for up to two parents. See attendance, tests, fees and
              meetings, and message the centre.
            </p>
          </article>
        ))}
      </div>
    </div>
  );
}
