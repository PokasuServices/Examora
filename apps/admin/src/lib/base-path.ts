/**
 * Where this app is served (ADR-0038): "/staff" behind the student site's
 * address. next/link and the router add it by themselves; plain <img src>
 * and <a href> to this app's own files need it added.
 */
export const BASE_PATH = process.env.NEXT_PUBLIC_ADMIN_BASE_PATH ?? "/staff";
