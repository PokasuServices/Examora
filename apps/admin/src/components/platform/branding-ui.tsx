"use client";

import * as React from "react";
import { AlertTriangle, Check, CheckCircle2, ImagePlus, Pipette, Trash2 } from "lucide-react";
import { brandInitials } from "@examora/auth-client";
import {
  BRAND_COLORS,
  BRAND_SHADES,
  brandScale,
  customBrandScale,
  normaliseHex,
  type BrandColor,
} from "@examora/types";
import { Button, FieldError, cn } from "@examora/ui";

/** A white ring and a check on the chosen swatch. */
function Swatch({
  on,
  label,
  color,
  children,
}: {
  on: boolean;
  label: string;
  color: string;
  children: React.ReactNode;
}) {
  return (
    <label
      title={label}
      className={cn(
        "relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-full ring-offset-2 ring-offset-white focus-within:ring-2 focus-within:ring-neutral-400 dark:ring-offset-neutral-900",
        on && "ring-2 ring-neutral-800 dark:ring-white",
      )}
      style={{ backgroundColor: color }}
    >
      {children}
      <span className="sr-only">{label}</span>
      {on ? <Check size={18} className="text-white" aria-hidden="true" /> : null}
    </label>
  );
}

/**
 * Brand colour: ten presets, or the institute's own colour (1.1, ADR-0037).
 * `value` null = Examora's default (indigo). For an own colour it shows the
 * shades worked out from it and whether white button text stays readable.
 */
export function BrandColorPicker({
  value,
  onChange,
}: {
  value: BrandColor | null;
  onChange: (value: BrandColor) => void;
}) {
  const current = value ?? "indigo";
  const custom = current.startsWith("#") ? current : null;
  const [draft, setDraft] = React.useState(custom ?? "");
  React.useEffect(() => {
    if (custom) setDraft(custom);
  }, [custom]);
  const info = custom ? customBrandScale(custom) : null;

  function typed(text: string) {
    setDraft(text);
    const hex = normaliseHex(text);
    if (hex && text.replace("#", "").length === 6) onChange(hex);
  }

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-2 text-sm font-medium text-neutral-700 dark:text-neutral-300">
        Brand colour
      </legend>
      <div className="flex flex-wrap gap-2">
        {BRAND_COLORS.map((c) => (
          <Swatch key={c.key} on={c.key === current} label={c.label} color={c.swatch}>
            <input
              type="radio"
              name="brand-color"
              value={c.key}
              checked={c.key === current}
              onChange={() => onChange(c.key)}
              className="sr-only"
            />
          </Swatch>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-neutral-300 p-3 dark:border-neutral-700">
        <Swatch on={!!custom} label="Your own colour" color={custom ?? "transparent"}>
          <input
            type="color"
            value={custom ?? "#1f6feb"}
            onChange={(e) => onChange(e.target.value as BrandColor)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            aria-label="Pick your own colour"
          />
          {custom ? null : (
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-full"
              style={{
                background:
                  "conic-gradient(#ef4444, #f59e0b, #22c55e, #06b6d4, #3b82f6, #a855f7, #ef4444)",
              }}
            />
          )}
        </Swatch>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label
            htmlFor="brand-hex"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-neutral-700 dark:text-neutral-300"
          >
            <Pipette size={14} aria-hidden="true" /> Your own colour
          </label>
          <input
            id="brand-hex"
            value={draft}
            onChange={(e) => typed(e.target.value)}
            placeholder="#1f6feb"
            maxLength={7}
            spellCheck={false}
            className="w-32 rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 font-mono text-sm text-neutral-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
          />
          <span className="text-xs text-neutral-500 dark:text-neutral-400">
            Use the colour from your logo or signboard, e.g. #1f6feb.
          </span>
        </div>
      </div>

      {info ? (
        <div className="flex flex-col gap-2">
          <div className="flex overflow-hidden rounded-lg" aria-hidden="true">
            {BRAND_SHADES.map((s) => (
              <span
                key={s}
                className="h-7 flex-1"
                style={{ backgroundColor: `rgb(${info.scale[s]})` }}
              />
            ))}
          </div>
          {info.adjusted ? (
            <p className="flex items-start gap-1.5 text-xs text-amber-800 dark:text-amber-300">
              <AlertTriangle size={14} className="mt-px shrink-0" aria-hidden="true" />
              <span>
                This colour is light, so white text on it would be hard to read. Buttons and the
                welcome band use a deeper shade,{" "}
                <span className="font-mono font-semibold">{info.button}</span> (
                {info.contrast.toFixed(1)}:1). Tints still come from your colour.
              </span>
            </p>
          ) : (
            <p className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 size={14} className="shrink-0" aria-hidden="true" />
              White text on it is easy to read ({info.contrast.toFixed(1)}:1).
            </p>
          )}
        </div>
      ) : null}
    </fieldset>
  );
}

const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];
const LOGO_MAX = 512 * 1024;

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

/** Upload, replace or remove the logo. Saves straight away (its own request). */
export function LogoField({
  logoUrl,
  onUpload,
  onRemove,
}: {
  logoUrl: string | null;
  onUpload: (data: string) => Promise<void>;
  onRemove: () => Promise<void>;
}) {
  const input = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState<"upload" | "remove" | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function choose(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    if (!LOGO_TYPES.includes(file.type)) return setError("Choose a PNG, JPG or WebP image.");
    if (file.size > LOGO_MAX) return setError("The logo must be 512 KB or smaller.");
    setBusy("upload");
    try {
      await onUpload(await readAsDataUrl(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't upload the logo");
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    setError(null);
    setBusy("remove");
    try {
      await onRemove();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't remove the logo");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Logo</span>
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-700">
          {logoUrl ? (
            <img src={logoUrl} alt="Current logo" className="h-full w-full object-contain" />
          ) : (
            <ImagePlus size={22} className="text-neutral-400" aria-hidden="true" />
          )}
        </span>
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            type="file"
            accept={LOGO_TYPES.join(",")}
            onChange={choose}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
          />
          <Button
            type="button"
            variant="secondary"
            loading={busy === "upload"}
            disabled={busy !== null}
            onClick={() => input.current?.click()}
          >
            <ImagePlus size={16} aria-hidden="true" /> {logoUrl ? "Replace logo" : "Upload logo"}
          </Button>
          {logoUrl ? (
            <Button
              type="button"
              variant="ghost"
              loading={busy === "remove"}
              disabled={busy !== null}
              onClick={remove}
            >
              <Trash2 size={16} aria-hidden="true" /> Remove
            </Button>
          ) : null}
        </div>
      </div>
      <span className="text-xs text-neutral-500 dark:text-neutral-400">
        PNG, JPG or WebP, up to 512 KB. A square logo works best. Saved as soon as you choose it.
      </span>
      <FieldError>{error}</FieldError>
    </div>
  );
}

/**
 * How the menu top, the home band and buttons will look. The colour is set
 * on the preview itself, so it shows even where the page keeps Examora's.
 */
export function BrandPreview({
  name,
  shortName,
  logoUrl,
  brandColor,
}: {
  name: string;
  shortName: string;
  logoUrl: string;
  brandColor?: BrandColor | null;
}) {
  const scale = brandScale(brandColor ?? null);
  const vars = scale
    ? (Object.fromEntries(
        BRAND_SHADES.map((s) => [`--brand-${s}`, scale[s]]),
      ) as React.CSSProperties)
    : undefined;
  const initials = brandInitials({ name: name || "?", shortName: shortName || null });
  return (
    <div
      style={vars}
      className="flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900"
    >
      <p className="text-xs font-medium uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
        Preview
      </p>
      <span className="flex items-center gap-2.5">
        {logoUrl ? (
          <img src={logoUrl} alt="" className="h-9 w-9 rounded-md bg-white object-contain" />
        ) : (
          <span className="flex h-9 min-w-[2.25rem] items-center justify-center rounded-md bg-primary-600 px-1.5 font-heading text-xs font-bold tracking-wide text-white">
            {initials}
          </span>
        )}
        <span className="truncate font-heading text-base font-bold text-neutral-900 dark:text-white">
          {name || "Your institute"}
        </span>
      </span>
      <div className="relative overflow-hidden rounded-xl bg-primary-600 p-3 text-white">
        <span
          aria-hidden="true"
          className="absolute -right-6 -top-8 h-24 w-24 rounded-full bg-white/10"
        />
        <p className="text-[11px] font-medium uppercase tracking-wide text-white/75">
          Good morning
        </p>
        <p className="font-heading text-sm font-bold">Here&rsquo;s what needs you today</p>
        <div className="mt-2 flex gap-1.5">
          <span className="rounded-md bg-white px-2 py-1 text-[11px] font-semibold text-primary-700">
            Collect fees
          </span>
          <span className="rounded-md bg-white/15 px-2 py-1 text-[11px] font-medium">
            Timetable
          </span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-md bg-primary-600 px-3 py-1.5 text-xs font-medium text-white">
          Button
        </span>
        <span className="rounded-full bg-primary-50 px-2.5 py-1 text-xs font-medium text-primary-700 dark:bg-primary-500/15 dark:text-primary-300">
          Tag
        </span>
        <span className="text-xs font-medium text-primary-600 dark:text-primary-400">Link</span>
        <span
          aria-hidden="true"
          className="ml-auto h-6 w-6 rounded-full border-[3px] border-primary-100 border-t-primary-600 dark:border-primary-500/20 dark:border-t-primary-400"
        />
      </div>
    </div>
  );
}
