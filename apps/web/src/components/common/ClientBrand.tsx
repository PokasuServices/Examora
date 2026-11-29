"use client";

import { useAuth } from "@examora/auth-client";
import { AppLogo } from "./AppLogo";

/** "Vijay Design Studio" → "VDS". */
export function initialsOf(name: string): string {
  const words = name
    .split(/[\s\-–&]+/)
    .filter((w) => /^[A-Za-z]/.test(w) && !["of", "and", "the"].includes(w.toLowerCase()));
  return (words.length > 1 ? words.map((w) => w[0]).join("") : name.slice(0, 2))
    .slice(0, 3)
    .toUpperCase();
}

/**
 * The signed-in person's institute (the licence holder) as the app's brand:
 * its initials and name. Falls back to the Examora logo when there is no
 * client (signed out, or the Examora team).
 */
export function ClientBrand({ variant = "full" }: { variant?: "full" | "icon" }) {
  const { user } = useAuth();
  const client = user?.client;
  if (!client) return <AppLogo variant={variant} />;
  return (
    <span className="flex min-w-0 items-center gap-2.5" title={client.name}>
      <span
        className="flex h-9 min-w-[2.25rem] shrink-0 items-center justify-center rounded-md bg-primary-600 px-1.5 font-heading text-xs font-bold tracking-wide text-white"
        aria-hidden="true"
      >
        {initialsOf(client.name)}
      </span>
      {variant === "full" ? (
        <span className="min-w-0 truncate font-heading text-base font-bold leading-tight text-neutral-900 dark:text-white">
          {client.name}
        </span>
      ) : null}
    </span>
  );
}

/** Small "Powered by Examora" mark for the foot of the sidebar. */
export function PoweredByExamora({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center justify-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400">
      {compact ? null : <span>Powered by</span>}
      <span className="flex h-5 w-5 items-center justify-center rounded bg-primary-600 font-heading text-[11px] font-bold text-white">
        E
      </span>
      {compact ? null : (
        <span className="font-heading font-bold text-neutral-800 dark:text-white/90">Examora</span>
      )}
    </span>
  );
}
