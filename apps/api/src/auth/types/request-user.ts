import type { RoleName } from "@examora/types";

/** Shape attached to `request.user` by JwtStrategy after access-token validation. */
export interface RequestUser {
  id: string;
  email: string;
  roles: RoleName[];
  /** The client (licence holder) this person belongs to; null for the platform owner. */
  clientId: string | null;
  /** Their institute (franchisee); null for client-wide staff. */
  instituteId: string | null;
}
