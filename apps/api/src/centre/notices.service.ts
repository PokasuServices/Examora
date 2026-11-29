import { BadRequestException, Injectable } from "@nestjs/common";
import type { Prisma } from "@examora/database";
import type { NoticeInput, NoticeView } from "@examora/types";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { AuditService } from "../audit/audit.service";
import { NotificationsService } from "../notifications/notifications.service";
import { GuardiansService } from "../guardians/guardians.service";
import { PrismaService } from "../prisma/prisma.service";
import { CentreContext, nameOf } from "./centre-context";

const STAFF = ["MENTOR", "REVIEWER", "COORDINATOR", "ADMINISTRATOR"] as const;
const MAX_RECIPIENTS = 2000;

/**
 * Centre notices (phase 4, ADR-0027): a message to a whole centre, some
 * batches or chosen people, delivered as notifications (in-app, optionally
 * email). The notice itself is kept for the history list.
 */
@Injectable()
export class NoticesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly centre: CentreContext,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly guardians: GuardiansService,
  ) {}

  async history(): Promise<NoticeView[]> {
    const rows = await this.prisma.centreNotice.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        sentBy: { select: { id: true, firstName: true, lastName: true, email: true } },
        institute: { select: { name: true } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      body: r.body,
      audienceLabel: r.audienceLabel,
      recipientCount: r.recipientCount,
      sentBy: { id: r.sentBy.id, name: nameOf(r.sentBy) },
      instituteName: r.institute?.name ?? null,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  /** People a notice can go to by name (search). */
  async people(q?: string) {
    const search = q?.trim();
    const rows = await this.prisma.user.findMany({
      where: {
        deletedAt: null,
        status: "ACTIVE",
        roles: { some: { role: { name: { not: "PLATFORM_OWNER" } } } },
        ...(search
          ? {
              OR: [
                { firstName: { contains: search, mode: "insensitive" } },
                { lastName: { contains: search, mode: "insensitive" } },
                { email: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: { firstName: "asc" },
      take: 30,
      select: { id: true, firstName: true, lastName: true, email: true },
    });
    return rows.map((u) => ({ id: u.id, name: nameOf(u), email: u.email }));
  }

  async send(actorId: string, input: NoticeInput): Promise<NoticeView> {
    const a = input.audience;
    const own = this.centre.own();
    const everywhere = !own && !!a.allCentres;
    const centreId = everywhere ? null : await this.centre.target(a.instituteId);
    const centreName = await this.centre.centreName(centreId);
    const roleFilter = (staff: boolean): Prisma.UserWhereInput => ({
      roles: {
        some: { role: { name: { in: staff ? ["STUDENT", ...STAFF] : ["STUDENT"] } } },
      },
    });
    const active: Prisma.UserWhereInput = { deletedAt: null, status: "ACTIVE" };

    let ids: string[] = [];
    let label: string;
    if (a.kind === "centre") {
      ids = (
        await this.prisma.user.findMany({
          where: {
            ...active,
            ...roleFilter(!!a.includeStaff),
            ...(centreId ? { instituteId: centreId } : {}),
          },
          select: { id: true },
        })
      ).map((u) => u.id);
      label = `${a.includeStaff ? "Everyone" : "All students"} at ${centreName ?? "every centre"}`;
    } else if (a.kind === "batches") {
      if (!a.cohortIds?.length) throw new BadRequestException("Choose at least one batch");
      const batches = await this.prisma.cohort.findMany({
        where: { id: { in: a.cohortIds }, ...(centreId && own ? { instituteId: centreId } : {}) },
        select: {
          name: true,
          members: { select: { userId: true } },
          mentors: { select: { mentorId: true } },
        },
      });
      if (batches.length !== a.cohortIds.length) throw new BadRequestException("Unknown batch");
      ids = batches.flatMap((b) => [
        ...b.members.map((m) => m.userId),
        ...(a.includeStaff ? b.mentors.map((m) => m.mentorId) : []),
      ]);
      label = batches.map((b) => b.name).join(", ");
    } else {
      if (!a.userIds?.length) throw new BadRequestException("Choose at least one person");
      ids = (
        await this.prisma.user.findMany({
          where: { ...active, id: { in: a.userIds } },
          select: { id: true },
        })
      ).map((u) => u.id);
      label = `${ids.length} ${ids.length === 1 ? "person" : "people"}`;
    }
    const recipients = [...new Set(ids)].filter((id) => id !== actorId);
    if (recipients.length === 0) throw new BadRequestException("Nobody would receive this notice");
    if (recipients.length > MAX_RECIPIENTS) {
      throw new BadRequestException(`A notice can go to at most ${MAX_RECIPIENTS} people`);
    }

    const notice = await this.prisma.centreNotice.create({
      data: {
        instituteId: centreId,
        title: input.title.trim(),
        body: input.body.trim(),
        audience: a as unknown as Prisma.InputJsonValue,
        audienceLabel: label,
        recipientCount: recipients.length,
        sentById: actorId,
      },
      include: {
        sentBy: { select: { id: true, firstName: true, lastName: true, email: true } },
        institute: { select: { name: true } },
      },
    });
    for (const userId of recipients) {
      await this.notifications.enqueue({
        userId,
        eventType: "centre.notice",
        category: "centre",
        title: notice.title,
        body: notice.body,
        data: { noticeId: notice.id },
        channels: input.email ? ["EMAIL"] : [],
      });
    }
    // Phase 7: the students' parents too, when asked.
    if (a.includeParents) {
      await this.guardians.tell(recipients, {
        eventType: "centre.notice",
        category: "centre",
        title: notice.title,
        body: notice.body,
        data: { noticeId: notice.id },
        channels: input.email ? ["EMAIL"] : [],
      });
    }
    await this.audit.record({
      actorId,
      action: "centre.notice_sent",
      entityType: "CentreNotice",
      entityId: notice.id,
      after: { audience: label, recipients: recipients.length },
    });
    return {
      id: notice.id,
      title: notice.title,
      body: notice.body,
      audienceLabel: notice.audienceLabel,
      recipientCount: notice.recipientCount,
      sentBy: { id: notice.sentBy.id, name: nameOf(notice.sentBy) },
      instituteName: notice.institute?.name ?? null,
      createdAt: notice.createdAt.toISOString(),
    };
  }
}
