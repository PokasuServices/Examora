import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Who the current unit of work runs for.
 *
 * - `tenant`: a client's own data. Every query on a tenant table is filtered
 *   to `clientId`, and every row it creates is tagged with it. `instituteId`
 *   (when set) further limits institute-scoped tables such as batches.
 * - `platform`: the Examora platform owner. Tenant tables are off limits;
 *   owner features read across clients explicitly with `runAsSystem`.
 * - `system`: no filtering at all. Only for code that has to look across
 *   clients on purpose (sign-in by email, background jobs before they know
 *   whose record they hold). Rows created here must carry `clientId`
 *   themselves, otherwise the database refuses them.
 */
export type TenantContext =
  | { kind: "tenant"; clientId: string; instituteId: string | null }
  | { kind: "platform" }
  | { kind: "system" };

interface Slot {
  ctx: TenantContext;
}

const storage = new AsyncLocalStorage<Slot>();
let fallback: TenantContext | null = null;

/** Thrown when a tenant table is touched with no context at all (fail closed). */
export class TenantContextMissingError extends Error {
  constructor(what: string) {
    super(`No client context for ${what}. Run it inside runWithTenant() or runAsSystem().`);
    this.name = "TenantContextMissingError";
  }
}

/** Thrown when the platform owner (or another non-tenant actor) touches client data. */
export class TenantAccessError extends Error {
  constructor(what: string) {
    super(`Client data (${what}) is not available to this account.`);
    this.name = "TenantAccessError";
  }
}

/**
 * Runs `fn` in an explicit context. Always async: Prisma queries only run
 * when awaited, so the result is awaited inside the context (a query returned
 * un-awaited would otherwise run outside it).
 */
export function runInContext<T>(ctx: TenantContext, fn: () => T | PromiseLike<T>): Promise<T> {
  return storage.run({ ctx }, async () => await fn());
}

/** Runs `fn` for one client (optionally one institute). */
export function runWithTenant<T>(
  clientId: string,
  instituteId: string | null,
  fn: () => T | PromiseLike<T>,
): Promise<T> {
  return runInContext({ kind: "tenant", clientId, instituteId }, fn);
}

/** Runs `fn` with no client filtering. Keep these blocks small and deliberate. */
export function runAsSystem<T>(fn: () => T | PromiseLike<T>): Promise<T> {
  return runInContext({ kind: "system" }, fn);
}

/**
 * Starts a request: everything later in the same async chain sees this slot,
 * so guards can re-point it (see bindTenant) once they know who is calling.
 */
export function enterRequest<T>(ctx: TenantContext, fn: () => T): T {
  return storage.run({ ctx }, fn);
}

/** Re-points the current request or job at another context. */
export function bindTenant(ctx: TenantContext): void {
  const slot = storage.getStore();
  if (!slot) throw new TenantContextMissingError("bindTenant");
  slot.ctx = ctx;
}

export function currentTenant(): TenantContext | null {
  return storage.getStore()?.ctx ?? fallback;
}

/** The current client's id; throws outside a client context. */
export function currentClientId(): string {
  const ctx = currentTenant();
  if (!ctx) throw new TenantContextMissingError("currentClientId");
  if (ctx.kind !== "tenant") throw new TenantAccessError("currentClientId");
  return ctx.clientId;
}

/** The current institute (franchisee) id, or null when acting for the whole client. */
export function currentInstituteId(): string | null {
  const ctx = currentTenant();
  return ctx?.kind === "tenant" ? ctx.instituteId : null;
}

/**
 * Context used when nothing is bound. Tests and one-off scripts only; the API
 * leaves it unset so anything outside a request or job fails closed.
 */
export function setTenantFallback(ctx: TenantContext | null): void {
  fallback = ctx;
}
