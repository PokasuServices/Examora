import type { AuthenticatedUser } from "@examora/types";

/**
 * Where a signed-in staff member lands. Administrators get the platform
 * dashboard (analytics:admin); a mentor has no platform-wide view, so they
 * land on their Today page instead of an "Access denied" page.
 */
export function staffHome(user: AuthenticatedUser | null | undefined): string {
  // The Examora owner has no client content, only the owner console.
  if (user?.permissions.includes("platform:manage")) return "/platform/clients";
  if (!user || user.permissions.includes("analytics:admin")) return "/dashboard";
  if (user.permissions.includes("mentor:workflow")) return "/today";
  // A coordinator runs the institute's batches day to day.
  if (user.permissions.includes("batches:manage")) return "/cohorts";
  return "/dashboard";
}

/**
 * True for a mentor working in their own workspace (short mentor menu,
 * Create hub, My content). Administrators hold every permission code, so
 * `deletion:review` tells the two apart.
 */
export function usesMentorDesk(permissions: readonly string[] | null | undefined): boolean {
  return (
    !!permissions &&
    permissions.includes("mentor:workflow") &&
    !permissions.includes("deletion:review")
  );
}
