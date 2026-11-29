import { runAsSystem, runWithTenant } from "@examora/tenancy";

/**
 * Runs a background job as the client that owns the record it is about.
 * Jobs start with no request (and so no client); `lookup` reads the record's
 * client id across all clients, then the job body runs filtered to that client.
 * When the record is gone the body runs in system mode, finds nothing and stops.
 */
export async function runAsOwnerOf<T>(
  lookup: () => PromiseLike<{ clientId: string | null } | null>,
  body: () => Promise<T>,
): Promise<T> {
  const row = await runAsSystem(lookup);
  if (!row?.clientId) return runAsSystem(body);
  return runWithTenant(row.clientId, null, body);
}
