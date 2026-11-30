import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import * as argon2 from "argon2";
import { currentClientId, runAsSystem } from "@examora/tenancy";
import type {
  GuardianRelation,
  ParentAddInput,
  ParentAddResult,
  ParentLinkRow,
} from "@examora/types";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { AuditService } from "../audit/audit.service";
import { nameOf } from "../centre/centre-context";
import { PrismaService } from "../prisma/prisma.service";
import { UsersService } from "../users/users.service";

/**
 * Parent logins, made and linked by a coordinator or admin (phase 7,
 * ADR-0030). A parent account takes no licence seat. It is placed at its
 * children's centre, or client-wide when they study at different centres,
 * so it can read each child's records.
 */
@Injectable()
export class ParentLinksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
    private readonly audit: AuditService,
  ) {}

  /** Students of the caller's centre (all centres for head office) and their parents. */
  async list(q?: string): Promise<Omit<ParentLinkRow, "invite">[]> {
    const term = q?.trim();
    const students = await this.prisma.user.findMany({
      where: {
        deletedAt: null,
        roles: { some: { role: { name: "STUDENT" } } },
        ...(term
          ? {
              OR: [
                { firstName: { contains: term, mode: "insensitive" } },
                { lastName: { contains: term, mode: "insensitive" } },
                { email: { contains: term, mode: "insensitive" } },
                {
                  guardians: {
                    some: { guardian: { email: { contains: term, mode: "insensitive" } } },
                  },
                },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        guardianName: true,
        guardianEmail: true,
        guardianPhone: true,
        institute: { select: { name: true } },
        cohortMemberships: { select: { cohort: { select: { name: true } } } },
        guardians: {
          select: {
            id: true,
            relation: true,
            guardian: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                phone: true,
                status: true,
                guardianOf: {
                  select: {
                    student: { select: { id: true, firstName: true, lastName: true, email: true } },
                  },
                },
              },
            },
          },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      take: 300,
    });
    return students.map((s) => ({
      student: {
        id: s.id,
        name: nameOf(s),
        email: s.email,
        batches: s.cohortMemberships.map((m) => m.cohort.name),
        instituteName: s.institute?.name ?? null,
        guardianName: s.guardianName,
        guardianEmail: s.guardianEmail,
        guardianPhone: s.guardianPhone,
      },
      parents: s.guardians.map((g) => ({
        linkId: g.id,
        id: g.guardian.id,
        name: nameOf(g.guardian),
        email: g.guardian.email,
        phone: g.guardian.phone,
        relation: g.relation as GuardianRelation,
        status: g.guardian.status,
        otherChildren: g.guardian.guardianOf
          .filter((o) => o.student.id !== s.id)
          .map((o) => nameOf(o.student)),
      })),
    }));
  }

  /**
   * Gives a student a parent login, or links an existing parent of this
   * client (e.g. a second child of the same family).
   */
  async add(actorId: string, input: ParentAddInput): Promise<ParentAddResult> {
    const student = await this.prisma.user.findFirst({
      where: {
        id: input.studentId,
        deletedAt: null,
        roles: { some: { role: { name: "STUDENT" } } },
      },
      select: { id: true, instituteId: true },
    });
    if (!student) throw new NotFoundException("Student not found");
    const email = input.email.trim().toLowerCase();
    // Emails are unique across every client: look everywhere.
    const existing = await runAsSystem(() =>
      this.prisma.user.findUnique({
        where: { email },
        select: {
          id: true,
          clientId: true,
          deletedAt: true,
          roles: { select: { role: { select: { name: true } } } },
        },
      }),
    );
    let parentId: string;
    let created = false;
    if (existing) {
      if (existing.clientId !== currentClientId() || existing.deletedAt)
        throw new ConflictException(`${email} is already used by another account`);
      if (!existing.roles.some((r) => r.role.name === "GUARDIAN"))
        throw new ConflictException(`${email} is a student or staff account, not a parent's`);
      parentId = existing.id;
    } else {
      if (!input.password || input.password.length < 12)
        throw new BadRequestException("Set a password of at least 12 characters for the new login");
      const user = await this.users.createWithDefaultRole({
        email,
        passwordHash: await argon2.hash(input.password, { type: argon2.argon2id }),
        firstName: input.firstName.trim(),
        lastName: input.lastName?.trim() || undefined,
        defaultRole: "GUARDIAN",
        instituteId: student.instituteId,
      });
      // The coordinator vouches for the parent: no email round-trip first.
      await this.prisma.user.update({
        where: { id: user.id },
        data: { status: "ACTIVE", emailVerifiedAt: new Date(), phone: input.phone?.trim() || null },
      });
      parentId = user.id;
      created = true;
    }
    const already = await this.prisma.guardianLink.findFirst({
      where: { guardianId: parentId, studentId: student.id },
      select: { id: true },
    });
    if (already) throw new ConflictException("This parent is already linked to the student");
    await this.prisma.guardianLink.create({
      data: {
        guardianId: parentId,
        studentId: student.id,
        relation: input.relation,
        createdById: actorId,
      },
    });
    await this.syncCentre(parentId);
    await this.audit.record({
      actorId,
      action: created ? "parents.account_created" : "parents.linked",
      entityType: "GuardianLink",
      entityId: parentId,
      after: { studentId: student.id, relation: input.relation },
    });
    return { parentId, created };
  }

  async remove(actorId: string, linkId: string): Promise<{ ok: true }> {
    const link = await this.prisma.guardianLink.findFirst({
      where: { id: linkId },
      select: { id: true, guardianId: true, studentId: true, student: { select: { id: true } } },
    });
    if (!link) throw new NotFoundException("Link not found");
    // The student must be one the caller can see (their centre).
    const visible = await this.prisma.user.findFirst({
      where: { id: link.studentId },
      select: { id: true },
    });
    if (!visible) throw new NotFoundException("Link not found");
    await this.prisma.guardianLink.delete({ where: { id: linkId } });
    await this.syncCentre(link.guardianId);
    await this.audit.record({
      actorId,
      action: "parents.unlinked",
      entityType: "GuardianLink",
      entityId: link.guardianId,
      before: { studentId: link.studentId },
    });
    return { ok: true };
  }

  /** A parent sits at their children's centre, or client-wide if they span centres. */
  async syncCentre(guardianId: string): Promise<void> {
    const kids = await runAsSystem(() =>
      this.prisma.guardianLink.findMany({
        where: { guardianId },
        select: { student: { select: { instituteId: true } } },
      }),
    );
    const centres = [...new Set(kids.map((k) => k.student.instituteId))];
    if (centres.length === 0) return;
    const instituteId = centres.length === 1 ? centres[0]! : null;
    await runAsSystem(() =>
      this.prisma.user.update({ where: { id: guardianId }, data: { instituteId } }),
    );
  }
}
