"use client";

import { Building2 } from "lucide-react";
import { useAuth } from "@examora/auth-client";

/**
 * Which client (licence holder) and institute (franchisee) the signed-in
 * person works in. Client-wide staff see "All franchisees"; the Examora
 * platform owner belongs to no client.
 */
export function TenantBadge() {
  const { user } = useAuth();
  if (!user) return null;
  const isOwner = user.roles.includes("PLATFORM_OWNER");
  const client = isOwner ? "Examora platform" : user.client?.name;
  if (!client) return null;
  const institute = isOwner ? null : (user.institute?.name ?? "All franchisees");

  return (
    <div
      className="flex min-w-0 items-center gap-2 rounded-lg border border-neutral-200 px-3 py-1.5 dark:border-neutral-800"
      title={institute ? `${client} · ${institute}` : client}
    >
      <Building2
        size={16}
        aria-hidden="true"
        className="shrink-0 text-neutral-500 dark:text-neutral-400"
      />
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate text-xs font-medium text-neutral-800 dark:text-neutral-200">
          {client}
        </span>
        {institute ? (
          <span className="truncate text-[11px] text-neutral-500 dark:text-neutral-400">
            {institute}
          </span>
        ) : null}
      </span>
    </div>
  );
}
