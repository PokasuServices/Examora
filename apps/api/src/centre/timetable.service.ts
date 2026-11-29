import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type {
  CentreAttendanceStudent,
  CentreAttendanceView,
  CentreTodayView,
  SessionChangeInput,
  TimetableSession,
  TimetableView,
} from "@examora/types";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { AuditService } from "../audit/audit.service";
import { AttendanceService } from "../mentor-desk/attendance.service";
import { addDays, isoDay, parseDay, todayIndia } from "../mentor-desk/desk-util";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { AdmissionsService } from "./admissions.service";
import { CentreContext, nameOf } from "./centre-context";
import { LeaveService } from "./leave.service";

const NAME = { id: true, firstName: true, lastName: true, email: true } as const;
const LOW_RATE = 75;
const STREAK = 3;
const MAX_RANGE_DAYS = 42;

const SESSION_INCLUDE = {
  cohort: {
    select: {
      id: true,
      name: true,
      mentors: { select: { role: true, endsOn: true, mentor: { select: NAME } } },
      _count: { select: { members: true } },
      members: { select: { userId: true } },
    },
  },
  coverMentor: { select: NAME },
  _count: { select: { records: true } },
} as const;

/**
 * The coordinator's view of a centre's classes (phase 4, ADR-0027): the
 * timetable across every batch, cover mentors for single classes, attendance
 * concerns and today's summary. Limited to the caller's centre by the
 * tenancy guard (batches are institute-scoped).
 */
@Injectable()
export class TimetableService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly attendance: AttendanceService,
    private readonly leave: LeaveService,
    private readonly admissions: AdmissionsService,
    private readonly centre: CentreContext,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  async timetable(q: { from: string; to: string; cohortId?: string }): Promise<TimetableView> {
    const from = parseDay(q.from);
    const to = parseDay(q.to);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to < from) {
      throw new BadRequestException("Choose a date range");
    }
    if ((to.getTime() - from.getTime()) / 86_400_000 > MAX_RANGE_DAYS) {
      throw new BadRequestException(`Show at most ${MAX_RANGE_DAYS} days at a time`);
    }
    // Creates the classes the batches' weekly timetables call for (idempotent).
    await this.attendance.listSessions(null, { from: q.from, to: q.to, cohortId: q.cohortId });
    const [sessions, mentors] = await Promise.all([
      this.sessions({
        date: { gte: from, lte: to },
        ...(q.cohortId ? { cohortId: q.cohortId } : {}),
      }),
      this.mentors(),
    ]);
    return { from: q.from, to: q.to, sessions, mentors };
  }

  async change(actorId: string, id: string, input: SessionChangeInput): Promise<TimetableSession> {
    const s = await this.prisma.classSession.findUnique({
      where: { id },
      select: {
        id: true,
        date: true,
        start: true,
        cohortId: true,
        cancelled: true,
        coverMentorId: true,
        cohort: { select: { name: true, members: { select: { userId: true } } } },
      },
    });
    if (!s) throw new NotFoundException("Class not found");
    let cover: {
      id: string;
      firstName: string | null;
      lastName: string | null;
      email: string;
    } | null = null;
    if (input.coverMentorId) {
      cover = await this.prisma.user.findFirst({
        where: {
          id: input.coverMentorId,
          deletedAt: null,
          roles: { some: { role: { name: "MENTOR" } } },
        },
        select: NAME,
      });
      if (!cover) throw new BadRequestException("Choose a mentor from this centre");
    }
    await this.prisma.classSession.update({
      where: { id },
      data: {
        ...(input.cancelled !== undefined ? { cancelled: input.cancelled } : {}),
        ...(input.topic !== undefined ? { topic: input.topic?.trim() || null } : {}),
        ...(input.coverMentorId !== undefined ? { coverMentorId: input.coverMentorId } : {}),
      },
    });

    const when = `${s.cohort.name}, ${new Date(s.date).toLocaleDateString("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    })} at ${s.start}`;
    if (input.coverMentorId !== undefined) {
      // A cover mentor sees the batch for that day (a COVER mentor until then).
      if (s.coverMentorId && s.coverMentorId !== input.coverMentorId) {
        await this.dropCover(s.cohortId, s.coverMentorId);
      }
      if (cover) {
        const existing = await this.prisma.cohortMentor.findUnique({
          where: { cohortId_mentorId: { cohortId: s.cohortId, mentorId: cover.id } },
        });
        if (!existing) {
          await this.prisma.cohortMentor.create({
            data: { cohortId: s.cohortId, mentorId: cover.id, role: "COVER", endsOn: s.date },
          });
        } else if (existing.role === "COVER" && existing.endsOn && existing.endsOn < s.date) {
          await this.prisma.cohortMentor.update({
            where: { cohortId_mentorId: { cohortId: s.cohortId, mentorId: cover.id } },
            data: { endsOn: s.date },
          });
        }
        await this.notifications.enqueue({
          userId: cover.id,
          eventType: "timetable.cover",
          category: "centre",
          title: "You're covering a class",
          body: `Please take ${when}.`,
          data: { sessionId: id },
        });
      }
    }
    if (input.cancelled !== undefined && input.cancelled !== s.cancelled) {
      for (const m of s.cohort.members) {
        await this.notifications.enqueue({
          userId: m.userId,
          eventType: input.cancelled ? "timetable.cancelled" : "timetable.restored",
          category: "centre",
          title: input.cancelled ? "Class cancelled" : "Class back on",
          body: input.cancelled ? `${when} is cancelled.` : `${when} is on again.`,
          data: { sessionId: id },
        });
      }
    }
    await this.audit.record({
      actorId,
      action: "timetable.session_changed",
      entityType: "ClassSession",
      entityId: id,
      after: input as Record<string, unknown>,
    });
    const [out] = await this.sessions({ id });
    return out!;
  }

  /** Removes a COVER place once no class of the batch has them as cover any more. */
  private async dropCover(cohortId: string, mentorId: string) {
    const still = await this.prisma.classSession.count({
      where: { cohortId, coverMentorId: mentorId },
    });
    if (still <= 1) {
      await this.prisma.cohortMentor.deleteMany({
        where: { cohortId, mentorId, role: "COVER" },
      });
    }
  }

  async attendanceView(): Promise<CentreAttendanceView> {
    const today = todayIndia();
    const from = addDays(today, -30);
    const sessions = await this.prisma.classSession.findMany({
      where: { date: { gte: from, lt: today }, cancelled: false, cohort: { isActive: true } },
      orderBy: [{ date: "asc" }, { start: "asc" }],
      select: {
        id: true,
        date: true,
        start: true,
        cohort: { select: { id: true, name: true } },
        records: { select: { userId: true, status: true } },
      },
    });
    const batches = new Map<string, { name: string; classes: number; ok: number; marks: number }>();
    const people = new Map<string, { batch: string; marks: string[]; lastPresent: Date | null }>();
    const unmarked: CentreAttendanceView["unmarked"] = [];
    for (const s of sessions) {
      const b = batches.get(s.cohort.id) ?? { name: s.cohort.name, classes: 0, ok: 0, marks: 0 };
      b.classes++;
      if (s.records.length === 0) {
        if (s.date >= addDays(today, -14)) {
          unmarked.push({ id: s.id, date: isoDay(s.date), start: s.start, batch: s.cohort.name });
        }
      }
      for (const r of s.records) {
        if (r.status === "EXCUSED") continue;
        b.marks++;
        const ok = r.status === "PRESENT" || r.status === "LATE";
        if (ok) b.ok++;
        const p = people.get(r.userId) ?? { batch: s.cohort.name, marks: [], lastPresent: null };
        p.marks.push(r.status);
        if (ok) p.lastPresent = s.date;
        people.set(r.userId, p);
      }
      batches.set(s.cohort.id, b);
    }
    const rate = (ok: number, n: number) => (n === 0 ? null : Math.round((ok / n) * 100));
    const totals = [...batches.values()].reduce(
      (t, b) => ({ ok: t.ok + b.ok, marks: t.marks + b.marks }),
      { ok: 0, marks: 0 },
    );

    const candidates: (CentreAttendanceStudent & { _sort: number })[] = [];
    for (const [userId, p] of people) {
      const ok = p.marks.filter((m) => m === "PRESENT" || m === "LATE").length;
      const r = Math.round((ok / p.marks.length) * 100);
      let streak = 0;
      for (let i = p.marks.length - 1; i >= 0 && p.marks[i] === "ABSENT"; i--) streak++;
      if (r < LOW_RATE || streak >= STREAK) {
        candidates.push({
          id: userId,
          name: "",
          email: "",
          batch: p.batch,
          rate: r,
          absentStreak: streak,
          lastPresent: p.lastPresent ? isoDay(p.lastPresent) : null,
          _sort: streak * 100 - r,
        });
      }
    }
    const names = new Map(
      (
        await this.prisma.user.findMany({
          where: { id: { in: candidates.map((c) => c.id) }, deletedAt: null },
          select: NAME,
        })
      ).map((u) => [u.id, u]),
    );
    const concerns = candidates
      .filter((c) => names.has(c.id))
      .sort((a, b) => b._sort - a._sort)
      .map(({ _sort, ...c }) => {
        void _sort;
        const u = names.get(c.id)!;
        return { ...c, name: nameOf(u), email: u.email };
      });

    return {
      from: isoDay(from),
      to: isoDay(addDays(today, -1)),
      overallRate: rate(totals.ok, totals.marks),
      batches: [...batches.entries()]
        .map(([id, b]) => ({ id, name: b.name, classes: b.classes, rate: rate(b.ok, b.marks) }))
        .sort((a, b) => (a.rate ?? 101) - (b.rate ?? 101)),
      concerns,
      unmarked: unmarked.reverse(),
    };
  }

  async today(): Promise<CentreTodayView> {
    const day = isoDay(todayIndia());
    await this.attendance.listSessions(null, { from: day, to: day });
    const [today, pendingLeave, enquiries, att] = await Promise.all([
      this.sessions({ date: todayIndia() }),
      this.leave.pendingCount(),
      this.admissions.counts(),
      this.attendanceView(),
    ]);
    const own = this.centre.own();
    return {
      centre: own ? { id: own, name: (await this.centre.centreName(own)) ?? "" } : null,
      today,
      pendingLeave,
      enquiries,
      concerns: att.concerns.length,
      unmarked: att.unmarked.length,
    };
  }

  // ------------------------------------------------------------- helpers

  private async mentors() {
    const rows = await this.prisma.user.findMany({
      where: { deletedAt: null, status: "ACTIVE", roles: { some: { role: { name: "MENTOR" } } } },
      orderBy: { firstName: "asc" },
      select: NAME,
    });
    return rows.map((u) => ({ id: u.id, name: nameOf(u) }));
  }

  private async sessions(where: Record<string, unknown>): Promise<TimetableSession[]> {
    const rows = await this.prisma.classSession.findMany({
      where: { ...where, cohort: { isActive: true } },
      include: SESSION_INCLUDE,
      orderBy: [{ date: "asc" }, { start: "asc" }],
    });
    if (rows.length === 0) return [];
    const memberIds = [...new Set(rows.flatMap((r) => r.cohort.members.map((m) => m.userId)))];
    const dates = rows.map((r) => r.date.getTime());
    const leave = await this.leave.onLeaveKeys(
      memberIds,
      new Date(Math.min(...dates)),
      new Date(Math.max(...dates)),
    );
    return rows.map((r) => {
      const day = isoDay(r.date);
      return {
        id: r.id,
        date: day,
        start: r.start,
        end: r.end,
        mode: r.mode,
        topic: r.topic,
        cancelled: r.cancelled,
        cohort: { id: r.cohort.id, name: r.cohort.name },
        mentors: r.cohort.mentors
          .filter((m) => m.role !== "COVER")
          .map((m) => ({ id: m.mentor.id, name: nameOf(m.mentor) })),
        cover: r.coverMentor ? { id: r.coverMentor.id, name: nameOf(r.coverMentor) } : null,
        marked: r._count.records,
        students: r.cohort._count.members,
        onLeave: r.cohort.members.filter((m) => leave.has(`${m.userId}:${day}`)).length,
      };
    });
  }
}
