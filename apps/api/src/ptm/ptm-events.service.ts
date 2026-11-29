import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { currentClientId } from "@examora/tenancy";
import type {
  PtmEventInput,
  PtmEventSummary,
  PtmEventView,
  PtmOptions,
  RoleName,
} from "@examora/types";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { AuditService } from "../audit/audit.service";
import { CentreContext, nameOf } from "../centre/centre-context";
import { NotificationsService } from "../notifications/notifications.service";
import { GuardiansService } from "../guardians/guardians.service";
import { PrismaService } from "../prisma/prisma.service";
import { EVENT_INCLUDE, eventView, invitedOf, roleWord, summaryView } from "./ptm-views";
import {
  checkHours,
  dateOnly,
  dayLabel,
  isoDate,
  momentOf,
  slotTimes,
  todayIndia,
} from "./ptm.util";

const STAFF_ROLES: RoleName[] = ["MENTOR", "COORDINATOR", "ADMINISTRATOR"];

/** PTM days for a centre: set up, publish, cancel, and look after the slots (ADR-0029). */
@Injectable()
export class PtmEventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: CentreContext,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly guardians: GuardiansService,
  ) {}

  async load(id: string) {
    const row = await this.prisma.ptmEvent.findFirst({ where: { id }, include: EVENT_INCLUDE });
    if (!row) throw new NotFoundException("Meeting not found");
    return row;
  }

  async list(when: "upcoming" | "past" = "upcoming"): Promise<PtmEventSummary[]> {
    const today = dateOnly(todayIndia());
    const rows = await this.prisma.ptmEvent.findMany({
      where: when === "upcoming" ? { date: { gte: today } } : { date: { lt: today } },
      include: EVENT_INCLUDE,
      orderBy: { date: when === "upcoming" ? "asc" : "desc" },
      take: 50,
    });
    return rows.map(summaryView);
  }

  async get(id: string): Promise<PtmEventView> {
    return eventView(await this.load(id));
  }

  async options(): Promise<PtmOptions> {
    const own = this.ctx.own();
    const [batches, staff, centres] = await Promise.all([
      this.prisma.cohort.findMany({
        where: { isActive: true },
        select: { id: true, name: true, instituteId: true, _count: { select: { members: true } } },
        orderBy: { name: "asc" },
      }),
      this.prisma.user.findMany({
        where: {
          deletedAt: null,
          status: "ACTIVE",
          roles: { some: { role: { name: { in: STAFF_ROLES } } } },
        },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          instituteId: true,
          roles: { select: { role: { select: { name: true } } } },
        },
        orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      }),
      // Institutes are not filtered by the tenancy layer: name the client.
      this.prisma.institute.findMany({
        where: { clientId: currentClientId(), isActive: true, ...(own ? { id: own } : {}) },
        select: { id: true, name: true },
        orderBy: [{ isMain: "desc" }, { name: "asc" }],
      }),
    ]);
    return {
      batches: batches.map((b) => ({
        id: b.id,
        name: b.name,
        instituteId: b.instituteId,
        students: b._count.members,
      })),
      staff: staff.map((u) => ({
        id: u.id,
        name: nameOf(u),
        role: roleWord(u.roles),
        instituteId: u.instituteId,
      })),
      centres,
    };
  }

  private async checkInput(input: PtmEventInput, centreId: string) {
    if (!input.title?.trim()) throw new BadRequestException("Give the meeting a name");
    if (input.date.slice(0, 10) < todayIndia())
      throw new BadRequestException("Pick today or a later day");
    checkHours(input.startTime, input.endTime, input.slotMinutes);
    if (input.mode === "ONLINE" && !input.meetingUrl?.trim())
      throw new BadRequestException("Add the meeting link for an online PTM");
    if (!input.cohortIds.length) throw new BadRequestException("Invite at least one batch");
    if (!input.hosts.length)
      throw new BadRequestException("Add at least one person to meet parents");
    const batches = await this.prisma.cohort.findMany({
      where: { id: { in: input.cohortIds } },
      select: { id: true, instituteId: true },
    });
    if (
      batches.length !== new Set(input.cohortIds).size ||
      batches.some((b) => b.instituteId !== centreId)
    )
      throw new BadRequestException("Pick batches at this centre");
    const ids = [...new Set(input.hosts.map((h) => h.userId))];
    const staff = await this.prisma.user.findMany({
      where: {
        id: { in: ids },
        deletedAt: null,
        roles: { some: { role: { name: { in: STAFF_ROLES } } } },
      },
      select: { id: true, instituteId: true },
    });
    if (
      staff.length !== ids.length ||
      staff.some((s) => s.instituteId && s.instituteId !== centreId)
    )
      throw new BadRequestException("Pick mentors or coordinators of this centre");
    if (
      input.bookingClosesAt &&
      new Date(input.bookingClosesAt) > momentOf(input.date, input.endTime)
    )
      throw new BadRequestException("Bookings must close before the meeting ends");
  }

  async create(actorId: string, input: PtmEventInput): Promise<PtmEventView> {
    const centreId = await this.ctx.target(input.instituteId);
    await this.checkInput(input, centreId);
    const date = input.date.slice(0, 10);
    const times = slotTimes(date, input.startTime, input.endTime, input.slotMinutes);
    const hosts = [...new Map(input.hosts.map((h) => [h.userId, h])).values()];
    const id = await this.prisma.$transaction(async (tx) => {
      const event = await tx.ptmEvent.create({
        data: {
          instituteId: centreId,
          title: input.title.trim(),
          description: input.description?.trim() || null,
          date: dateOnly(date),
          startTime: input.startTime,
          endTime: input.endTime,
          slotMinutes: input.slotMinutes,
          mode: input.mode,
          location: input.location?.trim() || null,
          meetingUrl: input.meetingUrl?.trim() || null,
          bookingClosesAt: input.bookingClosesAt ? new Date(input.bookingClosesAt) : null,
          createdById: actorId,
        },
        select: { id: true },
      });
      await tx.ptmEventCohort.createMany({
        data: [...new Set(input.cohortIds)].map((cohortId) => ({ eventId: event.id, cohortId })),
      });
      await tx.ptmEventHost.createMany({
        data: hosts.map((h) => ({
          eventId: event.id,
          userId: h.userId,
          room: h.room?.trim() || null,
        })),
      });
      await tx.ptmSlot.createMany({
        data: hosts.flatMap((h) =>
          times.map((t) => ({ eventId: event.id, hostId: h.userId, ...t })),
        ),
      });
      return event.id;
    });
    await this.audit.record({
      actorId,
      action: "ptm.event_created",
      entityType: "PtmEvent",
      entityId: id,
      after: { title: input.title, date, hosts: hosts.length, batches: input.cohortIds.length },
    });
    return this.get(id);
  }

  /**
   * Changes a PTM. Hours can change only while nobody has booked; a host with
   * bookings can't be taken off. New hosts get their slots straight away.
   */
  async update(actorId: string, id: string, input: PtmEventInput): Promise<PtmEventView> {
    const current = await this.load(id);
    if (current.status === "CANCELLED") throw new BadRequestException("This meeting was cancelled");
    await this.checkInput(input, current.instituteId);
    const date = input.date.slice(0, 10);
    const hoursChanged =
      date !== isoDate(current.date) ||
      input.startTime !== current.startTime ||
      input.endTime !== current.endTime ||
      input.slotMinutes !== current.slotMinutes;
    const booked = current.slots.filter((s) => s.studentId);
    if (hoursChanged && booked.length)
      throw new BadRequestException(
        `${booked.length} famil${booked.length === 1 ? "y has" : "ies have"} booked; the day and hours can't change now`,
      );
    const wanted = new Map(input.hosts.map((h) => [h.userId, h]));
    const removed = current.hosts.filter((h) => !wanted.has(h.userId));
    const blocking = removed.filter((h) => booked.some((s) => s.hostId === h.userId));
    if (blocking.length)
      throw new BadRequestException(
        `${blocking.map((h) => nameOf(h.user)).join(", ")} already has bookings; cancel them first`,
      );
    const added = [...wanted.values()].filter(
      (h) => !current.hosts.some((c) => c.userId === h.userId),
    );
    const times = slotTimes(date, input.startTime, input.endTime, input.slotMinutes);

    await this.prisma.$transaction(async (tx) => {
      await tx.ptmEvent.update({
        where: { id },
        data: {
          title: input.title.trim(),
          description: input.description?.trim() || null,
          date: dateOnly(date),
          startTime: input.startTime,
          endTime: input.endTime,
          slotMinutes: input.slotMinutes,
          mode: input.mode,
          location: input.location?.trim() || null,
          meetingUrl: input.meetingUrl?.trim() || null,
          bookingClosesAt: input.bookingClosesAt ? new Date(input.bookingClosesAt) : null,
        },
      });
      await tx.ptmEventCohort.deleteMany({ where: { eventId: id } });
      await tx.ptmEventCohort.createMany({
        data: [...new Set(input.cohortIds)].map((cohortId) => ({ eventId: id, cohortId })),
      });
      if (removed.length) {
        const gone = removed.map((h) => h.userId);
        await tx.ptmSlot.deleteMany({ where: { eventId: id, hostId: { in: gone } } });
        await tx.ptmEventHost.deleteMany({ where: { eventId: id, userId: { in: gone } } });
      }
      for (const h of wanted.values()) {
        if (added.includes(h)) continue;
        await tx.ptmEventHost.updateMany({
          where: { eventId: id, userId: h.userId },
          data: { room: h.room?.trim() || null },
        });
      }
      if (added.length) {
        await tx.ptmEventHost.createMany({
          data: added.map((h) => ({ eventId: id, userId: h.userId, room: h.room?.trim() || null })),
        });
      }
      const hostIds = hoursChanged ? [...wanted.keys()] : added.map((h) => h.userId);
      if (hoursChanged) await tx.ptmSlot.deleteMany({ where: { eventId: id } });
      if (hostIds.length) {
        await tx.ptmSlot.createMany({
          data: hostIds.flatMap((hostId) => times.map((t) => ({ eventId: id, hostId, ...t }))),
        });
      }
    });
    await this.audit.record({
      actorId,
      action: "ptm.event_updated",
      entityType: "PtmEvent",
      entityId: id,
      after: { hoursChanged, added: added.length, removed: removed.length },
    });
    return this.get(id);
  }

  /** Opens booking and invites the families of every student in its batches. */
  async publish(actorId: string, id: string): Promise<PtmEventView> {
    const e = await this.load(id);
    if (e.status !== "DRAFT") throw new BadRequestException("Only a draft can be published");
    if (isoDate(e.date) < todayIndia()) throw new BadRequestException("This day has passed");
    await this.prisma.ptmEvent.update({
      where: { id },
      data: { status: "PUBLISHED", publishedAt: new Date() },
    });
    const invited = [...invitedOf(e).values()];
    for (const s of invited) {
      await this.notifications.enqueue({
        userId: s.id,
        eventType: "ptm.invited",
        category: "ptm",
        title: `Parent–teacher meeting on ${dayLabel(e.date)}`,
        body: `${e.title}, ${e.startTime}–${e.endTime}. Book a time for your parents to meet your mentors.`,
        data: { eventId: id, link: "/ptm" },
        channels: ["EMAIL"],
      });
    }
    await this.guardians.tell(
      invited.map((s) => s.id),
      {
        eventType: "ptm.invited",
        category: "ptm",
        title: `Parent–teacher meeting on ${dayLabel(e.date)}`,
        body: `${e.title}, ${e.startTime}–${e.endTime}. Book a time to meet the mentors.`,
        data: { eventId: id },
        channels: ["EMAIL"],
      },
    );
    for (const h of e.hosts) {
      await this.notifications.enqueue({
        userId: h.userId,
        eventType: "ptm.hosting",
        category: "ptm",
        title: `You're meeting parents on ${dayLabel(e.date)}`,
        body: `${e.title}, ${e.startTime}–${e.endTime}${h.room ? ` in ${h.room}` : ""}. Bookings appear in your PTM list.`,
        data: { eventId: id, link: "/ptm" },
      });
    }
    await this.audit.record({
      actorId,
      action: "ptm.event_published",
      entityType: "PtmEvent",
      entityId: id,
      after: { invited: invited.length },
    });
    return this.get(id);
  }

  async cancel(actorId: string, id: string, reason: string): Promise<PtmEventView> {
    const e = await this.load(id);
    if (e.status === "CANCELLED") throw new BadRequestException("Already cancelled");
    if (!reason?.trim()) throw new BadRequestException("Say why, for the families");
    await this.prisma.ptmEvent.update({
      where: { id },
      data: { status: "CANCELLED", cancelReason: reason.trim() },
    });
    if (e.status === "PUBLISHED") {
      const people = new Set([
        ...e.slots.map((s) => s.studentId).filter((x): x is string => !!x),
        ...e.hosts.map((h) => h.userId),
      ]);
      await this.guardians.tell(
        e.slots.map((s) => s.studentId).filter((x): x is string => !!x),
        {
          eventType: "ptm.cancelled",
          category: "ptm",
          title: `PTM on ${dayLabel(e.date)} is cancelled`,
          body: `${e.title}: ${reason.trim()}`,
          data: { eventId: id },
          channels: ["EMAIL"],
          isTransactional: true,
        },
      );
      for (const userId of people) {
        await this.notifications.enqueue({
          userId,
          eventType: "ptm.cancelled",
          category: "ptm",
          title: `PTM on ${dayLabel(e.date)} is cancelled`,
          body: `${e.title}: ${reason.trim()}`,
          data: { eventId: id, link: "/ptm" },
          channels: ["EMAIL"],
          isTransactional: true,
        });
      }
    }
    await this.audit.record({
      actorId,
      action: "ptm.event_cancelled",
      entityType: "PtmEvent",
      entityId: id,
      after: { reason: reason.trim() },
    });
    return this.get(id);
  }

  async setBlocked(actorId: string, slotId: string, blocked: boolean): Promise<PtmEventView> {
    const slot = await this.prisma.ptmSlot.findFirst({ where: { id: slotId } });
    if (!slot) throw new NotFoundException("Slot not found");
    if (blocked && slot.studentId)
      throw new BadRequestException("This slot is booked; cancel the booking first");
    await this.prisma.ptmSlot.update({ where: { id: slotId }, data: { blocked } });
    await this.audit.record({
      actorId,
      action: blocked ? "ptm.slot_blocked" : "ptm.slot_unblocked",
      entityType: "PtmSlot",
      entityId: slotId,
    });
    return this.get(slot.eventId);
  }

  /** Nudges every invited family that hasn't booked yet. */
  async remindUnbooked(actorId: string, id: string): Promise<{ sent: number }> {
    const e = await this.load(id);
    if (e.status !== "PUBLISHED") throw new BadRequestException("Publish the meeting first");
    const view = eventView(e);
    await this.guardians.tell(
      view.notBooked.map((s) => s.id),
      {
        eventType: "ptm.book_reminder",
        category: "ptm",
        title: `Book a PTM slot for ${dayLabel(e.date)}`,
        body: `${e.title}, ${e.startTime}–${e.endTime}. You haven't got a time yet.`,
        data: { eventId: id },
        channels: ["EMAIL"],
      },
    );
    for (const s of view.notBooked) {
      await this.notifications.enqueue({
        userId: s.id,
        eventType: "ptm.book_reminder",
        category: "ptm",
        title: `Book your parents' PTM slot for ${dayLabel(e.date)}`,
        body: `${e.title}, ${e.startTime}–${e.endTime}. Your parents haven't got a time yet.`,
        data: { eventId: id, link: "/ptm" },
        channels: ["EMAIL"],
      });
    }
    await this.audit.record({
      actorId,
      action: "ptm.reminded_unbooked",
      entityType: "PtmEvent",
      entityId: id,
      after: { sent: view.notBooked.length },
    });
    return { sent: view.notBooked.length };
  }
}
