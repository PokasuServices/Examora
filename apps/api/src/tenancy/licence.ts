import { ForbiddenException } from "@nestjs/common";
import {
  LICENCE_MODULES,
  LICENCE_MODULE_KEYS,
  type ClientStatus,
  type EffectiveLicence,
  type LicenceModuleKey,
} from "@examora/types";

/** Roles that take a staff seat; STUDENT takes a student seat. Guardians take none. */
export const STAFF_ROLES = ["ADMINISTRATOR", "COORDINATOR", "MENTOR", "REVIEWER"] as const;

export type SeatKind = "staff" | "student";

export interface LicenceSource {
  status: ClientStatus;
  licenceStartsAt: Date | null;
  licenceEndsAt: Date | null;
  maxInstitutes: number | null;
  maxStaffPerInstitute: number | null;
  maxStudentsPerInstitute: number | null;
  maxMessagesPerMonth: number | null;
  extraModules: string[];
  plan: {
    id: string;
    name: string;
    maxInstitutes: number | null;
    maxStaffPerInstitute: number | null;
    maxStudentsPerInstitute: number | null;
    maxMessagesPerMonth: number | null;
    modules: string[];
  } | null;
}

const known = (keys: string[]): LicenceModuleKey[] =>
  LICENCE_MODULE_KEYS.filter((k) => keys.includes(k));

/** Plan + the client's overrides + add-on modules, as it applies at `now`. */
export function effectiveLicence(c: LicenceSource, now = new Date()): EffectiveLicence {
  const block =
    c.status === "SUSPENDED"
      ? "SUSPENDED"
      : c.licenceEndsAt && c.licenceEndsAt.getTime() < now.getTime()
        ? "EXPIRED"
        : c.licenceStartsAt && c.licenceStartsAt.getTime() > now.getTime()
          ? "NOT_STARTED"
          : null;
  return {
    status: c.status,
    block,
    planId: c.plan?.id ?? null,
    planName: c.plan?.name ?? null,
    startsAt: c.licenceStartsAt?.toISOString() ?? null,
    endsAt: c.licenceEndsAt?.toISOString() ?? null,
    limits: {
      institutes: c.maxInstitutes ?? c.plan?.maxInstitutes ?? null,
      staffPerInstitute: c.maxStaffPerInstitute ?? c.plan?.maxStaffPerInstitute ?? null,
      studentsPerInstitute: c.maxStudentsPerInstitute ?? c.plan?.maxStudentsPerInstitute ?? null,
      messagesPerMonth: c.maxMessagesPerMonth ?? c.plan?.maxMessagesPerMonth ?? null,
    },
    modules: known([...(c.plan?.modules ?? []), ...c.extraModules]),
  };
}

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** The refusal for a licence that can't be used today. */
export function licenceBlocked(lic: EffectiveLicence): ForbiddenException {
  switch (lic.block) {
    case "SUSPENDED":
      return new ForbiddenException({
        error: "LICENCE_SUSPENDED",
        message: "This institute's Examora account is on hold. Please contact your administrator.",
      });
    case "EXPIRED":
      return new ForbiddenException({
        error: "LICENCE_EXPIRED",
        message: `This institute's Examora licence ended on ${day(lic.endsAt!)}. Please contact your administrator.`,
      });
    default:
      return new ForbiddenException({
        error: "LICENCE_NOT_STARTED",
        message: `This institute's Examora licence starts on ${day(lic.startsAt!)}.`,
      });
  }
}

export function moduleName(key: LicenceModuleKey): string {
  return LICENCE_MODULES.find((m) => m.key === key)?.name ?? key;
}

export function moduleNotLicensed(key: LicenceModuleKey): ForbiddenException {
  return new ForbiddenException({
    error: "MODULE_NOT_LICENSED",
    message: `${moduleName(key)} isn't part of your Examora plan.`,
  });
}

export function limitReached(what: string): ForbiddenException {
  return new ForbiddenException({
    error: "LICENCE_LIMIT",
    message: `${what} Ask Examora to raise the limit, or free up a place first.`,
  });
}
