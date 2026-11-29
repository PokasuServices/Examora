import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { Prisma } from "@examora/database";
import type { LeaveInput, LeaveStatus, LeaveType, LeaveView } from "@examora/types";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { AuditService } from "../audit/audit.service";
import { addDays, isoDay, parseDay, todayIndia } from "../mentor-desk/desk-util";
import { NotificationsService } from "../notifications/notifications.service";
import { GuardiansService } from "../guardians/guardians.service";
import { PrismaService } from "../prisma/prisma.service";
import { CentreContext, nameOf } from "./centre-context";

const MAX_DAYS = 60;
const DAY = 86_400_000;

const INCLUDE = {
  institute: { select: { name: true } },
  user: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      roles: { select: { role: { select: { name: true } } } },
      cohortMemberships: { select: { cohort: { select: { schedule: true, isActive: true } } } },
      mentorOfCohorts: { select: { cohort: { select: { schedule: true, isActive: true } } } },
    },
  },
  decidedBy: { select: { id: true, firstName: true, lastName: true, email: true } },
  requestedBy: { select: { id: true, firstName: true, lastName: true, email: true } },
} as const;

type Row = Prisma.LeaveRequestGetPayload<{ include: typeof INCLUDE }>;

/** Classes a weekly timetable has between two days (inclusive). */
export function classesBetween(schedules: unknown[], from: Date, to: Date): number {
  let n = 0;
  for (let d = from.getTime(); d <= to.getTime(); d += DAY) {
    const day = new Date(d).getUTCDay();
    for (const schedule of schedules) {
      if (!Array.isArray(schedule)) continue;
      n += schedule.filter((s) => (s as { day?: number }).day === day).length;
    }
  }
  return n;
}

function view(r: Row): LeaveView {
  const schedules = [
    ...r.user.cohortMemberships.map((m) => m.cohort),
    ...r.user.mentorOfCohorts.map((m) => m.cohort),
  ]
    .filter((c) => c.isActive)
    .map((c) => c.schedule);
  return {
    id: r.id,
    user: {
      id: r.user.id,
      name: nameOf(r.user),
      email: r.user.email,
      roles: r.user.roles.map((x) => x.role.name),
    },
    instituteName: r.institute.name,
    type: r.type as LeaveType,
    fromDate: isoDay(r.fromDate),
    toDate: isoDay(r.toDate),
    days: Math.round((r.toDate.getTime() - r.fromDate.getTime()) / DAY) + 1,
    reason: r.reason,
    status: r.status as LeaveStatus,
    decidedBy: r.decidedBy ? { id: r.decidedBy.id, name: nameOf(r.decidedBy) } : null,
    decidedAt: r.decidedAt?.toISOString() ?? null,
    decisionNote: r.decisionNote,
    createdAt: r.createdAt.toISOString(),
    classesAffected: classesBetween(schedules, r.fromDate, r.toDate),
    requestedBy: r.requestedBy ? { id: r.requestedBy.id, name: nameOf(r.requestedBy) } : null,
  };
}

/**
 * Leave requests (phase 4, ADR-0027). Students and staff ask; the centre's
 * coordinator (or an admin) decides. Approved leave turns "absent" on those
 * days into "excused", for classes already marked and for ones marked later.
 */
@Injectable()
export class LeaveService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly centre: CentreContext,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly guardians: GuardiansService,
  ) {}

  async mine(userId: string): Promise<LeaveView[]> {
    const rows = await this.prisma.leaveRequest.findMany({
      where: { userId },
      include: INCLUDE,
      orderBy: { fromDate: "desc" },
      take: 50,
    });
    return rows.map(view);
  }

  /** `requestedById`: a parent asking for their child (phase 7). */
  async apply(userId: string, input: LeaveInput, requestedById?: string): Promise<LeaveView> {
    const from = parseDay(input.fromDate);
    const to = parseDay(input.toDate);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      throw new BadRequestException("Choose the dates");
    }
    if (to < from) throw new BadRequestException("The last day must be on or after the first");
    if ((to.getTime() - from.getTime()) / DAY + 1 > MAX_DAYS) {
      throw new BadRequestException(`Leave can be at most ${MAX_DAYS} days at a time`);
    }
    if (from < addDays(todayIndia(), -14)) {
      throw new BadRequestException("Leave can start at most two weeks ago");
    }
    const overlap = await this.prisma.leaveRequest.findFirst({
      where: {
        userId,
        status: { in: ["PENDING", "APPROVED"] },
        fromDate: { lte: to },
        toDate: { gte: from },
      },
      select: { id: true },
    });
    if (overlap) throw new BadRequestException("You already asked for leave on some of these days");

    const me = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { instituteId: true, firstName: true, lastName: true, email: true },
    });
    const instituteId = me.instituteId ?? (await this.centre.target(null));
    const row = await this.prisma.leaveRequest.create({
      data: {
        userId,
        instituteId,
        type: input.type,
        fromDate: from,
        toDate: to,
        reason: input.reason.trim(),
        requestedById: requestedById ?? null,
      },
      include: INCLUDE,
    });
    const v = view(row);
    await this.centre.tellCoordinators(instituteId, {
      eventType: "leave.requested",
      title: "Leave request",
      body: `${v.requestedBy ? `${v.requestedBy.name} (parent) asked for leave for ${nameOf(me)}` : `${nameOf(me)} asked for leave`} ${range(v)}${v.classesAffected ? ` (${v.classesAffected} classes)` : ""}.`,
      data: { leaveId: row.id },
    });
    return v;
  }

  async cancel(userId: string, id: string): Promise<LeaveView> {
    const row = await this.prisma.leaveRequest.findUnique({ where: { id } });
    if (!row || row.userId !== userId) throw new NotFoundException("Leave request not found");
    if (row.status !== "PENDING") {
      throw new BadRequestException("Only a request that hasn't been decided can be withdrawn");
    }
    return view(
      await this.prisma.leaveRequest.update({
        where: { id },
        data: { status: "CANCELLED" },
        include: INCLUDE,
      }),
    );
  }

  async list(q: { status?: string }): Promise<LeaveView[]> {
    const rows = await this.prisma.leaveRequest.findMany({
      where: q.status ? { status: q.status } : { status: { not: "CANCELLED" } },
      include: INCLUDE,
      orderBy: [{ status: "desc" }, { fromDate: "asc" }],
      take: 200,
    });
    // Pending first, then the rest by date.
    return rows
      .map(view)
      .sort((a, b) =>
        a.status === b.status
          ? a.fromDate.localeCompare(b.fromDate)
          : a.status === "PENDING"
            ? -1
            : b.status === "PENDING"
              ? 1
              : 0,
      );
  }

  async pendingCount(): Promise<number> {
    return this.prisma.leaveRequest.count({ where: { status: "PENDING" } });
  }

  async decide(
    actorId: string,
    id: string,
    approve: boolean,
    note?: string | null,
  ): Promise<LeaveView> {
    const row = await this.prisma.leaveRequest.findUnique({ where: { id } });
    if (!row) throw new NotFoundException("Leave request not found");
    if (row.userId === actorId)
      throw new ForbiddenException("Someone else has to decide your own leave");
    if (row.status !== "PENDING") throw new BadRequestException("This request was already decided");
    const updated = await this.prisma.leaveRequest.update({
      where: { id },
      data: {
        status: approve ? "APPROVED" : "REJECTED",
        decidedById: actorId,
        decidedAt: new Date(),
        decisionNote: note?.trim() || null,
      },
      include: INCLUDE,
    });
    let excused = 0;
    if (approve) {
      const r = await this.prisma.attendanceRecord.updateMany({
        where: {
          userId: row.userId,
          status: "ABSENT",
          session: { date: { gte: row.fromDate, lte: row.toDate } },
        },
        data: { status: "EXCUSED", note: "On approved leave" },
      });
      excused = r.count;
    }
    const v = view(updated);
    await this.notifications.enqueue({
      userId: row.userId,
      eventType: approve ? "leave.approved" : "leave.rejected",
      category: "centre",
      title: approve ? "Leave approved" : "Leave not approved",
      body: `Your leave ${range(v)} was ${approve ? "approved" : "not approved"}.${note?.trim() ? ` “${note.trim()}”` : ""}`,
      data: { leaveId: id },
    });
    await this.guardians.tell(row.userId, {
      eventType: approve ? "leave.approved" : "leave.rejected",
      category: "centre",
      title: approve ? "Leave approved" : "Leave not approved",
      body: `Leave ${range(v)} was ${approve ? "approved" : "not approved"}.${note?.trim() ? ` “${note.trim()}”` : ""}`,
      data: { leaveId: id },
    });
    await this.audit.record({
      actorId,
      action: approve ? "leave.approved" : "leave.rejected",
      entityType: "LeaveRequest",
      entityId: id,
      after: { excused, note: note ?? null },
    });
    return v;
  }

  /** Approved leave per person per day in a range: "userId:YYYY-MM-DD". */
  async onLeaveKeys(userIds: string[], from: Date, to: Date): Promise<Set<string>> {
    if (userIds.length === 0) return new Set();
    const leaves = await this.prisma.leaveRequest.findMany({
      where: {
        status: "APPROVED",
        userId: { in: userIds },
        fromDate: { lte: to },
        toDate: { gte: from },
      },
      select: { userId: true, fromDate: true, toDate: true },
    });
    const keys = new Set<string>();
    for (const l of leaves) {
      for (let d = l.fromDate.getTime(); d <= l.toDate.getTime(); d += DAY) {
        keys.add(`${l.userId}:${isoDay(new Date(d))}`);
      }
    }
    return keys;
  }
}

function range(v: Pick<LeaveView, "fromDate" | "toDate">): string {
  const f = (s: string) =>
    new Date(`${s}T00:00:00Z`).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  return v.fromDate === v.toDate
    ? `on ${f(v.fromDate)}`
    : `from ${f(v.fromDate)} to ${f(v.toDate)}`;
}
