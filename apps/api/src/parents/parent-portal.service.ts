import { Injectable } from "@nestjs/common";
import { currentClientId } from "@examora/tenancy";
import type {
  GuardianRelation,
  ParentChildSummary,
  ParentChildView,
  ParentHomeView,
} from "@examora/types";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { nameOf } from "../centre/centre-context";
import { FeeAccountsService } from "../fees/fee-accounts.service";
import { GuardiansService } from "../guardians/guardians.service";
import { PrismaService } from "../prisma/prisma.service";
import { LicenceService } from "../tenancy/licence.service";

const IST = 330 * 60_000;
const todayIso = () => new Date(Date.now() + IST).toISOString().slice(0, 10);
const dateOnly = (iso: string) => new Date(`${iso}T00:00:00Z`);
const minusDays = (n: number) => dateOnly(todayIso()).getTime() - n * 86_400_000;
const istTime = (d: Date) => new Date(d.getTime() + IST).toISOString().slice(11, 16);

/** What a parent sees about their children (phase 7, ADR-0030). */
@Injectable()
export class ParentPortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly guardians: GuardiansService,
    private readonly licences: LicenceService,
    private readonly fees: FeeAccountsService,
  ) {}

  private async modules() {
    const licence = await this.licences.forClient(currentClientId());
    return { fees: licence.modules.includes("fees"), ptm: licence.modules.includes("ptm") };
  }

  async home(guardianId: string): Promise<ParentHomeView> {
    const modules = await this.modules();
    const links = await this.prisma.guardianLink.findMany({
      where: { guardianId, student: { deletedAt: null } },
      select: { studentId: true, relation: true },
      orderBy: { createdAt: "asc" },
    });
    const children: ParentChildSummary[] = [];
    for (const l of links)
      children.push(await this.summary(l.studentId, l.relation as GuardianRelation, modules));
    return { children, modules };
  }

  async child(guardianId: string, childId: string): Promise<ParentChildView> {
    await this.guardians.mustBeChild(guardianId, childId);
    const link = await this.prisma.guardianLink.findFirstOrThrow({
      where: { guardianId, studentId: childId },
      select: { relation: true },
    });
    const modules = await this.modules();
    const summary = await this.summary(childId, link.relation as GuardianRelation, modules);
    const [cohorts, marks, attempts] = await Promise.all([
      this.prisma.cohortMember.findMany({
        where: { userId: childId },
        select: {
          cohort: {
            select: {
              name: true,
              mentors: {
                select: { mentor: { select: { firstName: true, lastName: true, email: true } } },
              },
            },
          },
        },
      }),
      this.prisma.attendanceRecord.findMany({
        where: { userId: childId, session: { date: { gte: new Date(minusDays(30)) } } },
        select: {
          status: true,
          session: {
            select: {
              date: true,
              start: true,
              end: true,
              topic: true,
              cohort: { select: { name: true } },
            },
          },
        },
        orderBy: { session: { date: "desc" } },
        take: 60,
      }),
      this.prisma.quizAttempt.findMany({
        where: {
          userId: childId,
          status: { in: ["SUBMITTED", "AUTO_SUBMITTED"] },
          percentage: { not: null },
        },
        select: {
          percentage: true,
          passed: true,
          submittedAt: true,
          quiz: { select: { title: true } },
        },
        orderBy: { submittedAt: "desc" },
        take: 10,
      }),
    ]);
    return {
      ...summary,
      mentors: cohorts.flatMap((c) =>
        c.cohort.mentors.map((m) => ({ name: nameOf(m.mentor), batch: c.cohort.name })),
      ),
      attendance: marks.map((m) => ({
        date: m.session.date.toISOString().slice(0, 10),
        batch: m.session.cohort.name,
        time: `${m.session.start}–${m.session.end}`,
        status: m.status,
        topic: m.session.topic,
      })),
      results: attempts.map((a) => ({
        title: a.quiz.title,
        percentage: Math.round(Number(a.percentage)),
        passed: a.passed,
        at: (a.submittedAt ?? new Date()).toISOString(),
      })),
    };
  }

  private async summary(
    childId: string,
    relation: GuardianRelation,
    modules: { fees: boolean; ptm: boolean },
  ): Promise<ParentChildSummary> {
    const today = dateOnly(todayIso());
    const [child, marks, latest, pendingLeave] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: childId },
        select: {
          firstName: true,
          lastName: true,
          email: true,
          institute: { select: { name: true } },
          cohortMemberships: { select: { cohortId: true, cohort: { select: { name: true } } } },
        },
      }),
      this.prisma.attendanceRecord.findMany({
        where: { userId: childId, session: { date: { gte: new Date(minusDays(30)) } } },
        select: { status: true, session: { select: { date: true } } },
      }),
      this.prisma.quizAttempt.findFirst({
        where: {
          userId: childId,
          status: { in: ["SUBMITTED", "AUTO_SUBMITTED"] },
          percentage: { not: null },
        },
        select: { percentage: true, submittedAt: true, quiz: { select: { title: true } } },
        orderBy: { submittedAt: "desc" },
      }),
      this.prisma.leaveRequest.count({ where: { userId: childId, status: "PENDING" } }),
    ]);
    const counted = marks.filter((m) => m.status !== "EXCUSED");
    const weekAgo = minusDays(7);

    let fees: ParentChildSummary["fees"] = null;
    if (modules.fees) {
      const mine = await this.fees.mine(childId);
      const open = mine.accounts.filter((a) => a.status === "ACTIVE");
      if (open.length) {
        const next = open
          .map((a) => a.nextDue)
          .filter((x): x is { date: string; amount: number } => !!x)
          .sort((a, b) => a.date.localeCompare(b.date))[0];
        fees = {
          balance: open.reduce((s, a) => s + a.balance, 0),
          overdue: open.reduce((s, a) => s + a.overdue, 0),
          nextDue: next ?? null,
        };
      }
    }

    let nextMeeting: ParentChildSummary["nextMeeting"] = null;
    let meetingsToBook = 0;
    if (modules.ptm) {
      const [slot, open] = await Promise.all([
        this.prisma.ptmSlot.findFirst({
          where: { studentId: childId, event: { status: "PUBLISHED", date: { gte: today } } },
          select: {
            startsAt: true,
            event: { select: { date: true } },
            host: { select: { firstName: true, lastName: true, email: true } },
          },
          orderBy: { startsAt: "asc" },
        }),
        this.prisma.ptmEvent.count({
          where: {
            status: "PUBLISHED",
            date: { gte: today },
            cohorts: { some: { cohortId: { in: child.cohortMemberships.map((m) => m.cohortId) } } },
            slots: { none: { studentId: childId } },
          },
        }),
      ]);
      if (slot)
        nextMeeting = {
          date: slot.event.date.toISOString().slice(0, 10),
          time: istTime(slot.startsAt),
          hostName: nameOf(slot.host),
        };
      meetingsToBook = open;
    }

    return {
      id: childId,
      name: nameOf(child),
      firstName: child.firstName ?? nameOf(child),
      instituteName: child.institute?.name ?? null,
      batches: child.cohortMemberships.map((m) => m.cohort.name),
      relation,
      attendanceRate: counted.length
        ? Math.round(
            (counted.filter((m) => m.status === "PRESENT" || m.status === "LATE").length /
              counted.length) *
              100,
          )
        : null,
      recentAbsences: marks.filter(
        (m) => m.status === "ABSENT" && m.session.date.getTime() >= weekAgo,
      ).length,
      latestResult: latest
        ? {
            title: latest.quiz.title,
            percentage: Math.round(Number(latest.percentage)),
            at: (latest.submittedAt ?? new Date()).toISOString(),
          }
        : null,
      fees,
      nextMeeting,
      meetingsToBook,
      pendingLeave,
    };
  }
}
