import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import * as argon2 from "argon2";
import { currentClientId, currentInstituteId, runAsSystem } from "@examora/tenancy";
import {
  isBrandColor,
  normaliseHex,
  type BrandingInput,
  type CentreDetailView,
  type CentreStaffInput,
  type InstituteInput,
  type OrganisationView,
  type RoleName,
} from "@examora/types";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";
import { BrandLogoService, type LogoUpload } from "./brand-logo.service";
import { STAFF_ROLES, type SeatKind } from "./licence";
import { LicenceService } from "./licence.service";
import { TenancyService, toBranding } from "./tenancy.service";

const CODE = /^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$/;
const PEOPLE_LIMIT = 500;

function seatKinds(roles: string[]): SeatKind[] {
  const kinds: SeatKind[] = [];
  if (roles.some((r) => (STAFF_ROLES as readonly string[]).includes(r))) kinds.push("staff");
  if (roles.includes("STUDENT")) kinds.push("student");
  return kinds;
}

/**
 * A client's own organisation (licensing phase 3, ADR-0026), for its
 * head-office administrators: the licence and how much of it is used, the
 * centres (franchisees), who and which batches are in each, moving them
 * between centres, centre staff and the client's branding.
 *
 * Runs in the caller's client context, so every query stays inside it.
 * Institutes are a shared table: those queries name the client explicitly.
 */
@Injectable()
export class OrganisationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly licences: LicenceService,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
    private readonly logos: BrandLogoService,
  ) {}

  /** Centre-bound admins run their own centre; the organisation is the head office's. */
  private headOffice(): string {
    if (currentInstituteId()) {
      throw new ForbiddenException(
        "Only a head-office admin can manage the organisation. You run one centre.",
      );
    }
    return currentClientId();
  }

  async view(): Promise<OrganisationView> {
    const clientId = this.headOffice();
    const [client, licence, centres] = await Promise.all([
      this.prisma.client.findUniqueOrThrow({ where: { id: clientId } }),
      this.licences.forClient(clientId),
      this.licences.usage(clientId),
    ]);
    return {
      branding: toBranding(client),
      licence,
      centres,
      contactName: client.contactName,
      contactEmail: client.contactEmail,
    };
  }

  // ------------------------------------------------------------- branding

  async updateBranding(actorId: string, input: BrandingInput): Promise<OrganisationView> {
    const clientId = this.headOffice();
    const data = brandingData(input);
    await this.prisma.client.update({ where: { id: clientId }, data });
    await this.logos.dropIfReplaced(clientId, data.logoUrl);
    this.tenancy.forget();
    await this.record(actorId, "organisation.branding_updated", "Client", clientId, data);
    return this.view();
  }

  /** Uploads the client's logo (ADR-0037); it shows everywhere at once. */
  async uploadLogo(actorId: string, input: LogoUpload): Promise<OrganisationView> {
    const clientId = this.headOffice();
    const logoUrl = await this.logos.save(clientId, input);
    this.tenancy.forget();
    await this.record(actorId, "organisation.logo_uploaded", "Client", clientId, { logoUrl });
    return this.view();
  }

  async removeLogo(actorId: string): Promise<OrganisationView> {
    const clientId = this.headOffice();
    await this.logos.remove(clientId);
    this.tenancy.forget();
    await this.record(actorId, "organisation.logo_removed", "Client", clientId, {});
    return this.view();
  }

  // -------------------------------------------------------------- centres

  async addCentre(actorId: string, input: InstituteInput): Promise<OrganisationView> {
    const clientId = this.headOffice();
    await this.licences.assertCanAddInstitute(clientId);
    const code = this.code(input.code);
    if (await this.prisma.institute.findFirst({ where: { clientId, code } })) {
      throw new ConflictException(`You already have a centre with the code "${code}"`);
    }
    const row = await this.prisma.institute.create({
      data: { clientId, name: input.name.trim(), code, city: input.city?.trim() || null },
    });
    await this.record(actorId, "organisation.centre_added", "Institute", row.id, {
      name: row.name,
    });
    return this.view();
  }

  async updateCentre(
    actorId: string,
    id: string,
    input: Partial<InstituteInput>,
  ): Promise<OrganisationView> {
    const clientId = this.headOffice();
    const row = await this.centre(clientId, id);
    if (input.isActive === false && row.isMain) {
      throw new BadRequestException("The head office can't be closed");
    }
    if (input.isActive === true && !row.isActive)
      await this.licences.assertCanAddInstitute(clientId);
    let code: string | undefined;
    if (input.code !== undefined) {
      code = this.code(input.code);
      const clash = await this.prisma.institute.findFirst({ where: { clientId, code } });
      if (clash && clash.id !== id) {
        throw new ConflictException(`You already have a centre with the code "${code}"`);
      }
    }
    await this.prisma.institute.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(code !== undefined ? { code } : {}),
        ...(input.city !== undefined ? { city: input.city?.trim() || null } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });
    await this.record(actorId, "organisation.centre_updated", "Institute", id, input);
    return this.view();
  }

  async centreDetail(id: string, search?: string): Promise<CentreDetailView> {
    const clientId = this.headOffice();
    await this.centre(clientId, id);
    const [usage, licence] = await Promise.all([
      this.licences.usage(clientId),
      this.licences.forClient(clientId),
    ]);
    const centre = usage.find((u) => u.id === id)!;
    const q = search?.trim();
    const people = await this.prisma.user.findMany({
      where: {
        deletedAt: null,
        // The head office also lists client-wide staff (no centre).
        ...(centre.isMain
          ? { OR: [{ instituteId: id }, { instituteId: null }] }
          : { instituteId: id }),
        roles: { some: { role: { name: { not: "PLATFORM_OWNER" } } } },
        ...(q
          ? {
              AND: [
                {
                  OR: [
                    { email: { contains: q, mode: "insensitive" } },
                    { firstName: { contains: q, mode: "insensitive" } },
                    { lastName: { contains: q, mode: "insensitive" } },
                  ],
                },
              ],
            }
          : {}),
      },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      take: PEOPLE_LIMIT,
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        status: true,
        instituteId: true,
        roles: { select: { role: { select: { name: true } } } },
        cohortMemberships: { select: { cohort: { select: { name: true } } } },
        mentorOfCohorts: { select: { cohort: { select: { name: true } } } },
      },
    });
    const batches = await this.prisma.cohort.findMany({
      where: { instituteId: id, isActive: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        course: { select: { title: true } },
        _count: { select: { members: true } },
        mentors: {
          select: { mentor: { select: { firstName: true, lastName: true, email: true } } },
        },
      },
    });
    return {
      centre,
      limits: licence.limits,
      people: people.map((p) => ({
        id: p.id,
        email: p.email,
        firstName: p.firstName,
        lastName: p.lastName,
        status: p.status,
        instituteId: p.instituteId,
        roles: p.roles.map((r) => r.role.name),
        batches: [
          ...p.cohortMemberships.map((m) => m.cohort.name),
          ...p.mentorOfCohorts.map((m) => m.cohort.name),
        ],
      })),
      batches: batches.map((b) => ({
        id: b.id,
        name: b.name,
        courseTitle: b.course?.title ?? null,
        students: b._count.members,
        mentors: b.mentors.map(
          (m) =>
            [m.mentor.firstName, m.mentor.lastName].filter(Boolean).join(" ") || m.mentor.email,
        ),
      })),
    };
  }

  // ---------------------------------------------------------------- staff

  async addStaff(actorId: string, centreId: string, input: CentreStaffInput) {
    const clientId = this.headOffice();
    await this.centre(clientId, centreId, true);
    const email = input.email.trim().toLowerCase();
    if (await runAsSystem(() => this.prisma.user.findUnique({ where: { email } }))) {
      throw new ConflictException(`${email} already has an Examora account`);
    }
    await this.licences.assertSeat(clientId, centreId, "staff");
    const role = await this.prisma.role.findUniqueOrThrow({ where: { name: input.role } });
    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
    const user = await this.prisma.user.create({
      data: {
        id: randomUUID(),
        email,
        passwordHash,
        firstName: input.firstName.trim(),
        lastName: input.lastName?.trim() || null,
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
        instituteId: centreId,
        roles: { create: { roleId: role.id } },
        ...(input.role === "MENTOR" ? { mentorProfile: { create: { maxStudents: 25 } } } : {}),
      },
    });
    await this.record(actorId, "organisation.staff_added", "User", user.id, {
      email,
      role: input.role,
      centreId,
    });
    return this.centreDetail(centreId);
  }

  // ---------------------------------------------------------------- moves

  /**
   * Moves a person to another centre (null = client-wide, admins only). They
   * leave the batches of their old centre, since a centre's batches are only
   * visible inside it.
   */
  async movePerson(actorId: string, userId: string, instituteId: string | null) {
    const clientId = this.headOffice();
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        instituteId: true,
        roles: { select: { role: { select: { name: true } } } },
      },
    });
    if (!user) throw new NotFoundException("Person not found");
    const roles = user.roles.map((r) => r.role.name as RoleName);
    if (roles.includes("PLATFORM_OWNER")) throw new NotFoundException("Person not found");
    if (instituteId === null && !roles.includes("ADMINISTRATOR")) {
      throw new BadRequestException("Only admins can work across all centres");
    }
    if (instituteId) await this.centre(clientId, instituteId, true);
    if (user.instituteId === instituteId) return { moved: false, leftBatches: 0 };

    for (const kind of seatKinds(roles)) {
      await this.licences.assertSeat(clientId, instituteId, kind);
    }
    const left = await this.leaveOtherCentres([user.id], instituteId);
    await this.prisma.user.update({ where: { id: user.id }, data: { instituteId } });
    if (instituteId) await this.moveFees([user.id], instituteId);
    await this.record(actorId, "organisation.person_moved", "User", user.id, {
      from: user.instituteId,
      to: instituteId,
      leftBatches: left,
    });
    return { moved: true, leftBatches: left };
  }

  /**
   * A student's open fee accounts go with them, so the new centre collects
   * what is left (phase 5, ADR-0028). Receipts already issued stay with the
   * centre that took the money.
   */
  private async moveFees(userIds: string[], instituteId: string) {
    const open = {
      studentId: { in: userIds },
      status: "ACTIVE",
      instituteId: { not: instituteId },
    };
    // Keep the batch when it moved too; otherwise it belongs to the old centre.
    await this.prisma.studentFee.updateMany({
      where: { ...open, cohort: { instituteId } },
      data: { instituteId },
    });
    await this.prisma.studentFee.updateMany({ where: open, data: { instituteId, cohortId: null } });
    await this.moveParents(userIds);
  }

  /**
   * Parents sit at their children's centre, or client-wide when the children
   * are at different centres (phase 7, ADR-0030).
   */
  private async moveParents(studentIds: string[]) {
    const links = await this.prisma.guardianLink.findMany({
      where: { studentId: { in: studentIds } },
      select: { guardianId: true },
    });
    for (const guardianId of new Set(links.map((l) => l.guardianId))) {
      const kids = await this.prisma.guardianLink.findMany({
        where: { guardianId },
        select: { student: { select: { instituteId: true } } },
      });
      const centres = [...new Set(kids.map((k) => k.student.instituteId))];
      await this.prisma.user.update({
        where: { id: guardianId },
        data: { instituteId: centres.length === 1 ? centres[0]! : null },
      });
    }
  }

  /**
   * Moves a batch to another centre. With `moveStudents`, its students move
   * with it (and leave their other batches in the old centre). Mentors who
   * belong to another centre can't see it there, so they come off the batch.
   */
  async moveBatch(actorId: string, cohortId: string, instituteId: string, moveStudents: boolean) {
    const clientId = this.headOffice();
    await this.centre(clientId, instituteId, true);
    const batch = await this.prisma.cohort.findUnique({
      where: { id: cohortId },
      select: {
        id: true,
        instituteId: true,
        members: { select: { userId: true, user: { select: { instituteId: true } } } },
        mentors: { select: { mentorId: true, mentor: { select: { instituteId: true } } } },
      },
    });
    if (!batch) throw new NotFoundException("Batch not found");
    if (batch.instituteId === instituteId) return { moved: false, students: 0, mentorsRemoved: 0 };

    const movers = moveStudents
      ? batch.members.filter((m) => m.user.instituteId !== instituteId).map((m) => m.userId)
      : [];
    if (movers.length > 0) {
      await this.licences.assertSeat(clientId, instituteId, "student", movers.length);
    }
    const offBatch = batch.mentors
      .filter((m) => m.mentor.instituteId !== null && m.mentor.instituteId !== instituteId)
      .map((m) => m.mentorId);

    await this.prisma.$transaction(async (tx) => {
      await tx.cohort.update({ where: { id: cohortId }, data: { instituteId } });
      if (offBatch.length > 0) {
        await tx.cohortMentor.deleteMany({ where: { cohortId, mentorId: { in: offBatch } } });
      }
    });
    if (movers.length > 0) {
      await this.leaveOtherCentres(movers, instituteId, cohortId);
      await this.prisma.user.updateMany({ where: { id: { in: movers } }, data: { instituteId } });
      await this.moveFees(movers, instituteId);
    }
    await this.record(actorId, "organisation.batch_moved", "Cohort", cohortId, {
      from: batch.instituteId,
      to: instituteId,
      students: movers.length,
      mentorsRemoved: offBatch.length,
    });
    return { moved: true, students: movers.length, mentorsRemoved: offBatch.length };
  }

  /** Takes people out of batches that aren't in `instituteId` (null = keep all). */
  private async leaveOtherCentres(
    userIds: string[],
    instituteId: string | null,
    keepCohortId?: string,
  ): Promise<number> {
    if (instituteId === null) return 0;
    const notHere = {
      instituteId: { not: instituteId },
      ...(keepCohortId ? { id: { not: keepCohortId } } : {}),
    };
    const [members, mentors] = await Promise.all([
      this.prisma.cohortMember.deleteMany({ where: { userId: { in: userIds }, cohort: notHere } }),
      this.prisma.cohortMentor.deleteMany({
        where: { mentorId: { in: userIds }, cohort: notHere },
      }),
    ]);
    return members.count + mentors.count;
  }

  // -------------------------------------------------------------- helpers

  private async centre(clientId: string, id: string, mustBeOpen = false) {
    const row = await this.prisma.institute.findFirst({ where: { id, clientId } });
    if (!row) throw new NotFoundException("Centre not found");
    if (mustBeOpen && !row.isActive) throw new BadRequestException(`${row.name} is closed`);
    return row;
  }

  private code(value: string): string {
    const v = value.trim().toLowerCase();
    if (!CODE.test(v)) {
      throw new BadRequestException(
        "Centre code may use lowercase letters, numbers and hyphens (2–40 characters)",
      );
    }
    return v;
  }

  private record(
    actorId: string,
    action: string,
    entityType: string,
    entityId: string,
    after: object,
  ) {
    return this.audit.record({
      actorId,
      action,
      entityType,
      entityId,
      after: after as Record<string, unknown>,
    });
  }
}

/** Branding columns from input (blank strings clear a value). */
export function brandingData(input: BrandingInput) {
  const text = (v: string | null | undefined) => (v === undefined ? undefined : v?.trim() || null);
  // A preset key, or the client's own colour as "#rrggbb" (ADR-0037).
  const color = input.brandColor?.startsWith("#")
    ? normaliseHex(input.brandColor)
    : input.brandColor;
  if (input.brandColor && !isBrandColor(color)) {
    throw new BadRequestException("Choose one of the brand colours, or a colour like #1f6feb");
  }
  if (input.logoUrl && !/^https?:\/\/\S+$/i.test(input.logoUrl.trim())) {
    throw new BadRequestException("The logo must be a web address starting with https://");
  }
  return {
    ...(input.name !== undefined ? { name: input.name.trim() } : {}),
    shortName: text(input.shortName)?.slice(0, 8),
    brandColor: input.brandColor === undefined ? undefined : color || null,
    logoUrl: text(input.logoUrl),
  };
}
