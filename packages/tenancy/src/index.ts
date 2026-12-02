export * from "./context";
export * from "./extension";

/** The client every existing record was moved into, and the default for public pages. */
export const DEMO_CLIENT_ID = "e0a00000-0000-4000-8000-000000000001";
/** The demo client's main institute (head office). */
export const DEMO_INSTITUTE_ID = "e0a00000-0000-4000-8000-000000000101";

/** Tables shared by every client (roles, sign-in tokens, the client list itself). */
export const GLOBAL_MODELS = [
  "Client",
  "ClientLogo",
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
export const INSTITUTE_SCOPED_MODELS = [
  "Cohort",
  "AdmissionEnquiry",
  "LeaveRequest",
  // Fees (phase 5, ADR-0028)
  "StudentFee",
  "FeePayment",
  "FeeReceiptCounter",
  // Online fee payment (phase 8, ADR-0031)
  "FeeOnlinePayment",
  // Family messages (phase 11, ADR-0034)
  "FamilyThread",
  // Parent invites (phase 12, ADR-0035)
  "ParentInvite",
  // Parent–teacher meetings (phase 6, ADR-0029)
  "PtmEvent",
] as const;

/**
 * People are limited to the caller's institute too, except client-wide staff
 * (no institute), whom every institute sees (phase 3, ADR-0026).
 */
export const INSTITUTE_SHARED_MODELS = ["User", "CentreNotice", "FeePlan"] as const;

/**
 * Tables that belong to a batch (and so to its institute) without a column
 * of their own: limited through the batch (phase 4, ADR-0027).
 */
export const INSTITUTE_VIA_MODELS = {
  ClassSession: ["cohort"],
  CohortMember: ["cohort"],
  CohortMentor: ["cohort"],
  QuizCohort: ["cohort"],
  BatchAnnouncement: ["cohort"],
  AttendanceRecord: ["session", "cohort"],
  FeeInstalment: ["studentFee"],
  PtmEventCohort: ["event"],
  PtmEventHost: ["event"],
  PtmSlot: ["event"],
  FamilyMessage: ["thread"],
  FamilyThreadRead: ["thread"],
} as const;
