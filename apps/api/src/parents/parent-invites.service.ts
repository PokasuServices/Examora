import * as crypto from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import * as argon2 from "argon2";
import { currentClientId, runAsSystem } from "@examora/tenancy";
import { CURRENT_TERMS_VERSION } from "@examora/shared";
import {
  GUARDIAN_RELATIONS,
  PARENT_INVITE_DAYS,
  type GuardianRelation,
  type ParentInviteCheck,
  type ParentInviteCode,
  type ParentInviteState,
  type ParentJoinInput,
  type ParentJoinResult,
} from "@examora/types";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { AuditService } from "../audit/audit.service";
import { nameOf } from "../centre/centre-context";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { LicenceService } from "../tenancy/licence.service";
import { UsersService } from "../users/users.service";
import { ParentLinksService } from "./parent-links.service";

/** No 0/O, 1/I/L: codes get read out over the phone and copied off paper. */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const DAY = 86_400_000;
const RELATIONS = new Set<string>(GUARDIAN_RELATIONS.map((r) => r.key));
/** Parents who may join with one code: usually both. */
const MAX_USES = 2;

/** "KV7QM2XD" → "KV7Q-M2XD". */
export function newCode(): string {
  const bytes = crypto.randomBytes(8);
  const raw = [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join("");
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

/** What a family typed, however they typed it. */
export const normaliseCode = (code: string) => (code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

/** Codes are stored only as a hash, scoped to the client. */
export const hashCode = (clientId: string, code: string) =>
  crypto
    .createHash("sha256")
    .update(`${clientId}:${normaliseCode(code)}`)
    .digest("hex");

/** "Kavya Menon" → "Kavya M.": enough for a parent to recognise, little for a stranger. */
const shortName = (u: { firstName: string | null; lastName: string | null }) =>
  [u.firstName, u.lastName ? `${u.lastName[0]}.` : null].filter(Boolean).join(" ") || "your child";

/**
 * Parents signing themselves up with a code (phase 12, ADR-0035). A
 * coordinator makes a code per student (or for a batch, printed on slips);
 * a parent enters it on the website, sees whose parent they're becoming and
 * creates their login, linked to the child. A code works for 30 days and for
 * up to two parents; making a new one cancels the old.
 */
@Injectable()
export class ParentInvitesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly links: ParentLinksService,
    private readonly users: UsersService,
    private readonly licences: LicenceService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  // ---------------------------------------------------------------- staff

  async make(actorId: string, studentIds: string[]): Promise<ParentInviteCode[]> {
    const ids = [...new Set(studentIds)];
    if (!ids.length) throw new BadRequestException("Pick at least one student");
    if (ids.length > 200) throw new BadRequestException("At most 200 codes at a time");
    const students = await this.prisma.user.findMany({
      where: {
        id: { in: ids },
        deletedAt: null,
        roles: { some: { role: { name: "STUDENT" } } },
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        instituteId: true,
        institute: { select: { name: true } },
        cohortMemberships: {
          where: { cohort: { isActive: true } },
          select: { cohort: { select: { name: true } } },
        },
      },
    });
    if (students.length !== ids.length) throw new NotFoundException("Student not found");
    const clientId = currentClientId();
    const expiresAt = new Date(Date.now() + PARENT_INVITE_DAYS * DAY);
    const out: ParentInviteCode[] = [];
    for (const s of students) {
      if (!s.instituteId) throw new BadRequestException(`${nameOf(s)} isn't at a centre yet`);
      const code = newCode();
      await this.prisma.$transaction([
        this.prisma.parentInvite.updateMany({
          where: { studentId: s.id, revokedAt: null },
          data: { revokedAt: new Date() },
        }),
        this.prisma.parentInvite.create({
          data: {
            instituteId: s.instituteId,
            studentId: s.id,
            codeHash: hashCode(clientId, code),
            hint: normaliseCode(code).slice(-4),
            expiresAt,
            maxUses: MAX_USES,
            createdById: actorId,
          },
        }),
      ]);
      out.push({
        studentId: s.id,
        studentName: nameOf(s),
        batches: s.cohortMemberships.map((m) => m.cohort.name),
        instituteName: s.institute?.name ?? "",
        code,
        expiresAt: expiresAt.toISOString(),
      });
    }
    await this.audit.record({
      actorId,
      action: "parents.invites_made",
      entityType: "ParentInvite",
      after: { students: out.length },
    });
    return out.sort((a, b) => a.studentName.localeCompare(b.studentName));
  }

  /** Each student's code that still works. */
  async states(studentIds: string[]): Promise<Map<string, ParentInviteState>> {
    const rows = await this.prisma.parentInvite.findMany({
      where: { studentId: { in: studentIds }, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { studentId: true, hint: true, expiresAt: true, uses: true, maxUses: true },
    });
    return new Map(
      rows
        .filter((r) => r.uses < r.maxUses)
        .map((r) => [
          r.studentId,
          { hint: r.hint, expiresAt: r.expiresAt.toISOString(), uses: r.uses, maxUses: r.maxUses },
        ]),
    );
  }

  async cancel(actorId: string, studentId: string): Promise<{ cancelled: number }> {
    const r = await this.prisma.parentInvite.updateMany({
      where: { studentId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await this.audit.record({
      actorId,
      action: "parents.invite_cancelled",
      entityType: "ParentInvite",
      entityId: studentId,
    });
    return { cancelled: r.count };
  }

  // ------------------------------------------------------------- families

  private async usable(code: string) {
    await this.licences.assertModule(currentClientId(), "parents");
    if (normaliseCode(code).length !== 8)
      throw new BadRequestException("A code has 8 letters and numbers, like KV7Q-M2XD");
    // A code belongs to the client, not to the caller's centre: a parent at
    // one centre may add a child at another. Look across the client.
    const clientId = currentClientId();
    const invite = await runAsSystem(() =>
      this.prisma.parentInvite.findFirst({
        where: { clientId, codeHash: hashCode(clientId, code) },
        include: {
          student: { select: { id: true, firstName: true, lastName: true, deletedAt: true } },
          institute: { select: { name: true } },
        },
      }),
    );
    // One answer for every way a code can fail, so it says nothing about other codes.
    const dead = "That code doesn't work. Check it, or ask the centre for a new one.";
    if (
      !invite ||
      invite.revokedAt ||
      invite.expiresAt.getTime() < Date.now() ||
      invite.uses >= invite.maxUses ||
      invite.student.deletedAt
    )
      throw new NotFoundException(dead);
    return invite;
  }

  async check(code: string): Promise<ParentInviteCheck> {
    const invite = await this.usable(code);
    const client = await this.prisma.client.findUnique({
      where: { id: currentClientId() },
      select: { name: true },
    });
    return {
      child: shortName(invite.student),
      centre: invite.institute.name,
      organisation: client?.name ?? "",
      placesLeft: invite.maxUses - invite.uses,
    };
  }

  /** Uses up one place on the code, or refuses if someone took the last one first. */
  private async claim(inviteId: string): Promise<void> {
    const clientId = currentClientId();
    const claimed = await runAsSystem(() =>
      this.prisma.parentInvite.updateMany({
        where: {
          id: inviteId,
          clientId,
          revokedAt: null,
          expiresAt: { gt: new Date() },
          uses: { lt: MAX_USES },
        },
        data: { uses: { increment: 1 } },
      }),
    );
    if (!claimed.count)
      throw new ConflictException("That code has just been used up. Ask the centre for a new one.");
  }

  /** A new parent signs up with a code. */
  async join(input: ParentJoinInput & { acceptTerms?: boolean }): Promise<ParentJoinResult> {
    if (!input.acceptTerms) throw new BadRequestException("Please accept the terms to continue");
    if (!RELATIONS.has(input.relation)) throw new BadRequestException("Say how you're related");
    if (!input.password || input.password.length < 12)
      throw new BadRequestException("Choose a password of at least 12 characters");
    const firstName = (input.firstName ?? "").trim();
    if (!firstName) throw new BadRequestException("Enter your first name");
    const email = (input.email ?? "").trim().toLowerCase();
    const invite = await this.usable(input.code);
    // Emails are unique across every client: look everywhere.
    const existing = await runAsSystem(() =>
      this.prisma.user.findUnique({ where: { email }, select: { id: true } }),
    );
    if (existing)
      throw new ConflictException(
        "That email already has a login. Sign in as Parent, then add your child with this code under My children.",
      );
    await this.claim(invite.id);
    const user = await this.users.createWithDefaultRole({
      email,
      passwordHash: await argon2.hash(input.password, { type: argon2.argon2id }),
      firstName,
      lastName: input.lastName?.trim() || undefined,
      defaultRole: "GUARDIAN",
      instituteId: invite.instituteId,
      consentVersion: CURRENT_TERMS_VERSION,
      consentChannel: "web",
    });
    await this.prisma.user.update({
      where: { id: user.id },
      data: { status: "ACTIVE", phone: input.phone?.trim() || null },
    });
    await this.prisma.consentRecord.create({
      data: {
        userId: user.id,
        type: "TERMS_OF_SERVICE",
        version: CURRENT_TERMS_VERSION,
        channel: "web",
        granted: true,
      },
    });
    await this.link(user.id, invite, input.relation as GuardianRelation, true);
    return { email, child: shortName(invite.student) };
  }

  /** A parent who already has a login adds another child. */
  async addChild(
    parentId: string,
    code: string,
    relation: GuardianRelation,
  ): Promise<ParentJoinResult> {
    if (!RELATIONS.has(relation)) throw new BadRequestException("Say how you're related");
    const invite = await this.usable(code);
    const already = await this.prisma.guardianLink.findFirst({
      where: { guardianId: parentId, studentId: invite.studentId },
      select: { id: true },
    });
    if (already) throw new ConflictException("You're already linked to this child");
    await this.claim(invite.id);
    await this.link(parentId, invite, relation, false);
    const me = await this.prisma.user.findFirstOrThrow({
      where: { id: parentId },
      select: { email: true },
    });
    return { email: me.email, child: shortName(invite.student) };
  }

  private async link(
    parentId: string,
    invite: Awaited<ReturnType<ParentInvitesService["usable"]>>,
    relation: GuardianRelation,
    created: boolean,
  ) {
    await this.prisma.guardianLink.create({
      data: { guardianId: parentId, studentId: invite.studentId, relation },
    });
    await this.links.syncCentre(parentId);
    const parent = await this.prisma.user.findFirstOrThrow({
      where: { id: parentId },
      select: { firstName: true, lastName: true, email: true },
    });
    await this.audit.record({
      actorId: parentId,
      action: created ? "parents.joined_with_code" : "parents.child_added_with_code",
      entityType: "GuardianLink",
      entityId: parentId,
      after: { studentId: invite.studentId, relation, inviteId: invite.id },
    });
    // The centre's coordinators hear who joined, so a wrong person can be unlinked.
    const clientId = currentClientId();
    const coordinators = await runAsSystem(() =>
      this.prisma.user.findMany({
        where: {
          clientId,
          instituteId: invite.instituteId,
          deletedAt: null,
          status: "ACTIVE",
          roles: { some: { role: { name: "COORDINATOR" } } },
        },
        select: { id: true },
      }),
    );
    const child = [invite.student.firstName, invite.student.lastName].filter(Boolean).join(" ");
    for (const c of coordinators) {
      await this.notifications.enqueue({
        userId: c.id,
        eventType: "parents.joined",
        category: "parents",
        title: `${nameOf(parent)} joined as ${child}'s parent`,
        body: `They signed up with ${child}'s invite code (${parent.email}). If that's not right, unlink them under Centre → Parents.`,
        data: { studentId: invite.studentId, link: "/centre/parents" },
      });
    }
  }
}
