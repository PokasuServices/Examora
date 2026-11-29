"use client";

import { ApiError, useAuth } from "@examora/auth-client";
import type { LicenceModuleKey, PaginatedData } from "@examora/types";

/**
 * True when the signed-in person's client licenses `key` (ADR-0025). Signed
 * out, or the platform owner, counts as licensed: the API is what enforces it.
 */
export function useHasModule(key: LicenceModuleKey): boolean {
  const { user } = useAuth();
  const licensed = user?.client?.modules;
  return !licensed || licensed.includes(key);
}

export const isModuleNotLicensed = (err: unknown): boolean =>
  err instanceof ApiError && err.status === 403 && err.code === "MODULE_NOT_LICENSED";

/** An add-on list that is simply empty when the client's plan doesn't include it. */
export function emptyIfUnlicensed<T>(p: Promise<PaginatedData<T>>): Promise<PaginatedData<T>> {
  return p.catch((err: unknown) => {
    if (isModuleNotLicensed(err)) return { items: [], page: 1, pageSize: 0, total: 0 };
    throw err;
  });
}
