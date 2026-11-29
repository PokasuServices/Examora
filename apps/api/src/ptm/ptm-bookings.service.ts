import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { Prisma } from "@examora/database";
import type {
  MyPtmView,
  PtmBookInput,
  PtmEventView,
  PtmMeetingView,
  PtmMode,
  PtmOutcome,
  PtmRecordInput,
  PtmStatus,
} from "@examora/types";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { AuditService } from "../audit/audit.service";
import { nameOf } from "../centre/centre-context";
import { NotificationsService } from "../notifications/notifications.service";
import { GuardiansService } from "../guardians/guardians.service";
import { PrismaService } from "../prisma/prisma.service";
import { PtmEventsService } from "./ptm-events.service";
import { closesAt, EVENT_INCLUDE, summaryView } from "./ptm-views";
import { addDaysIso, dateOnly, dayLabel, isoDate, istTime, todayIndia } from "./ptm.util";

function isUniqueClash(err: unknown) {
  return (err as { code?: string })?.code === "P2002";
}

/** Booking slots, the host's meetings and notes, and the student's own view (ADR-0029). */
@Injectable()
export class PtmBookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: PtmEventsService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly guardians: GuardiansService,
  ) {}

  // ------------------------------------------------------------- booking

  /**
   * Books a slot for a student's family. Students book for themselves while
   * booking is open; staff (`byStaff`) can book any time before the day ends,
   * also in a draft.
   */
  private async book(
    slotId: string,
    studentId: string,
    bookedById: string,
    input: PtmBookInput,
    byStaff: boolean,
  ) {
    const slot = await this.prisma.ptmSlot.findFirst({
      where: { id: slotId },
      include: {
        event: { include: { cohorts: { select: { cohortId: true } } } },
        host: { select: { id: true, firstName: true, lastName: true, email: true } },
      },
    });
    if (!slot) throw new NotFoundException("Slot not found");
    const e = slot.event;
    if (e.status === "CANCELLED") throw new BadRequestException("This meeting was cancelled");
    if (!byStaff && e.status !== "PUBLISHED") throw new NotFoundException("Slot not found");
    if (byStaff ? slot.endsAt.getTime() < Date.now() : closesAt(e).getTime() < Date.now())
      throw new BadRequestException(byStaff ? "This slot is over" : "Booking has closed");
    const invited = await this.prisma.cohortMember.count({
      where: { userId: studentId, cohortId: { in: e.cohorts.map((c) => c.cohortId) } },
    });
    if (!invited)
      throw new BadRequestException(
        byStaff ? "This student's batch isn't invited" : "Your batch isn't invited to this meeting",
      );
    if (slot.blocked) throw new BadRequestException("This time isn't available");
    const sameTime = await this.prisma.ptmSlot.count({
      where: {
        eventId: e.id,
        studentId,
        startsAt: { lt: slot.endsAt },
        endsAt: { gt: slot.startsAt },
      },
    });
    if (sameTime)
      throw new BadRequestException("Already booked at that time with someone else; pick another");

    let claimed = 0;
    try {
      claimed = (
        await this.prisma.ptmSlot.updateMany({
          where: { id: slotId, studentId: null, blocked: false },
          data: {
            studentId,
            bookedById,
            bookedAt: new Date(),
            attendees: input.attendees?.trim() || null,
            agenda: input.agenda?.trim() || null,
          },
        })
      ).count;
    } catch (err) {
      if (isUniqueClash(err))
        throw new BadRequestException(
          `Already booked with ${nameOf(slot.host)} at this meeting; cancel that one to change the time`,
        );
      throw err;
    }
    if (!claimed) throw new BadRequestException("Someone just took this time; pick another");

    const when = `${dayLabel(e.date)} at ${istTime(slot.startsAt)}`;
    if (byStaff) {
      await this.notifications.enqueue({
        userId: studentId,
        eventType: "ptm.booked_for_you",
        category: "ptm",
        title: "PTM slot booked for your parents",
        body: `With ${nameOf(slot.host)} on ${when}${e.location ? ` (${e.location})` : ""}.`,
        data: { eventId: e.id, slotId, link: "/ptm" },
        channels: ["EMAIL"],
      });
      await this.guardians.tell(studentId, {
        eventType: "ptm.booked_for_you",
        category: "ptm",
        title: "PTM slot booked",
        body: `With ${nameOf(slot.host)} on ${when}${e.location ? ` (${e.location})` : ""}.`,
        data: { eventId: e.id, slotId },
        channels: ["EMAIL"],
      });
    } else {
      const student = await this.prisma.user.findUnique({
        where: { id: studentId },
        select: { firstName: true, lastName: true, email: true },
      });
      await this.notifications.enqueue({
        userId: slot.hostId,
        eventType: "ptm.booked",
        category: "ptm",
        title: "A family booked a PTM slot",
        body: `${student ? nameOf(student) : "A student"}'s parents, ${when}.`,
        data: { eventId: e.id, slotId, link: "/ptm" },
      });
    }
    await this.audit.record({
      actorId: bookedById,
      action: "ptm.slot_booked",
      entityType: "PtmSlot",
      entityId: slotId,
      after: { studentId, byStaff },
    });
    return slot.eventId;
  }

  async bookByStaff(
    actorId: string,
    slotId: string,
    studentId: string,
    input: PtmBookInput,
  ): Promise<PtmEventView> {
    const eventId = await this.book(slotId, studentId, actorId, input, true);
    return this.events.get(eventId);
  }

  async bookMine(userId: string, slotId: string, input: PtmBookInput): Promise<MyPtmView> {
    await this.book(slotId, userId, userId, input, false);
    return this.mine(userId);
  }

  private async release(slotId: string, actorId: string, ownerId?: string) {
    const slot = await this.prisma.ptmSlot.findFirst({
      where: { id: slotId, ...(ownerId ? { studentId: ownerId } : {}) },
      include: {
        event: true,
        host: { select: { firstName: true, lastName: true, email: true } },
      },
    });
    if (!slot || !slot.studentId) throw new NotFoundException("Booking not found");
    if (ownerId && closesAt(slot.event).getTime() < Date.now())
      throw new BadRequestException("Booking has closed; ask the centre to change it");
    if (slot.outcome) throw new BadRequestException("This meeting has already happened");
    const studentId = slot.studentId;
    await this.prisma.ptmSlot.update({
      where: { id: slotId },
      data: { studentId: null, bookedById: null, bookedAt: null, attendees: null, agenda: null },
    });
    const when = `${dayLabel(slot.event.date)} at ${istTime(slot.startsAt)}`;
    await this.notifications.enqueue({
      userId: ownerId ? slot.hostId : studentId,
      eventType: "ptm.booking_cancelled",
      category: "ptm",
      title: "PTM booking cancelled",
      body: ownerId
        ? `A family cancelled their slot on ${when}.`
        : `Your parents' slot with ${nameOf(slot.host)} on ${when} was cancelled by the centre. You can book another time.`,
      data: { eventId: slot.eventId, link: "/ptm" },
    });
    await this.audit.record({
      actorId,
      action: "ptm.booking_cancelled",
      entityType: "PtmSlot",
      entityId: slotId,
      before: { studentId },
    });
    return slot.eventId;
  }

  async cancelByStaff(actorId: string, slotId: string): Promise<PtmEventView> {
    return this.events.get(await this.release(slotId, actorId));
  }

  /** A parent booking for their child (phase 7); the caller checks the link. */
  async bookForChild(
    guardianId: string,
    childId: string,
    slotId: string,
    input: PtmBookInput,
  ): Promise<MyPtmView> {
    await this.book(slotId, childId, guardianId, input, false);
    return this.mine(childId);
  }

  async cancelForChild(guardianId: string, childId: string, slotId: string): Promise<MyPtmView> {
    await this.release(slotId, guardianId, childId);
    return this.mine(childId);
  }

  async cancelMine(userId: string, slotId: string): Promise<MyPtmView> {
    await this.release(slotId, userId, userId);
    return this.mine(userId);
  }

  // ------------------------------------------------------------ the host

  private async attendanceRates(userIds: string[]): Promise<Map<string, number | null>> {
    const since = dateOnly(addDaysIso(todayIndia(), -30));
    const rows = await this.prisma.attendanceRecord.findMany({
      where: { userId: { in: userIds }, session: { date: { gte: since } } },
      select: { userId: true, status: true },
    });
    const out = new Map<string, number | null>();
    for (const id of userIds) {
      const mine = rows.filter((r) => r.userId === id && r.status !== "EXCUSED");
      out.set(
        id,
        mine.length
          ? Math.round(
              (mine.filter((r) => r.status === "PRESENT" || r.status === "LATE").length /
                mine.length) *
                100,
            )
          : null,
      );
    }
    return out;
  }

  /** The host's booked meetings: upcoming (today on) or past. */
  async meetings(hostId: string, when: "upcoming" | "past"): Promise<PtmMeetingView[]> {
    const today = dateOnly(todayIndia());
    const slots = await this.prisma.ptmSlot.findMany({
      where: {
        hostId,
        studentId: { not: null },
        event: {
          status: { not: "CANCELLED" },
          date: when === "upcoming" ? { gte: today } : { lt: today },
        },
      },
      include: {
        event: { include: { hosts: true, cohorts: { select: { cohortId: true } } } },
        student: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            guardianName: true,
            guardianPhone: true,
            cohortMemberships: { select: { cohortId: true, cohort: { select: { name: true } } } },
          },
        },
      },
      orderBy: { startsAt: when === "upcoming" ? "asc" : "desc" },
      take: 200,
    });
    const rates = await this.attendanceRates(slots.map((s) => s.studentId!));
    return slots.map((s) => {
      const ids = new Set(s.event.cohorts.map((c) => c.cohortId));
      const st = s.student!;
      return {
        slotId: s.id,
        event: {
          id: s.event.id,
          title: s.event.title,
          date: isoDate(s.event.date),
          mode: s.event.mode as PtmMode,
          location: s.event.location,
          meetingUrl: s.event.meetingUrl,
          status: s.event.status as PtmStatus,
        },
        startsAt: s.startsAt.toISOString(),
        endsAt: s.endsAt.toISOString(),
        time: istTime(s.startsAt),
        room: s.event.hosts.find((h) => h.userId === hostId)?.room ?? null,
        student: {
          id: st.id,
          name: nameOf(st),
          email: st.email,
          phone: st.phone,
          guardianName: st.guardianName,
          guardianPhone: st.guardianPhone,
          cohortName: st.cohortMemberships.find((m) => ids.has(m.cohortId))?.cohort.name ?? null,
          attendanceRate: rates.get(st.id) ?? null,
        },
        attendees: s.attendees,
        agenda: s.agenda,
        outcome: (s.outcome as PtmOutcome | null) ?? null,
        notes: s.notes,
        notesShared: s.notesShared,
      };
    });
  }

  /** Who came and what was said. The host, or a coordinator, records it once the slot has begun. */
  async record(
    actorId: string,
    canManage: boolean,
    slotId: string,
    input: PtmRecordInput,
  ): Promise<{ ok: true }> {
    const slot = await this.prisma.ptmSlot.findFirst({ where: { id: slotId } });
    if (!slot) throw new NotFoundException("Meeting not found");
    if (slot.hostId !== actorId && !canManage)
      throw new ForbiddenException("Only the person who met the family can record this");
    if (!slot.studentId) throw new BadRequestException("Nobody booked this slot");
    if (slot.startsAt.getTime() > Date.now())
      throw new BadRequestException("You can record this once the meeting has started");
    const data: Prisma.PtmSlotUpdateInput = {
      outcome: input.outcome === undefined ? undefined : input.outcome,
      notes: input.notes === undefined ? undefined : input.notes?.trim() || null,
      notesShared: input.notesShared,
      ...(input.notes !== undefined ? { notesAt: new Date() } : {}),
    };
    await this.prisma.ptmSlot.update({ where: { id: slotId }, data });
    const shareNow = input.notesShared === true && !slot.notesShared && (input.notes ?? slot.notes);
    if (shareNow) {
      await this.notifications.enqueue({
        userId: slot.studentId,
        eventType: "ptm.notes_shared",
        category: "ptm",
        title: "Notes from your parent–teacher meeting",
        body: "Your mentor shared notes from the meeting with your parents.",
        data: { slotId, link: "/ptm" },
      });
      await this.guardians.tell(slot.studentId, {
        eventType: "ptm.notes_shared",
        category: "ptm",
        title: "Notes from the parent–teacher meeting",
        body: "The mentor shared notes from your meeting.",
        data: { slotId },
      });
    }
    await this.audit.record({
      actorId,
      action: "ptm.meeting_recorded",
      entityType: "PtmSlot",
      entityId: slotId,
      after: { outcome: input.outcome, shared: input.notesShared },
    });
    return { ok: true };
  }

  // --------------------------------------------------------- the student

  async mine(userId: string): Promise<MyPtmView> {
    const today = dateOnly(todayIndia());
    const [me, upcoming, past] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { guardianName: true } }),
      this.prisma.ptmEvent.findMany({
        where: {
          status: "PUBLISHED",
          date: { gte: today },
          cohorts: { some: { cohort: { members: { some: { userId } } } } },
        },
        include: EVENT_INCLUDE,
        orderBy: { date: "asc" },
      }),
      this.prisma.ptmSlot.findMany({
        where: { studentId: userId, event: { date: { lt: today }, status: { not: "CANCELLED" } } },
        include: {
          event: { select: { id: true, title: true, date: true } },
          host: { select: { firstName: true, lastName: true, email: true } },
        },
        orderBy: { startsAt: "desc" },
        take: 50,
      }),
    ]);
    const now = Date.now();
    const pastByEvent = new Map<string, MyPtmView["past"][number]>();
    for (const s of past) {
      const entry = pastByEvent.get(s.eventId) ?? {
        event: { id: s.event.id, title: s.event.title, date: isoDate(s.event.date) },
        meetings: [],
      };
      entry.meetings.push({
        hostName: nameOf(s.host),
        time: istTime(s.startsAt),
        outcome: (s.outcome as PtmOutcome | null) ?? null,
        notes: s.notesShared ? s.notes : null,
      });
      pastByEvent.set(s.eventId, entry);
    }
    return {
      guardianName: me?.guardianName ?? null,
      upcoming: upcoming.map((e) => {
        const canBook = closesAt(e).getTime() > now;
        return {
          event: { ...summaryView(e), description: e.description },
          canBook,
          hosts: e.hosts
            .map((h) => {
              const slots = e.slots.filter((s) => s.hostId === h.userId);
              const mine = slots.find((s) => s.studentId === userId);
              return {
                id: h.userId,
                name: nameOf(h.user),
                room: h.room,
                batches: e.cohorts
                  .filter((c) => c.cohort.mentors.some((m) => m.mentorId === h.userId))
                  .map((c) => c.cohort.name),
                free: slots
                  .filter((s) => !s.studentId && !s.blocked && s.startsAt.getTime() > now)
                  .map((s) => ({ id: s.id, time: istTime(s.startsAt) })),
                mine: mine
                  ? {
                      slotId: mine.id,
                      time: istTime(mine.startsAt),
                      attendees: mine.attendees,
                      agenda: mine.agenda,
                    }
                  : null,
              };
            })
            .sort((a, b) => b.batches.length - a.batches.length || a.name.localeCompare(b.name)),
        };
      }),
      past: [...pastByEvent.values()],
    };
  }

  // ------------------------------------------------------------ reminders

  /** The evening before: everyone booked for tomorrow, and the hosts. Run as one client. */
  async remindTomorrow(): Promise<number> {
    const tomorrow = dateOnly(addDaysIso(todayIndia(), 1));
    const events = await this.prisma.ptmEvent.findMany({
      where: { status: "PUBLISHED", date: tomorrow, remindedAt: null },
      include: {
        slots: { where: { studentId: { not: null } } },
        hosts: true,
      },
    });
    let sent = 0;
    for (const e of events) {
      for (const s of e.slots) {
        await this.notifications.enqueue({
          userId: s.studentId!,
          eventType: "ptm.tomorrow",
          category: "ptm",
          title: "Parent–teacher meeting tomorrow",
          body: `${e.title} at ${istTime(s.startsAt)}${e.location ? `, ${e.location}` : ""}. Please be on time.`,
          data: { eventId: e.id, link: "/ptm" },
          channels: ["EMAIL"],
        });
        sent++;
        sent += await this.guardians.tell(s.studentId!, {
          eventType: "ptm.tomorrow",
          category: "ptm",
          title: "Parent–teacher meeting tomorrow",
          body: `${e.title} at ${istTime(s.startsAt)}${e.location ? `, ${e.location}` : ""}. Please be on time.`,
          data: { eventId: e.id },
          channels: ["EMAIL"],
        });
      }
      for (const h of e.hosts) {
        const mine = e.slots.filter((s) => s.hostId === h.userId).length;
        if (!mine) continue;
        await this.notifications.enqueue({
          userId: h.userId,
          eventType: "ptm.tomorrow_host",
          category: "ptm",
          title: `${mine} parent meeting${mine === 1 ? "" : "s"} tomorrow`,
          body: `${e.title}, from ${e.startTime}${h.room ? ` in ${h.room}` : ""}.`,
          data: { eventId: e.id, link: "/ptm" },
        });
        sent++;
      }
      await this.prisma.ptmEvent.update({ where: { id: e.id }, data: { remindedAt: new Date() } });
    }
    return sent;
  }
}
