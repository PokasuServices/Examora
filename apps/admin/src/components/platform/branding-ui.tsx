"use client";

import { Check } from "lucide-react";
import { brandInitials } from "@examora/auth-client";
import { BRAND_COLORS, type BrandColorKey } from "@examora/types";
import { cn } from "@examora/ui";

/** Brand colour swatches; `value` null = Examora's default (indigo). */
export function BrandColorPicker({
  value,
  onChange,
}: {
  value: BrandColorKey | null;
  onChange: (key: BrandColorKey) => void;
}) {
  const current = value ?? "indigo";
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium text-neutral-700 dark:text-neutral-300">
        Brand colour
      </legend>
      <div className="flex flex-wrap gap-2">
        {BRAND_COLORS.map((c) => {
          const on = c.key === current;
          return (
            <label
              key={c.key}
              title={c.label}
              className={cn(
                "relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-full ring-offset-2 ring-offset-white focus-within:ring-2 focus-within:ring-neutral-400 dark:ring-offset-neutral-900",
                on && "ring-2 ring-neutral-800 dark:ring-white",
              )}
              style={{ backgroundColor: c.swatch }}
            >
              <input
                type="radio"
                name="brand-color"
                value={c.key}
                checked={on}
                onChange={() => onChange(c.key)}
                className="sr-only"
              />
              <span className="sr-only">{c.label}</span>
              {on ? <Check size={18} className="text-white" aria-hidden="true" /> : null}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** How the sidebar top will look with these settings. */
export function BrandPreview({
  name,
  shortName,
  logoUrl,
}: {
  name: string;
  shortName: string;
  logoUrl: string;
}) {
  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
      <p className="mb-3 text-xs font-medium uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
        Preview
      </p>
      <span className="flex items-center gap-2.5">
        {logoUrl ? (
          <img src={logoUrl} alt="" className="h-9 w-9 rounded-md bg-white object-contain" />
        ) : (
          <span className="flex h-9 min-w-[2.25rem] items-center justify-center rounded-md bg-primary-600 px-1.5 font-heading text-xs font-bold tracking-wide text-white">
            {brandInitials({ name: name || "?", shortName: shortName || null })}
          </span>
        )}
        <span className="truncate font-heading text-base font-bold text-neutral-900 dark:text-white">
          {name || "Your institute"}
        </span>
      </span>
      <div className="mt-4 flex gap-2">
        <span className="rounded-md bg-primary-600 px-3 py-1.5 text-xs font-medium text-white">
          Button
        </span>
        <span className="rounded-full bg-primary-50 px-2.5 py-1 text-xs font-medium text-primary-700 dark:bg-primary-500/15 dark:text-primary-300">
          Tag
        </span>
        <span className="text-xs font-medium text-primary-600 dark:text-primary-400">Link</span>
      </div>
    </div>
  );
}
