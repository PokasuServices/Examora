import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import * as argon2 from "argon2";
import { currentClientId, runAsSystem } from "@examora/tenancy";
import type { Prisma } from "@examora/database";
import type {
  AdmitInput,
  AdmitResult,
  EnquiryCounts,
  EnquiryInput,
  EnquiryStatus,
  EnquiryView,
  PublicCentre,
  PublicEnquiryInput,
} from "@examora/types";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";
import { UsersService } from "../users/users.service";
import { CentreContext, nameOf } from "./centre-context";

const INCLUDE = {
  institute: { select: { name: true } },
  assignedTo: { select: { id: true, firstName: true, lastName: true, email: true } },
  student: { select: { id: true, firstName: true, lastName: true, email: true } },
} as const;

type Row = Prisma.AdmissionEnquiryGetPayload<{ include: typeof INCLUDE }>;

const OPEN: EnquiryStatus[] = ["NEW", "CONTACTED", "VISITED"];

function view(r: Row): EnquiryView {
  return {
    id: r.id,
    instituteId: r.instituteId,
    instituteName: r.institute.name,
    name: r.name,
    phone: r.phone,
    email: r.email,
    interest: r.interest,
    examYear: r.examYear,
    source: r.source as EnquiryView["source"],
    status: r.status as EnquiryStatus,
    followUpAt: r.followUpAt?.toISOString() ?? null,
    notes: r.notes,
    assignedTo: r.assignedTo ? { id: r.assignedTo.id, name: nameOf(r.assignedTo) } : null,
    student: r.student
      ? { id: r.student.id, name: nameOf(r.student), email: r.student.email }
      : null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

const text = (v: string | null | undefined) => (v === undefined ? undefined : v?.trim() || null);

/**
 * Admissions (phase 4, ADR-0027): enquiries from the website, walk-ins and
 * calls, followed up and turned into student accounts in a batch. Enquiries
 * belong to one centre (the tenancy guard limits a coordinator to theirs).
 */
@Injectable()
export class AdmissionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly centre: CentreContext,
    private readonly users: UsersService,
    private readonly audit: AuditService,
  ) {}

  async list(q: { status?: string; q?: string; instituteId?: string }): Promise<EnquiryView[]> {
    const search = q.q?.trim();
    const rows = await this.prisma.admissionEnquiry.findMany({
      where: {
        ...(q.status === "OPEN" ? { status: { in: OPEN } } : q.status ? { status: q.status } : {}),
        ...(q.instituteId && !this.centre.own() ? { instituteId: q.instituteId } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: "insensitive" } },
                { phone: { contains: search } },
                { email: { contains: search, mode: "insensitive" } },
                { interest: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: INCLUDE,
      orderBy: [{ followUpAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
      take: 300,
    });
    return rows.map(view);
  }

  async counts(): Promise<EnquiryCounts> {
    const [byStatus, due] = await Promise.all([
      this.prisma.admissionEnquiry.groupBy({ by: ["status"], _count: { _all: true } }),
      this.prisma.admissionEnquiry.count({
        where: { status: { in: OPEN }, followUpAt: { lte: endOfTodayIndia() } },
      }),
    ]);
    const n = (s: string) => byStatus.find((r) => r.status === s)?._count._all ?? 0;
    return {
      NEW: n("NEW"),
      CONTACTED: n("CONTACTED"),
      VISITED: n("VISITED"),
      ADMITTED: n("ADMITTED"),
      LOST: n("LOST"),
      dueFollowUps: due,
    };
  }

  async create(actorId: string, input: EnquiryInput): Promise<EnquiryView> {
    const instituteId = await this.centre.target(input.instituteId);
    if (input.assignedToId) await this.mustBeStaff(input.assignedToId);
    const row = await this.prisma.admissionEnquiry.create({
      data: {
        instituteId,
        name: input.name.trim(),
        phone: input.phone.trim(),
        email: text(input.email)?.toLowerCase(),
        interest: text(input.interest),
        examYear: input.examYear ?? null,
        source: input.source ?? "WALK_IN",
        status: input.status && input.status !== "ADMITTED" ? input.status : "NEW",
        followUpAt: input.followUpAt ? new Date(input.followUpAt) : null,
        notes: text(input.notes),
        assignedToId: input.assignedToId ?? null,
      },
      include: INCLUDE,
    });
    await this.record(actorId, "admissions.enquiry_added", row.id, { name: row.name });
    return view(row);
  }

  async update(actorId: string, id: string, input: Partial<EnquiryInput>): Promise<EnquiryView> {
    const before = await this.mustExist(id);
    if (input.status === "ADMITTED" && !before.studentId) {
      throw new BadRequestException("Use “Admit” to create their student account");
    }
    if (input.assignedToId) await this.mustBeStaff(input.assignedToId);
    let instituteId: string | undefined;
    if (input.instituteId && input.instituteId !== before.instituteId) {
      if (this.centre.own())
        throw new BadRequestException("Only the head office can move enquiries");
      instituteId = (await this.centre.mustBeCentre(input.instituteId)).id;
    }
    const row = await this.prisma.admissionEnquiry.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.phone !== undefined ? { phone: input.phone.trim() } : {}),
        ...(input.email !== undefined ? { email: text(input.email)?.toLowerCase() ?? null } : {}),
        ...(input.interest !== undefined ? { interest: text(input.interest) } : {}),
        ...(input.examYear !== undefined ? { examYear: input.examYear } : {}),
        ...(input.source !== undefined ? { source: input.source } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.followUpAt !== undefined
          ? { followUpAt: input.followUpAt ? new Date(input.followUpAt) : null }
          : {}),
        ...(input.notes !== undefined ? { notes: text(input.notes) } : {}),
        ...(input.assignedToId !== undefined ? { assignedToId: input.assignedToId } : {}),
        ...(instituteId ? { instituteId } : {}),
      },
      include: INCLUDE,
    });
    await this.record(actorId, "admissions.enquiry_updated", id, input);
    return view(row);
  }

  /**
   * Turns an enquiry into a student: a new account in the enquiry's centre
   * (seat-checked), or an existing student account at this client, then
   * optionally a batch place.
   */
  async admit(actorId: string, id: string, input: AdmitInput): Promise<AdmitResult> {
    const enquiry = await this.mustExist(id);
    if (enquiry.status === "ADMITTED") throw new BadRequestException("Already admitted");
    const email = input.email.trim().toLowerCase();

    let batch: { id: string; name: string } | null = null;
    if (input.cohortId) {
      batch = await this.prisma.cohort.findFirst({
        where: { id: input.cohortId, instituteId: enquiry.instituteId, isActive: true },
        select: { id: true, name: true },
      });
      if (!batch) throw new BadRequestException("Choose a batch at this enquiry's centre");
    }

    const existing = await runAsSystem(() =>
      this.prisma.user.findUnique({
        where: { email },
        select: {
          id: true,
          clientId: true,
          roles: { select: { role: { select: { name: true } } } },
        },
      }),
    );
    let studentId: string;
    let created = false;
    if (existing) {
      if (existing.clientId !== currentClientId()) {
        throw new ConflictException(`${email} already has an account with another institute`);
      }
      if (!existing.roles.some((r) => r.role.name === "STUDENT")) {
        throw new ConflictException(`${email} is a staff account, not a student`);
      }
      studentId = existing.id;
    } else {
      const [firstName, ...rest] = enquiry.name.trim().split(/\s+/);
      const user = await this.users.createWithDefaultRole({
        email,
        passwordHash: await argon2.hash(input.password, { type: argon2.argon2id }),
        firstName,
        lastName: rest.join(" ") || undefined,
        defaultRole: "STUDENT",
        instituteId: enquiry.instituteId,
      });
      // The coordinator vouches for the student: no email round-trip first.
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          status: "ACTIVE",
          emailVerifiedAt: new Date(),
          phone: enquiry.phone,
          examYear: enquiry.examYear,
        },
      });
      studentId = user.id;
      created = true;
    }
    if (batch) {
      await this.prisma.cohortMember.createMany({
        data: [{ cohortId: batch.id, userId: studentId }],
        skipDuplicates: true,
      });
    }
    const row = await this.prisma.admissionEnquiry.update({
      where: { id },
      data: { status: "ADMITTED", studentId, ...(enquiry.email ? {} : { email }) },
      include: INCLUDE,
    });
    await this.record(actorId, "admissions.student_admitted", id, {
      studentId,
      created,
      batch: batch?.name ?? null,
    });
    return { enquiry: view(row), created, batch: batch?.name ?? null };
  }

  /** Batches and staff for the enquiry forms. */
  async options() {
    const [batches, staff, centres] = await Promise.all([
      this.prisma.cohort.findMany({
        where: { isActive: true },
        orderBy: { name: "asc" },
        select: { id: true, name: true, instituteId: true },
      }),
      this.prisma.user.findMany({
        where: {
          deletedAt: null,
          status: "ACTIVE",
          roles: { some: { role: { name: { in: ["COORDINATOR", "ADMINISTRATOR", "MENTOR"] } } } },
        },
        orderBy: { firstName: "asc" },
        select: { id: true, firstName: true, lastName: true, email: true, instituteId: true },
      }),
      this.publicCentres(),
    ]);
    return {
      batches,
      staff: staff.map((s) => ({ id: s.id, name: nameOf(s), instituteId: s.instituteId })),
      centres: this.centre.own() ? centres.filter((c) => c.id === this.centre.own()) : centres,
    };
  }

  // ------------------------------------------------------------- website

  async publicCentres(): Promise<PublicCentre[]> {
    return this.prisma.institute.findMany({
      where: { clientId: currentClientId(), isActive: true },
      orderBy: [{ isMain: "desc" }, { name: "asc" }],
      select: { id: true, name: true, city: true },
    });
  }

  /** The website's "Enquire" form (signed out). Tells the centre's coordinators. */
  async publicCreate(input: PublicEnquiryInput): Promise<{ ok: true }> {
    const instituteId = await this.centre.target(input.instituteId);
    const row = await this.prisma.admissionEnquiry.create({
      data: {
        instituteId,
        name: input.name.trim(),
        phone: input.phone.trim(),
        email: text(input.email)?.toLowerCase(),
        interest: text(input.interest),
        examYear: input.examYear ?? null,
        source: "WEBSITE",
        notes: text(input.message),
      },
    });
    await this.centre.tellCoordinators(instituteId, {
      eventType: "admissions.enquiry",
      title: "New enquiry from the website",
      body: `${row.name} (${row.phone})${row.interest ? ` is interested in ${row.interest}` : ""}.`,
      data: { enquiryId: row.id },
    });
    return { ok: true };
  }

  // ------------------------------------------------------------ helpers

  private async mustExist(id: string) {
    const row = await this.prisma.admissionEnquiry.findUnique({ where: { id } });
    if (!row) throw new NotFoundException("Enquiry not found");
    return row;
  }

  private async mustBeStaff(userId: string) {
    const u = await this.prisma.user.findFirst({
      where: {
        id: userId,
        deletedAt: null,
        roles: { some: { role: { name: { in: ["COORDINATOR", "ADMINISTRATOR", "MENTOR"] } } } },
      },
      select: { id: true },
    });
    if (!u) throw new BadRequestException("Choose someone from your staff");
  }

  private record(actorId: string, action: string, entityId: string, after: object) {
    return this.audit.record({
      actorId,
      action,
      entityType: "AdmissionEnquiry",
      entityId,
      after: after as Record<string, unknown>,
    });
  }
}

/** The end of today in India, as an instant. */
export function endOfTodayIndia(now = new Date()): Date {
  const ist = new Date(now.getTime() + 330 * 60_000);
  return new Date(
    Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), 23, 59, 59) - 330 * 60_000,
  );
}
