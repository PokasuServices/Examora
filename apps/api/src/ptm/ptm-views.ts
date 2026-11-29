import type { Prisma } from "@examora/database";
import type {
  PtmEventSummary,
  PtmEventView,
  PtmHostView,
  PtmMode,
  PtmOutcome,
  PtmSlotView,
  PtmStatus,
} from "@examora/types";
import { nameOf } from "../centre/centre-context";
import { istTime, isoDate, momentOf, todayIndia } from "./ptm.util";

const PERSON = { select: { id: true, firstName: true, lastName: true, email: true } } as const;

export const EVENT_INCLUDE = {
  institute: { select: { name: true } },
  cohorts: {
    include: {
      cohort: {
        select: {
          id: true,
          name: true,
          members: {
            where: { user: { deletedAt: null, status: "ACTIVE" } },
            select: { user: PERSON },
          },
          mentors: { select: { mentorId: true } },
        },
      },
    },
  },
  hosts: {
    include: {
      user: {
        select: {
          ...PERSON.select,
          roles: { select: { role: { select: { name: true } } } },
        },
      },
    },
  },
  slots: {
    include: {
      student: {
        select: {
          ...PERSON.select,
          cohortMemberships: { select: { cohortId: true, cohort: { select: { name: true } } } },
        },
      },
      bookedBy: PERSON,
    },
    orderBy: { startsAt: "asc" as const },
  },
} as const;
export type EventRow = Prisma.PtmEventGetPayload<{ include: typeof EVENT_INCLUDE }>;

const ROLE_ORDER = ["MENTOR", "COORDINATOR", "ADMINISTRATOR"];
export const roleWord = (roles: { role: { name: string } }[]) => {
  const names = roles.map((r) => r.role.name);
  const top = ROLE_ORDER.find((r) => names.includes(r)) ?? names[0] ?? "";
  return top === "MENTOR"
    ? "Mentor"
    : top === "COORDINATOR"
      ? "Coordinator"
      : top === "ADMINISTRATOR"
        ? "Admin"
        : top;
};

/** When bookings close: the moment set, else when the meeting starts. */
export const closesAt = (e: { date: Date; startTime: string; bookingClosesAt: Date | null }) =>
  e.bookingClosesAt ?? momentOf(isoDate(e.date), e.startTime);

/** Everyone invited: active members of the event's batches. */
export function invitedOf(e: EventRow) {
  const map = new Map<string, { id: string; name: string; cohortName: string }>();
  for (const c of e.cohorts)
    for (const m of c.cohort.members)
      if (!map.has(m.user.id))
        map.set(m.user.id, { id: m.user.id, name: nameOf(m.user), cohortName: c.cohort.name });
  return map;
}

export function slotView(s: EventRow["slots"][number], cohortIds: Set<string>): PtmSlotView {
  const cohort = s.student?.cohortMemberships.find((m) => cohortIds.has(m.cohortId));
  return {
    id: s.id,
    hostId: s.hostId,
    startsAt: s.startsAt.toISOString(),
    endsAt: s.endsAt.toISOString(),
    time: istTime(s.startsAt),
    blocked: s.blocked,
    booking: s.student
      ? {
          student: {
            id: s.student.id,
            name: nameOf(s.student),
            cohortName: cohort?.cohort.name ?? null,
          },
          attendees: s.attendees,
          agenda: s.agenda,
          bookedBy: s.bookedBy ? { id: s.bookedBy.id, name: nameOf(s.bookedBy) } : null,
          bookedAt: s.bookedAt?.toISOString() ?? null,
          bySelf: s.bookedById === s.studentId,
        }
      : null,
    outcome: (s.outcome as PtmOutcome | null) ?? null,
    hasNotes: !!s.notes,
  };
}

export function summaryView(e: EventRow): PtmEventSummary {
  const invited = invitedOf(e);
  const booked = e.slots.filter((s) => s.studentId);
  return {
    id: e.id,
    title: e.title,
    date: isoDate(e.date),
    startTime: e.startTime,
    endTime: e.endTime,
    slotMinutes: e.slotMinutes,
    mode: e.mode as PtmMode,
    location: e.location,
    meetingUrl: e.meetingUrl,
    status: e.status as PtmStatus,
    instituteId: e.instituteId,
    instituteName: e.institute.name,
    cohorts: e.cohorts.map((c) => ({ id: c.cohort.id, name: c.cohort.name })),
    hostCount: e.hosts.length,
    slotCount: e.slots.filter((s) => !s.blocked).length,
    booked: booked.length,
    invited: invited.size,
    families: new Set(booked.map((s) => s.studentId).filter((id) => id && invited.has(id))).size,
    bookingClosesAt: closesAt(e).toISOString(),
    isPast: isoDate(e.date) < todayIndia(),
  };
}

export function eventView(e: EventRow): PtmEventView {
  const cohortIds = new Set(e.cohorts.map((c) => c.cohortId));
  const invited = invitedOf(e);
  const bookedIds = new Set(e.slots.map((s) => s.studentId).filter(Boolean));
  const hosts: PtmHostView[] = e.hosts
    .map((h) => {
      const slots = e.slots.filter((s) => s.hostId === h.userId).map((s) => slotView(s, cohortIds));
      return {
        id: h.userId,
        name: nameOf(h.user),
        role: roleWord(h.user.roles),
        room: h.room,
        batches: e.cohorts
          .filter((c) => c.cohort.mentors.some((m) => m.mentorId === h.userId))
          .map((c) => c.cohort.name),
        slots,
        booked: slots.filter((s) => s.booking).length,
        free: slots.filter((s) => !s.booking && !s.blocked).length,
      };
    })
    .sort((a, b) => b.batches.length - a.batches.length || a.name.localeCompare(b.name));
  return {
    ...summaryView(e),
    description: e.description,
    cancelReason: e.cancelReason,
    hosts,
    invitedStudents: [...invited.values()].sort((a, b) => a.name.localeCompare(b.name)),
    notBooked: [...invited.values()]
      .filter((s) => !bookedIds.has(s.id))
      .sort((a, b) => a.name.localeCompare(b.name)),
    attended: e.slots.filter((s) => s.outcome === "ATTENDED").length,
    noShow: e.slots.filter((s) => s.outcome === "NO_SHOW").length,
  };
}
