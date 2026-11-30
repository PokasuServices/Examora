"use client";

import { brandInitials, useBranding } from "@examora/auth-client";
import { EXAMORA_RELEASE, EXAMORA_VERSION } from "@/lib/version";
import { AppLogo } from "./AppLogo";

/**
 * The current client (the licence holder) as the app's brand: its logo, or
 * its initials, and its name. Falls back to the Examora logo when there is no
 * client (the Examora team) or while the brand is loading.
 */
export function ClientBrand({ variant = "full" }: { variant?: "full" | "icon" }) {
  const brand = useBranding();
  if (!brand) return <AppLogo variant={variant} />;
  return (
    <span className="flex min-w-0 items-center gap-2.5" title={brand.name}>
      {brand.logoUrl ? (
        <img
          src={brand.logoUrl}
          alt=""
          className="h-9 w-9 shrink-0 rounded-md bg-white object-contain"
        />
      ) : (
        <span
          className="flex h-9 min-w-[2.25rem] shrink-0 items-center justify-center rounded-md bg-primary-600 px-1.5 font-heading text-xs font-bold tracking-wide text-white"
          aria-hidden="true"
        >
          {brandInitials(brand)}
        </span>
      )}
      {variant === "full" ? (
        <span className="min-w-0 truncate font-heading text-base font-bold leading-tight text-neutral-900 dark:text-white">
          {brand.name}
        </span>
      ) : null}
    </span>
  );
}

/** Small "Powered by Examora v1.0.0" mark for the foot of the sidebar and sign-in page. */
export function PoweredByExamora({
  compact = false,
  tone = "dark",
}: {
  compact?: boolean;
  /** "light" for the dark sign-in panel. */
  tone?: "dark" | "light";
}) {
  const light = tone === "light";
  return (
    <span
      title={EXAMORA_RELEASE}
      className={`flex items-center justify-center gap-1.5 text-xs ${light ? "text-white/70" : "text-neutral-500 dark:text-neutral-400"}`}
    >
      {compact ? null : <span>Powered by</span>}
      <span className="flex h-5 w-5 items-center justify-center rounded bg-primary-600 font-heading text-[11px] font-bold text-white">
        E
      </span>
      {compact ? null : (
        <span
          className={`font-heading font-bold ${light ? "text-white" : "text-neutral-800 dark:text-white/90"}`}
        >
          Examora
        </span>
      )}
      {compact || !EXAMORA_VERSION ? null : (
        <span className="tabular-nums">v{EXAMORA_VERSION}</span>
      )}
    </span>
  );
}
