/** Mirrors the `user_status` enum in database/prisma/schema.prisma. */
export const USER_STATUSES = [
  "PENDING_VERIFICATION",
  "ACTIVE",
  "INACTIVE",
  "SUSPENDED",
  "ARCHIVED",
] as const;

export type UserStatus = (typeof USER_STATUSES)[number];

/** Public-safe user shape — never includes passwordHash or internal audit fields. */
export interface AuthenticatedUser {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  status: UserStatus;
  emailVerified: boolean;
  roles: import("./role").RoleName[];
  permissions: import("./permission").PermissionCode[];
  /** The client (licence holder) this person belongs to; null for the platform owner. */
  client?: TenantClientSummary | null;
  /** Their institute (franchisee); null for client-wide staff. */
  institute?: TenantInstituteSummary | null;
}

export interface TenantClientSummary {
  id: string;
  name: string;
  slug: string;
  /** Licensed add-on modules (core features are always on); menus hide the rest. */
  modules: import("./licence").LicenceModuleKey[];
  /** Branding (phase 3): short name, colour (preset or own) and logo. */
  shortName: string | null;
  brandColor: import("./brand-color-scale").BrandColor | null;
  logoUrl: string | null;
  /** When the licence ends (null = no end date), for the "licence ends soon" notice. */
  licenceEndsAt: string | null;
}

export interface TenantInstituteSummary {
  id: string;
  name: string;
  code: string;
  isMain: boolean;
}

/** Fuller profile shape for GET/PUT /users/me (FR-PROFILE-01) — identity fields only. */
export interface UserProfile extends AuthenticatedUser {
  phone: string | null;
  dateOfBirth: string | null;
  guardianName: string | null;
  guardianEmail: string | null;
  guardianPhone: string | null;
  /** Year the student plans to sit their entrance exam. */
  examYear: number | null;
  consentVersion: string | null;
  consentedAt: string | null;
  createdAt: string;
}
