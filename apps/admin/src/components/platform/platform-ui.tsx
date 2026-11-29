"use client";

import * as React from "react";
import { LICENCE_MODULES, type LicenceModuleKey } from "@examora/types";
import { Input, Label, cn } from "@examora/ui";

/** "12 / 15" with a thin bar; amber from 90 %, red at the limit. No limit = count only. */
export function UsageMeter({
  used,
  limit,
  label,
}: {
  used: number;
  limit: number | null;
  label: string;
}) {
  const pct = limit === null || limit === 0 ? 0 : Math.min(100, Math.round((used / limit) * 100));
  const full = limit !== null && used >= limit;
  const near = limit !== null && !full && pct >= 90;
  return (
    <div
      className="min-w-[7rem]"
      title={`${label}: ${used}${limit === null ? "" : ` of ${limit}`}`}
    >
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium tabular-nums text-neutral-800 dark:text-white/90">
          {used.toLocaleString("en-IN")}
          {limit !== null ? (
            <span className="font-normal text-neutral-500 dark:text-neutral-400">
              {" "}
              / {limit.toLocaleString("en-IN")}
            </span>
          ) : null}
        </span>
        {full ? (
          <span className="text-xs font-medium text-danger-600 dark:text-danger-400">Full</span>
        ) : null}
      </div>
      {limit !== null ? (
        <div
          className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-neutral-100 dark:bg-white/10"
          role="meter"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={limit}
          aria-valuenow={used}
        >
          <div
            className={cn(
              "h-full rounded-full",
              full ? "bg-danger-500" : near ? "bg-warning-500" : "bg-primary-500",
            )}
            style={{ width: `${Math.max(pct, used > 0 ? 3 : 0)}%` }}
          />
        </div>
      ) : (
        <p className="mt-0.5 text-xs text-neutral-400 dark:text-neutral-500">No limit</p>
      )}
    </div>
  );
}

/**
 * Module checkboxes. `included` are already part of the plan: shown ticked
 * and fixed, so only add-ons can be toggled.
 */
export function ModulePicker({
  value,
  onChange,
  included = [],
  idPrefix,
}: {
  value: LicenceModuleKey[];
  onChange: (next: LicenceModuleKey[]) => void;
  included?: LicenceModuleKey[];
  idPrefix: string;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {LICENCE_MODULES.map((m) => {
        const inPlan = included.includes(m.key);
        const checked = inPlan || value.includes(m.key);
        const id = `${idPrefix}-${m.key}`;
        return (
          <label
            key={m.key}
            htmlFor={id}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-md border p-3 text-sm transition-colors",
              checked
                ? "border-primary-300 bg-primary-50/60 dark:border-primary-500/40 dark:bg-primary-500/10"
                : "border-neutral-200 hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-white/[0.03]",
              inPlan && "cursor-default",
            )}
          >
            <input
              id={id}
              type="checkbox"
              className="mt-0.5 h-4 w-4 accent-primary-600"
              checked={checked}
              disabled={inPlan}
              onChange={(e) =>
                onChange(e.target.checked ? [...value, m.key] : value.filter((k) => k !== m.key))
              }
            />
            <span className="min-w-0 font-medium text-neutral-800 dark:text-white/90">
              {m.name}
              {inPlan ? (
                <span className="ml-2 text-xs font-normal text-primary-700 dark:text-primary-300">
                  in plan
                </span>
              ) : null}
              {!m.available ? (
                <span className="ml-2 rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-normal text-neutral-500 dark:bg-white/5 dark:text-neutral-400">
                  coming soon
                </span>
              ) : null}
              <span className="mt-0.5 block text-xs font-normal text-neutral-500 dark:text-neutral-400">
                {m.description}
              </span>
            </span>
          </label>
        );
      })}
    </div>
  );
}

/** A whole-number field where blank means "no value" (no limit, or the plan's). */
export function NumberField({
  id,
  label,
  value,
  onChange,
  placeholder,
  hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  hint?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={0}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint ? <p className="text-xs text-neutral-500 dark:text-neutral-400">{hint}</p> : null}
    </div>
  );
}

export function TextField({
  id,
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  hint,
  required,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  hint?: React.ReactNode;
  required?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={type}
        value={value}
        required={required}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint ? <p className="text-xs text-neutral-500 dark:text-neutral-400">{hint}</p> : null}
    </div>
  );
}

/** "" → null, otherwise a whole number. */
export const toLimit = (v: string): number | null =>
  v.trim() === "" ? null : Math.max(0, Math.floor(Number(v)));

export const fromLimit = (n: number | null): string => (n === null ? "" : String(n));

/** Lowercase-hyphen code from a name: "Shree Design Academy" → "shree-design-academy". */
export const toCode = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);

/** A 16-character password the owner can hand over (no look-alike characters). */
export function generatePassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  const bytes = new Uint32Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

/** Section card heading with optional description. */
export function SectionTitle({ title, body }: { title: string; body?: React.ReactNode }) {
  return (
    <div className="mb-4">
      <h2 className="text-lg font-medium text-neutral-800 dark:text-white/90">{title}</h2>
      {body ? <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">{body}</p> : null}
    </div>
  );
}
