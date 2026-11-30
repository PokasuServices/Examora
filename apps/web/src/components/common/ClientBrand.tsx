"use client";

import { brandInitials, useBranding } from "@examora/auth-client";
import { cn } from "@examora/ui";
import { EXAMORA_RELEASE, EXAMORA_VERSION } from "@/lib/version";
import { AppLogo } from "./AppLogo";

/**
 * The current client (the licence holder) as the app's brand: its logo, or
 * its initials, and its name. Falls back to the Examora logo when there is no
 * client (the Examora team) or while the brand is loading.
 */
export function ClientBrand({
  variant = "full",
  tone = "dark",
  size = "md",
}: {
  variant?: "full" | "icon";
  /** "light" for dark surfaces (the sign-in panel). */
  tone?: "dark" | "light";
  size?: "md" | "lg";
}) {
  const brand = useBranding();
  if (!brand) return <AppLogo variant={variant} tone={tone} size={size} />;
  const lg = size === "lg";
  return (
    <span className="flex min-w-0 items-center gap-2.5" title={brand.name}>
      {brand.logoUrl ? (
        <img
          src={brand.logoUrl}
          alt=""
          className={cn(
            "shrink-0 rounded-md bg-white object-contain",
            lg ? "h-12 w-12" : "h-9 w-9",
          )}
        />
      ) : (
        <span
          className={cn(
            "flex shrink-0 items-center justify-center rounded-md px-1.5 font-heading font-bold tracking-wide",
            lg ? "h-12 min-w-[3rem] text-base" : "h-9 min-w-[2.25rem] text-xs",
            tone === "light" ? "bg-white text-primary-700" : "bg-primary-600 text-white",
          )}
          aria-hidden="true"
        >
          {brandInitials(brand)}
        </span>
      )}
      {variant === "full" ? (
        <span
          className={cn(
            "min-w-0 truncate font-heading font-bold leading-tight",
            lg ? "text-2xl" : "text-base",
            tone === "light" ? "text-white" : "text-neutral-900 dark:text-white",
          )}
        >
          {brand.name}
        </span>
      ) : null}
    </span>
  );
}

/** Small "Powered by Examora v1.0.0" mark for the foot of the sidebar and sign-in panel. */
export function PoweredByExamora({
  compact = false,
  tone = "dark",
}: {
  compact?: boolean;
  tone?: "dark" | "light";
}) {
  return (
    <span
      title={EXAMORA_RELEASE}
      className={cn(
        "flex items-center justify-center gap-1.5 text-xs",
        tone === "light" ? "text-white/70" : "text-neutral-500 dark:text-neutral-400",
      )}
    >
      {compact ? null : <span>Powered by</span>}
      <span className="flex h-5 w-5 items-center justify-center rounded bg-primary-600 font-heading text-[11px] font-bold text-white">
        E
      </span>
      {compact ? null : (
        <span
          className={cn(
            "font-heading font-bold",
            tone === "light" ? "text-white" : "text-neutral-800 dark:text-white/90",
          )}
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

/** The current client's name as plain text (Examora when there is none). */
export function BrandName() {
  return <>{useBranding()?.name ?? "Examora"}</>;
}
