/** Examora's release version, inlined at build time from package.json (next.config.mjs). */
export const EXAMORA_VERSION = process.env.NEXT_PUBLIC_EXAMORA_VERSION ?? "";

/** "Examora v1.0.0", or just "Examora" if the version is somehow missing. */
export const EXAMORA_RELEASE = EXAMORA_VERSION ? `Examora v${EXAMORA_VERSION}` : "Examora";
