export * from "./context";
export * from "./extension";

/** The client every existing record was moved into, and the default for public pages. */
export const DEMO_CLIENT_ID = "e0a00000-0000-4000-8000-000000000001";
/** The demo client's main institute (head office). */
export const DEMO_INSTITUTE_ID = "e0a00000-0000-4000-8000-000000000101";

/** Tables shared by every client (roles, sign-in tokens, the client list itself). */
export const GLOBAL_MODELS = [
  "Client",
  "Plan",
  "Institute",
  "Role",
  "Permission",
  "RolePermission",
  "OAuthAccount",
  "RefreshToken",
  "VerificationToken",
] as const;

/** Tables also limited to the caller's institute when one is bound. */
export const INSTITUTE_SCOPED_MODELS = ["Cohort"] as const;

/**
 * People are limited to the caller's institute too, except client-wide staff
 * (no institute), whom every institute sees (phase 3, ADR-0026).
 */
export const INSTITUTE_SHARED_MODELS = ["User"] as const;
