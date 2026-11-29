/**
 * Licensing (phase 2, ADR-0025): plans, what a client may use, and how much.
 *
 * Core features (courses, batches, quizzes, mentoring, notifications) come with
 * every plan. The modules below are switched on per plan, or per client as an
 * add-on. `available: false` modules are planned: they can already be put in a
 * plan so pricing is settled, but there is nothing to use yet.
 */
export const LICENCE_MODULES = [
  {
    key: "practice",
    name: "Practice library",
    description: "Past papers, timed practice and the sketch workspace",
    available: true,
  },
  {
    key: "assignments",
    name: "Assignments",
    description: "Assignments, templates, submissions and reviewer queue",
    available: true,
  },
  {
    key: "community",
    name: "Community",
    description: "Discussion forums, reactions and moderation",
    available: true,
  },
  {
    key: "colleges",
    name: "Colleges & webinars",
    description: "College directory, webinars and admission enquiries",
    available: true,
  },
  {
    key: "commerce",
    name: "Online store",
    description: "Paid courses, orders, coupons, refunds and invoices",
    available: true,
  },
  {
    key: "reports",
    name: "Report builder",
    description: "Custom and scheduled reports",
    available: true,
  },
  {
    key: "fees",
    name: "Fees & payments",
    description: "Fee plans, instalments and receipts with custom fields",
    available: false,
  },
  {
    key: "ptm",
    name: "Parent–teacher meetings",
    description: "Meeting slots, booking and notes",
    available: false,
  },
  {
    key: "parents",
    name: "Parent access",
    description: "Parent logins with progress, attendance and fees",
    available: false,
  },
] as const;

export type LicenceModuleKey = (typeof LICENCE_MODULES)[number]["key"];

export const LICENCE_MODULE_KEYS: LicenceModuleKey[] = LICENCE_MODULES.map((m) => m.key);

export type ClientStatus = "ACTIVE" | "SUSPENDED";

/** Limits; `null` means no limit. */
export interface LicenceLimits {
  institutes: number | null;
  staffPerInstitute: number | null;
  studentsPerInstitute: number | null;
}

export interface PlanView {
  id: string;
  code: string;
  name: string;
  description: string | null;
  /** Indicative price per month in rupees, for the owner's reference. */
  priceMonthly: number | null;
  limits: LicenceLimits;
  modules: LicenceModuleKey[];
  isActive: boolean;
  /** Clients on this plan. */
  clientCount: number;
}

export interface PlanInput {
  code: string;
  name: string;
  description?: string | null;
  priceMonthly?: number | null;
  maxInstitutes?: number | null;
  maxStaffPerInstitute?: number | null;
  maxStudentsPerInstitute?: number | null;
  modules: LicenceModuleKey[];
  isActive?: boolean;
}

/** Why a client can't be used right now; null when it can. */
export type LicenceBlock = "SUSPENDED" | "EXPIRED" | "NOT_STARTED" | null;

/** A client's licence as it applies today: plan plus overrides plus add-ons. */
export interface EffectiveLicence {
  status: ClientStatus;
  block: LicenceBlock;
  planId: string | null;
  planName: string | null;
  startsAt: string | null;
  endsAt: string | null;
  limits: LicenceLimits;
  modules: LicenceModuleKey[];
}

export interface InstituteUsage {
  id: string;
  name: string;
  code: string;
  city: string | null;
  isMain: boolean;
  isActive: boolean;
  staff: number;
  students: number;
}

export interface ClientSummaryView {
  id: string;
  name: string;
  slug: string;
  status: ClientStatus;
  licence: EffectiveLicence;
  institutes: number;
  staff: number;
  students: number;
  contactName: string | null;
  contactEmail: string | null;
  createdAt: string;
}

export interface ClientAdminView {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  status: string;
  instituteId: string | null;
}

export interface ClientDetailView extends ClientSummaryView {
  contactPhone: string | null;
  notes: string | null;
  statusReason: string | null;
  /** The client's own overrides (null = take the plan's). */
  overrides: LicenceLimits;
  extraModules: LicenceModuleKey[];
  instituteUsage: InstituteUsage[];
  admins: ClientAdminView[];
}

export interface LicenceUpdateInput {
  planId?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  maxInstitutes?: number | null;
  maxStaffPerInstitute?: number | null;
  maxStudentsPerInstitute?: number | null;
  extraModules?: LicenceModuleKey[];
}

export interface ClientCreateInput {
  name: string;
  slug: string;
  planId: string;
  startsAt?: string | null;
  endsAt?: string | null;
  contactName?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  notes?: string | null;
  headOffice: { name: string; code: string; city?: string | null };
  admin: { email: string; firstName: string; lastName?: string | null; password: string };
}

export interface InstituteInput {
  name: string;
  code: string;
  city?: string | null;
  isActive?: boolean;
}
