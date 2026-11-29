import { BadRequestException, ForbiddenException, Injectable } from "@nestjs/common";
import type { Prisma } from "@examora/database";
import type {
  DashboardTrendPoint,
  MentorQuizInput,
  MyContentItem,
  MyContentKind,
  MyContentPage,
  MyContentState,
} from "@examora/types";
import type { RequestUser } from "../auth/types/request-user";
import { QuizzesService } from "../assessment/quizzes/quizzes.service";
import { PrismaService } from "../prisma/prisma.service";
import { StaffScopeService, type StaffScope } from "../staff/staff-scope.service";
import { addDays, isoDay, pct, todayIndia, weekStart } from "./desk-util";

const TYPE_LABEL: Record<string, string> = {
  SINGLE_CHOICE: "Single choice",
  MULTIPLE_CHOICE: "Multiple choice",
  TRUE_FALSE: "True / false",
  NUMERIC: "Numeric",
  UPLOAD: "Sketch",
};
const LEVEL_LABEL: Record<string, string> = { EASY: "Easy", MEDIUM: "Medium", HARD: "Hard" };
const FINISHED = ["SUBMITTED", "AUTO_SUBMITTED"] as const;

/** Practice categories mentor-made tests are listed under on the student Practice page. */
const CATEGORY_FOR: Record<MentorQuizInput["kind"], { slug: string; title: string }> = {
  MOCK: { slug: "mock-tests", title: "Mock tests" },
  CLASS: { slug: "class-quizzes", title: "Class quizzes" },
};

export interface MyContentQuery {
  kind: MyContentKind | "review";
  search?: string;
  state?: MyContentState;
  /** Questions only: no explanation text, image or video yet */
  missingExplanation?: string;
  page: number;
  pageSize: number;
}

/**
 * The mentor workspace's "one place" helpers: the dashboard's trend and
 * content numbers, the My content library (everything I made, with its
 * state), and guided quiz / mock test creation.
 */
@Injectable()
export class ContentHubService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: StaffScopeService,
    private readonly quizzes: QuizzesService,
  ) {}

  // ------------------------------------------------------------ dashboard

  /** Weekly attendance % and average quiz score for my students, last 6 weeks. */
  async trend(s: StaffScope): Promise<DashboardTrendPoint[]> {
    const thisWeek = weekStart(todayIndia());
    const from = addDays(thisWeek, -35);
    const [records, attempts] = await Promise.all([
      this.prisma.attendanceRecord.findMany({
        where: {
          userId: { in: s.studentIds },
          session: {
            cohortId: { in: s.cohortIds },
            cancelled: false,
            takenAt: { not: null },
            date: { gte: from },
          },
        },
        select: { status: true, session: { select: { date: true } } },
      }),
      this.prisma.quizAttempt.findMany({
        where: {
          userId: { in: s.studentIds },
          status: { in: [...FINISHED] },
          submittedAt: { gte: from },
          percentage: { not: null },
        },
        select: { percentage: true, submittedAt: true },
      }),
    ]);
    return Array.from({ length: 6 }, (_, i) => {
      const start = addDays(from, i * 7);
      const end = addDays(start, 7);
      const inWeek = (d: Date | null) => !!d && d >= start && d < end;
      const held = records.filter((r) => inWeek(r.session.date) && r.status !== "EXCUSED");
      const came = held.filter((r) => r.status === "PRESENT" || r.status === "LATE").length;
      const scores = attempts.filter((a) => inWeek(a.submittedAt)).map((a) => Number(a.percentage));
      return {
        week: isoDay(start),
        attendance: pct(came, held.length),
        score: scores.length ? Math.round(scores.reduce((n, x) => n + x, 0) / scores.length) : null,
      };
    });
  }

  async avgScore(s: StaffScope): Promise<number | null> {
    const agg = await this.prisma.quizAttempt.aggregate({
      where: {
        userId: { in: s.studentIds },
        status: { in: [...FINISHED] },
        submittedAt: { gte: addDays(todayIndia(), -30) },
        percentage: { not: null },
      },
      _avg: { percentage: true },
    });
    return agg._avg.percentage === null ? null : Math.round(Number(agg._avg.percentage));
  }

  async contentCounts(userId: string) {
    const mine = { createdById: userId, deletedAt: null };
    const [qd, ql, zd, zl, ad, al, pending, returned] = await Promise.all([
      this.prisma.question.count({ where: { ...mine, status: "DRAFT" } }),
      this.prisma.question.count({ where: { ...mine, status: "PUBLISHED" } }),
      this.prisma.quiz.count({ where: { ...mine, status: "DRAFT" } }),
      this.prisma.quiz.count({ where: { ...mine, status: "PUBLISHED" } }),
      this.prisma.assignment.count({ where: { ...mine, status: "DRAFT" } }),
      this.prisma.assignment.count({ where: { ...mine, status: "PUBLISHED" } }),
      this.prisma.staffRequest.count({
        where: { requestedById: userId, status: "PENDING", kind: { not: "NEW_STUDENT" } },
      }),
      this.prisma.staffRequest.count({
        where: {
          requestedById: userId,
          status: "REJECTED",
          kind: { not: "NEW_STUDENT" },
          decidedAt: { gte: addDays(new Date(), -14) },
        },
      }),
    ]);
    return { drafts: qd + zd + ad, live: ql + zl + al, inReview: pending, returned };
  }

  // ------------------------------------------------------------ my content

  async myContent(actor: RequestUser, q: MyContentQuery): Promise<MyContentPage> {
    const mine = { createdById: actor.id, deletedAt: null };
    const search = q.search?.trim();
    const [questions, quizzes, assignments, inReview, drafts] = await Promise.all([
      this.prisma.question.count({ where: mine }),
      this.prisma.quiz.count({ where: mine }),
      this.prisma.assignment.count({ where: mine }),
      this.prisma.staffRequest.count({
        where: { requestedById: actor.id, status: "PENDING", kind: { not: "NEW_STUDENT" } },
      }),
      Promise.all([
        this.prisma.question.count({ where: { ...mine, status: "DRAFT" } }),
        this.prisma.quiz.count({ where: { ...mine, status: "DRAFT" } }),
        this.prisma.assignment.count({ where: { ...mine, status: "DRAFT" } }),
      ]).then((n) => n.reduce((a, b) => a + b, 0)),
    ]);
    const counts = {
      question: questions,
      quiz: quizzes,
      assignment: assignments,
      inReview,
      drafts,
    };
    const skip = (q.page - 1) * q.pageSize;
    const statusFilter = (state?: MyContentState) =>
      state === "DRAFT"
        ? { status: "DRAFT" as const }
        : state === "LIVE"
          ? { status: "PUBLISHED" as const }
          : state === "ARCHIVED"
            ? { status: "ARCHIVED" as const }
            : {};

    if (q.kind === "question") {
      const where: Prisma.QuestionWhereInput = {
        ...mine,
        ...statusFilter(q.state),
        ...(search ? { text: { contains: search, mode: "insensitive" } } : {}),
        ...(q.missingExplanation === "true"
          ? {
              AND: [
                { OR: [{ explanation: null }, { explanation: "" }] },
                { explanationImageUrl: null },
                { explanationVideoUrl: null },
              ],
            }
          : {}),
      };
      const [rows, total] = await Promise.all([
        this.prisma.question.findMany({
          where,
          orderBy: { updatedAt: "desc" },
          skip,
          take: q.pageSize,
          select: {
            id: true,
            text: true,
            type: true,
            difficulty: true,
            status: true,
            explanation: true,
            explanationImageUrl: true,
            explanationVideoUrl: true,
            explanationSteps: true,
            updatedAt: true,
            subject: { select: { title: true, course: { select: { title: true } } } },
          },
        }),
        this.prisma.question.count({ where }),
      ]);
      return {
        counts,
        total,
        items: rows.map((r) => ({
          kind: "question",
          id: r.id,
          title: r.text,
          detail: `${TYPE_LABEL[r.type] ?? r.type} · ${LEVEL_LABEL[r.difficulty] ?? r.difficulty}${r.subject ? ` · ${r.subject.title}` : ""}`,
          courseTitle: r.subject?.course?.title ?? null,
          state: stateOf(r.status),
          batches: [],
          hasExplanation:
            !!r.explanation?.trim() ||
            !!r.explanationImageUrl ||
            !!r.explanationVideoUrl ||
            (Array.isArray(r.explanationSteps) && r.explanationSteps.length > 0),
          updatedAt: r.updatedAt.toISOString(),
          href: `/assessment/questions/${r.id}`,
        })),
      };
    }

    if (q.kind === "quiz") {
      const where: Prisma.QuizWhereInput = {
        ...mine,
        ...statusFilter(q.state === "IN_REVIEW" || q.state === "RETURNED" ? undefined : q.state),
        ...(search ? { title: { contains: search, mode: "insensitive" } } : {}),
      };
      const [rows, total] = await Promise.all([
        this.prisma.quiz.findMany({
          where,
          orderBy: { updatedAt: "desc" },
          skip,
          take: q.pageSize,
          select: {
            id: true,
            title: true,
            status: true,
            timeLimitMinutes: true,
            updatedAt: true,
            practiceCategory: { select: { title: true, course: { select: { title: true } } } },
            subject: { select: { course: { select: { title: true } } } },
            cohorts: { select: { cohort: { select: { name: true } } } },
            _count: { select: { quizQuestions: true } },
          },
        }),
        this.prisma.quiz.count({ where }),
      ]);
      const pending = await this.pendingFor(
        actor.id,
        rows.map((r) => r.id),
      );
      return {
        counts,
        total,
        items: rows.map((r) => ({
          kind: "quiz",
          id: r.id,
          title: r.title,
          detail: [
            r.practiceCategory?.title ?? "Quiz",
            `${r._count.quizQuestions} question${r._count.quizQuestions === 1 ? "" : "s"}`,
            r.timeLimitMinutes ? `${r.timeLimitMinutes} min` : "Untimed",
          ].join(" · "),
          courseTitle: r.practiceCategory?.course.title ?? r.subject?.course?.title ?? null,
          state: pending.has(r.id) ? "IN_REVIEW" : stateOf(r.status),
          batches: r.cohorts.map((c) => c.cohort.name),
          updatedAt: r.updatedAt.toISOString(),
          href: `/assessment/quizzes/${r.id}`,
        })),
      };
    }

    if (q.kind === "assignment") {
      const where: Prisma.AssignmentWhereInput = {
        ...mine,
        ...statusFilter(q.state === "IN_REVIEW" || q.state === "RETURNED" ? undefined : q.state),
        ...(search ? { title: { contains: search, mode: "insensitive" } } : {}),
      };
      const [rows, total] = await Promise.all([
        this.prisma.assignment.findMany({
          where,
          orderBy: { updatedAt: "desc" },
          skip,
          take: q.pageSize,
          select: {
            id: true,
            title: true,
            status: true,
            deadline: true,
            marksTotal: true,
            updatedAt: true,
            subject: { select: { title: true, course: { select: { title: true } } } },
            _count: { select: { submissions: true } },
          },
        }),
        this.prisma.assignment.count({ where }),
      ]);
      return {
        counts,
        total,
        items: rows.map((r) => ({
          kind: "assignment",
          id: r.id,
          title: r.title,
          detail: [
            `${Number(r.marksTotal)} marks`,
            r.deadline
              ? `Due ${r.deadline.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}`
              : "No due date",
            `${r._count.submissions} submitted`,
          ].join(" · "),
          courseTitle: r.subject?.course?.title ?? null,
          state: stateOf(r.status),
          batches: [],
          updatedAt: r.updatedAt.toISOString(),
          href: `/assignments/${r.id}`,
        })),
      };
    }

    // "review": my requests to the admin (publish / change), newest first.
    const where: Prisma.StaffRequestWhereInput = {
      requestedById: actor.id,
      kind: { not: "NEW_STUDENT" },
      ...(q.state === "RETURNED"
        ? { status: "REJECTED" }
        : q.state === "LIVE"
          ? { status: "APPROVED" }
          : q.state === "IN_REVIEW"
            ? { status: "PENDING" }
            : {}),
      ...(search ? { targetLabel: { contains: search, mode: "insensitive" } } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.staffRequest.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: q.pageSize,
      }),
      this.prisma.staffRequest.count({ where }),
    ]);
    return {
      counts,
      total,
      items: rows.map((r) => ({
        kind: "quiz",
        id: r.id,
        title: r.targetLabel,
        detail: `${r.kind === "CONTENT_PUBLISH" ? "Publish request" : "Change request"} · ${r.targetType}`,
        courseTitle: null,
        state: r.status === "PENDING" ? "IN_REVIEW" : r.status === "REJECTED" ? "RETURNED" : "LIVE",
        batches: [],
        note: r.decisionNote,
        updatedAt: (r.decidedAt ?? r.createdAt).toISOString(),
        href: hrefFor(r.targetType, r.targetId),
      })) satisfies MyContentItem[],
    };
  }

  private async pendingFor(userId: string, ids: string[]): Promise<Set<string>> {
    if (!ids.length) return new Set();
    const rows = await this.prisma.staffRequest.findMany({
      where: { requestedById: userId, status: "PENDING", targetId: { in: ids } },
      select: { targetId: true },
    });
    return new Set(rows.map((r) => r.targetId!).filter(Boolean));
  }

  // ------------------------------------------------------------ guided quiz creation

  /**
   * Creates a class quiz or mock test as a draft in the right Practice
   * category of the course, with optional sections, published to the chosen
   * batches once it goes live.
   */
  async createQuiz(actor: RequestUser, input: MentorQuizInput): Promise<{ id: string }> {
    const s = await this.scope.scopeFor(actor);
    if (s && !s.courseIds.includes(input.courseId)) {
      throw new ForbiddenException("Not found");
    }
    if (s && input.cohortIds.some((id) => !s.cohortIds.includes(id))) {
      throw new ForbiddenException("You can only publish to your own batches");
    }
    if (input.kind === "CLASS" && input.cohortIds.length === 0) {
      throw new BadRequestException("Choose at least one batch for a class quiz");
    }
    const cohorts = input.cohortIds.length
      ? await this.prisma.cohort.findMany({
          where: { id: { in: input.cohortIds } },
          select: { id: true, courseId: true },
        })
      : [];
    if (cohorts.some((c) => c.courseId !== input.courseId)) {
      throw new BadRequestException("A chosen batch isn't on this course");
    }
    let subjectId = input.subjectId ?? null;
    if (subjectId) {
      const subject = await this.prisma.subject.findFirst({
        where: { id: subjectId, courseId: input.courseId },
        select: { id: true },
      });
      if (!subject) throw new BadRequestException("That subject isn't in this course");
    } else {
      subjectId =
        (
          await this.prisma.subject.findFirst({
            where: { courseId: input.courseId },
            orderBy: { position: "asc" },
            select: { id: true },
          })
        )?.id ?? null;
    }

    const cat = CATEGORY_FOR[input.kind];
    const category =
      (await this.prisma.practiceCategory.findUnique({
        where: { courseId_slug: { courseId: input.courseId, slug: cat.slug } },
        select: { id: true },
      })) ??
      (await this.prisma.practiceCategory.create({
        data: {
          courseId: input.courseId,
          slug: cat.slug,
          title: cat.title,
          description:
            input.kind === "CLASS"
              ? "Quizzes your mentor set for your batch."
              : "Full-length tests.",
          position: 50,
        },
        select: { id: true },
      }));

    const negative = input.negativeMarksPerWrong ?? null;
    const quiz = await this.quizzes.create(
      {
        title: input.title.trim(),
        description: input.description?.trim() || undefined,
        subjectId: subjectId ?? undefined,
        timeLimitMinutes: input.timeLimitMinutes ?? undefined,
        negativeMarkingEnabled: !!negative,
        negativeMarksPerWrong: negative ?? undefined,
        practiceCategoryId: category.id,
      },
      actor.id,
    );

    const sections = (input.sections ?? []).map((t) => t.trim()).filter(Boolean);
    if (sections.length) {
      await this.prisma.quizSection.createMany({
        data: sections.map((title, position) => ({ quizId: quiz.id, title, position })),
      });
    }
    if (cohorts.length) {
      await this.prisma.quizCohort.createMany({
        data: cohorts.map((c) => ({ quizId: quiz.id, cohortId: c.id })),
        skipDuplicates: true,
      });
    }
    return { id: quiz.id };
  }
}

function stateOf(status: string): MyContentState {
  return status === "PUBLISHED" ? "LIVE" : status === "ARCHIVED" ? "ARCHIVED" : "DRAFT";
}

function hrefFor(type: string, id: string | null): string {
  if (!id) return "/my-content";
  switch (type) {
    case "quiz":
      return `/assessment/quizzes/${id}`;
    default:
      return "/my-content?tab=review";
  }
}
