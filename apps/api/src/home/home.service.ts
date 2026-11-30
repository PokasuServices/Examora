import { Injectable } from "@nestjs/common";
import {
  formatRupees,
  sortAttention,
  type AttentionItem,
  type AttentionView,
  type LicenceModuleKey,
  type PermissionCode,
} from "@examora/types";
import type { RequestUser } from "../auth/types/request-user";
import { streaks, todayInIndia } from "../daily-quiz/daily-quiz.service";
import { addDays, isoDay, todayIndia } from "../mentor-desk/desk-util";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { LeaveService } from "../centre/leave.service";
import { FeeAccountsService } from "../fees/fee-accounts.service";
import { FeePaymentsService } from "../fees/fee-payments.service";
import { PermissionsService } from "../permissions/permissions.service";
import { PrismaService } from "../prisma/prisma.service";
import { LicenceService } from "../tenancy/licence.service";

const DAY_MS = 86_400_000;
/** Licence limits this full (or fuller) are worth a look. */
const NEARLY_FULL = 0.9;
/** Licences ending within this many days are flagged. */
const LICENCE_WARN_DAYS = 30;
/** Student deadlines this close show on the home page. */
const DUE_SOON_DAYS = 3;

const SHORT_DATE = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "Asia/Kolkata",
});

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

type Item = Omit<AttentionItem, "amount" | "detail" | "module"> &
  Partial<Pick<AttentionItem, "amount" | "detail" | "module">>;

const item = (i: Item): AttentionItem => ({
  amount: null,
  detail: null,
  module: null,
  ...i,
});

interface Who {
  user: RequestUser;
  can: Set<PermissionCode>;
  modules: Set<LicenceModuleKey>;
}

/**
 * What needs the signed-in person today, across the modules their client is
 * licensed for (1.1 dashboards). Only counts: every item links to the page
 * where it is dealt with. Each count follows the same rule as that page, so
 * the number on the card matches the list behind it.
 *
 * Mentors' own queues (reviews, doubts, their classes) come from their Today
 * view; parents' alerts from the parent home; the Examora owner's from the
 * client list. This adds what those views don't have.
 */
@Injectable()
export class HomeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionsService,
    private readonly licences: LicenceService,
    private readonly feePayments: FeePaymentsService,
    private readonly feeAccounts: FeeAccountsService,
    private readonly leave: LeaveService,
  ) {}

  async attention(user: RequestUser, now = new Date()): Promise<AttentionView> {
    const [codes, licence] = await Promise.all([
      this.permissions.getPermissionsForRoles(user.roles),
      user.clientId ? this.licences.forClient(user.clientId) : null,
    ]);
    const who: Who = {
      user,
      can: new Set(codes),
      modules: new Set(licence?.modules ?? []),
    };
    const lists = await Promise.all(
      user.roles.includes("STUDENT") ? [this.student(who, now)] : this.staff(who, now),
    );
    return {
      items: sortAttention(lists.flat().filter((i) => i.count > 0)),
      generatedAt: now.toISOString(),
    };
  }

  // ------------------------------------------------------------------ staff

  private staff(who: Who, now: Date): Promise<AttentionItem[]>[] {
    const { can, modules } = who;
    const jobs: Promise<AttentionItem[]>[] = [];
    if (can.has("fees:collect") && modules.has("fees")) jobs.push(this.fees());
    if (can.has("batches:manage")) jobs.push(this.unmarked());
    if (can.has("leave:review")) jobs.push(this.leaveRequests());
    if (can.has("admissions:manage")) jobs.push(this.enquiries());
    if (can.has("family:reply") && modules.has("parents")) jobs.push(this.familyWaiting(who));
    if (can.has("deletion:review")) jobs.push(this.deletions());
    if (can.has("community:moderate") && modules.has("community")) jobs.push(this.reports());
    if (can.has("ptm:host") && modules.has("ptm")) jobs.push(this.meetingsToday(who, now));
    if (can.has("organisation:manage") && who.user.clientId)
      jobs.push(this.licenceHealth(who.user.clientId, now));
    return jobs;
  }

  private async fees(): Promise<AttentionItem[]> {
    const o = await this.feePayments.overview();
    return [
      item({
        key: "fees.overdue",
        tone: "URGENT",
        count: o.overdueAccounts,
        amount: o.overdue,
        label: "fees overdue",
        detail: `${plural(o.overdueAccounts, "student")} behind on an instalment`,
        href: "/fees/dues",
        action: "Send reminders",
        module: "fees",
      }),
      item({
        key: "fees.due-week",
        tone: "UPCOMING",
        count: o.dueNext7Days > 0 ? 1 : 0,
        amount: o.dueNext7Days,
        label: "due in the next 7 days",
        detail: "Reminders go out automatically when they're switched on",
        href: "/fees/dues",
        action: "See dues",
        module: "fees",
      }),
    ];
  }

  /** Same rule as the centre's attendance page: classes in the last 14 days with no marks. */
  private async unmarked(): Promise<AttentionItem[]> {
    const today = todayIndia();
    const rows = await this.prisma.classSession.findMany({
      where: {
        date: { gte: addDays(today, -14), lt: today },
        cancelled: false,
        cohort: { isActive: true },
        records: { none: {} },
      },
      orderBy: [{ date: "desc" }, { start: "desc" }],
      select: { date: true, start: true, cohort: { select: { name: true } } },
    });
    const latest = rows[0];
    return [
      item({
        key: "attendance.unmarked",
        tone: "URGENT",
        count: rows.length,
        label: rows.length === 1 ? "class without attendance" : "classes without attendance",
        detail: latest
          ? `Latest: ${latest.cohort.name}, ${SHORT_DATE.format(latest.date)} ${latest.start}`
          : null,
        href: "/centre/attendance",
        action: "Mark attendance",
      }),
    ];
  }

  private async leaveRequests(): Promise<AttentionItem[]> {
    const [count, oldest] = await Promise.all([
      this.leave.pendingCount(),
      this.prisma.leaveRequest.findFirst({
        where: { status: "PENDING" },
        orderBy: { createdAt: "asc" },
        select: { createdAt: true },
      }),
    ]);
    return [
      item({
        key: "leave.pending",
        tone: "WAITING",
        count,
        label: count === 1 ? "leave request" : "leave requests",
        detail: oldest ? `Oldest sent ${SHORT_DATE.format(oldest.createdAt)}` : null,
        href: "/centre/leave",
        action: "Review leave",
      }),
    ];
  }

  private async enquiries(): Promise<AttentionItem[]> {
    const count = await this.prisma.admissionEnquiry.count({ where: { status: "NEW" } });
    return [
      item({
        key: "admissions.new",
        tone: "WAITING",
        count,
        label: count === 1 ? "new enquiry" : "new enquiries",
        detail: "Call back while they're interested",
        href: "/centre/admissions",
        action: "Open admissions",
      }),
    ];
  }

  /** Open conversations where the parent wrote last. Mentors see only their students'. */
  private async familyWaiting(who: Who): Promise<AttentionItem[]> {
    const runsCentre = who.user.roles.some((r) => r === "COORDINATOR" || r === "ADMINISTRATOR");
    const studentIds = runsCentre ? null : await this.mentorStudentIds(who.user.id);
    const rows = await this.prisma.familyThread.findMany({
      where: { status: "OPEN", ...(studentIds ? { studentId: { in: studentIds } } : {}) },
      select: { parentId: true, lastAuthorId: true },
      take: 500,
    });
    const count = rows.filter((r) => r.lastAuthorId === r.parentId).length;
    return [
      item({
        key: "family.waiting",
        tone: "WAITING",
        count,
        label: count === 1 ? "family message to answer" : "family messages to answer",
        detail: "Parents are waiting for a reply",
        href: "/family-messages",
        action: "Open messages",
        module: "parents",
      }),
    ];
  }

  private async mentorStudentIds(mentorId: string): Promise<string[]> {
    const today = todayIndia();
    const members = await this.prisma.cohortMember.findMany({
      where: {
        cohort: {
          isActive: true,
          mentors: {
            some: {
              mentorId,
              OR: [{ role: "PRIMARY" }, { endsOn: null }, { endsOn: { gte: today } }],
            },
          },
        },
      },
      select: { userId: true },
    });
    return [...new Set(members.map((m) => m.userId))];
  }

  private async deletions(): Promise<AttentionItem[]> {
    const count = await this.prisma.deletionRequest.count({ where: { status: "PENDING" } });
    return [
      item({
        key: "deletions.pending",
        tone: "WAITING",
        count,
        label: count === 1 ? "deletion request" : "deletion requests",
        detail: "Mentors asked to remove something",
        href: "/approvals",
        action: "Review requests",
      }),
    ];
  }

  private async reports(): Promise<AttentionItem[]> {
    const count = await this.prisma.communityReport.count({ where: { status: "PENDING" } });
    return [
      item({
        key: "community.reports",
        tone: "WAITING",
        count,
        label: count === 1 ? "reported post" : "reported posts",
        detail: "Check them in the moderation queue",
        href: "/community/moderation",
        action: "Moderate",
        module: "community",
      }),
    ];
  }

  private async meetingsToday(who: Who, now: Date): Promise<AttentionItem[]> {
    const start = todayIndia(now);
    const end = addDays(start, 1);
    // Slot times are real instants; today in India runs from 18:30 UTC the day before.
    const ist = 330 * 60_000;
    const slots = await this.prisma.ptmSlot.findMany({
      where: {
        hostId: who.user.id,
        studentId: { not: null },
        startsAt: { gte: new Date(start.getTime() - ist), lt: new Date(end.getTime() - ist) },
        event: { status: "PUBLISHED" },
      },
      orderBy: { startsAt: "asc" },
      select: { startsAt: true },
    });
    const first = slots[0];
    return [
      item({
        key: "ptm.today",
        tone: "UPCOMING",
        count: slots.length,
        label: slots.length === 1 ? "parent meeting today" : "parent meetings today",
        detail: first
          ? `First at ${first.startsAt.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}`
          : null,
        href: "/ptm",
        action: "See meetings",
        module: "ptm",
      }),
    ];
  }

  /** The licence ending soon, or a centre nearly out of student or staff places. */
  private async licenceHealth(clientId: string, now: Date): Promise<AttentionItem[]> {
    const [licence, usage] = await Promise.all([
      this.licences.forClient(clientId),
      this.licences.usage(clientId),
    ]);
    const out: AttentionItem[] = [];
    if (licence.endsAt) {
      const days = Math.ceil((new Date(licence.endsAt).getTime() - now.getTime()) / DAY_MS);
      if (days <= LICENCE_WARN_DAYS) {
        out.push(
          item({
            key: "licence.ending",
            tone: days <= 7 ? "URGENT" : "WAITING",
            count: Math.max(days, 0),
            label:
              days <= 0
                ? "licence has ended"
                : days === 1
                  ? "day of licence left"
                  : "days of licence left",
            detail: `Ends ${SHORT_DATE.format(new Date(licence.endsAt))}. Ask Examora to renew it.`,
            href: "/organisation",
            action: "See licence",
          }),
        );
      }
    }
    const full = usage.filter(
      (c) =>
        c.isActive &&
        ((licence.limits.studentsPerInstitute &&
          c.students >= licence.limits.studentsPerInstitute * NEARLY_FULL) ||
          (licence.limits.staffPerInstitute &&
            c.staff >= licence.limits.staffPerInstitute * NEARLY_FULL)),
    );
    if (full.length) {
      out.push(
        item({
          key: "licence.nearly-full",
          tone: "WAITING",
          count: full.length,
          label: full.length === 1 ? "centre nearly full" : "centres nearly full",
          detail: `${full.map((c) => c.name).join(", ")}: 90% of the places on your licence are used`,
          href: "/organisation",
          action: "See usage",
        }),
      );
    }
    return out;
  }

  // ---------------------------------------------------------------- student

  private async student(who: Who, now: Date): Promise<AttentionItem[]> {
    const jobs: Promise<AttentionItem[]>[] = [this.dailyQuiz(who.user.id, now)];
    if (who.modules.has("assignments")) jobs.push(this.assignmentsDue(who.user.id, now));
    if (who.modules.has("fees")) jobs.push(this.myFees(who.user.id, now));
    if (who.modules.has("ptm")) jobs.push(this.myMeetings(who.user.id, now));
    return (await Promise.all(jobs)).flat();
  }

  /** Today's quiz, until it's played. Mentions the streak it keeps alive. */
  private async dailyQuiz(userId: string, now: Date): Promise<AttentionItem[]> {
    const today = todayInIndia(now);
    const played = await this.prisma.dailyQuizAttempt.findMany({
      where: {
        userId,
        catchUp: false,
        finishedAt: { not: null },
        dailyQuiz: { date: { gte: new Date(today.getTime() - 60 * DAY_MS) } },
      },
      select: { dailyQuiz: { select: { date: true } } },
    });
    const days = new Set(played.map((p) => isoDay(p.dailyQuiz.date)));
    if (days.has(isoDay(today))) return [];
    const { current } = streaks(days, today);
    return [
      item({
        key: "daily-quiz.today",
        tone: "UPCOMING",
        count: 1,
        label: "quiz waiting for you today",
        detail:
          current > 0
            ? `Play it to keep your ${current}-day streak`
            : "A few minutes, and points for every right answer",
        href: "/daily-quiz",
        action: "Start the quiz",
      }),
    ];
  }

  /** Published assignments due within 3 days that aren't handed in yet. */
  private async assignmentsDue(userId: string, now: Date): Promise<AttentionItem[]> {
    const rows = await this.prisma.assignment.findMany({
      where: {
        status: "PUBLISHED",
        deletedAt: null,
        deadline: { gt: now, lte: new Date(now.getTime() + DUE_SOON_DAYS * DAY_MS) },
      },
      orderBy: { deadline: "asc" },
      select: {
        id: true,
        title: true,
        deadline: true,
        submissions: {
          where: { studentId: userId },
          orderBy: { version: "desc" },
          take: 1,
          select: { status: true },
        },
      },
    });
    const open = rows.filter((a) => !a.submissions[0] || a.submissions[0].status === "DRAFT");
    const first = open[0];
    return [
      item({
        key: "assignments.due",
        tone: "WAITING",
        count: open.length,
        label: open.length === 1 ? "assignment due soon" : "assignments due soon",
        detail: first?.deadline
          ? `${first.title} · due ${SHORT_DATE.format(first.deadline)}`
          : null,
        href: open.length === 1 && first ? `/assignments/${first.id}` : "/assignments",
        action: open.length === 1 ? "Open assignment" : "See assignments",
        module: "assignments",
      }),
    ];
  }

  private async myFees(userId: string, now: Date): Promise<AttentionItem[]> {
    const { accounts } = await this.feeAccounts.mine(userId);
    const active = accounts.filter((a) => a.status === "ACTIVE");
    const overdue = active.reduce((s, a) => s + a.overdue, 0);
    if (overdue > 0) {
      return [
        item({
          key: "fees.my-overdue",
          tone: "URGENT",
          count: 1,
          amount: overdue,
          label: "fee overdue",
          detail: "Pay online or at your centre",
          href: "/fees",
          action: "Pay now",
          module: "fees",
        }),
      ];
    }
    const weekEnd = isoDay(addDays(todayIndia(now), 7));
    const next = active
      .map((a) => a.nextDue)
      .filter((d): d is NonNullable<typeof d> => !!d && d.date <= weekEnd)
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    if (!next) return [];
    return [
      item({
        key: "fees.my-due",
        tone: "WAITING",
        count: 1,
        amount: next.amount,
        label: "fee due soon",
        detail: `${formatRupees(next.amount)} due ${SHORT_DATE.format(new Date(`${next.date}T00:00:00+05:30`))}`,
        href: "/fees",
        action: "See fees",
        module: "fees",
      }),
    ];
  }

  private async myMeetings(userId: string, now: Date): Promise<AttentionItem[]> {
    const slots = await this.prisma.ptmSlot.findMany({
      where: {
        studentId: userId,
        startsAt: { gt: now, lte: new Date(now.getTime() + 7 * DAY_MS) },
        event: { status: "PUBLISHED" },
      },
      orderBy: { startsAt: "asc" },
      select: { startsAt: true },
    });
    const first = slots[0];
    return [
      item({
        key: "ptm.mine",
        tone: "UPCOMING",
        count: slots.length,
        label:
          slots.length === 1
            ? "parent–teacher meeting this week"
            : "parent–teacher meetings this week",
        detail: first ? `${SHORT_DATE.format(first.startsAt)}` : null,
        href: "/ptm",
        action: "See meeting",
        module: "ptm",
      }),
    ];
  }
}
