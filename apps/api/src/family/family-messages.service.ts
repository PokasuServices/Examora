import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { Prisma } from "@examora/database";
import type {
  FamilyInbox,
  FamilyMessageView,
  FamilyThreadStatus,
  FamilyThreadSummary,
  FamilyThreadView,
} from "@examora/types";
import type { RequestUser } from "../auth/types/request-user";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { nameOf } from "../centre/centre-context";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";

const PERSON = { select: { id: true, firstName: true, lastName: true, email: true } } as const;
const SUMMARY_INCLUDE = {
  student: PERSON,
  parent: PERSON,
  institute: { select: { name: true } },
  messages: {
    orderBy: { createdAt: "desc" },
    take: 1,
    select: { body: true, author: PERSON },
  },
  _count: { select: { messages: true } },
} as const;
type SummaryRow = Prisma.FamilyThreadGetPayload<{ include: typeof SUMMARY_INCLUDE }>;

/** New conversations a parent may start in a day. */
const DAILY_LIMIT = 10;
const DAY = 86_400_000;

const firstName = (u: { firstName: string | null; email: string }) => u.firstName || u.email;
const preview = (body: string) => (body.length > 140 ? `${body.slice(0, 139).trimEnd()}…` : body);
const todayIndia = () =>
  new Date(`${new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10)}T00:00:00Z`);

function clean(text: string, what: string, min: number, max: number): string {
  const t = (text ?? "").trim();
  if (t.length < min) throw new BadRequestException(`Write a ${what}`);
  if (t.length > max) throw new BadRequestException(`Keep the ${what} under ${max} characters`);
  return t;
}

/**
 * Family messages (phase 11, ADR-0034). A parent writes about one child; the
 * child's mentors (their batches' mentors, cover mentors while covering) and
 * the centre's coordinators see it and answer. Admins see every centre's.
 */
@Injectable()
export class FamilyMessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  // ------------------------------------------------------------- who

  /** The students a mentor teaches now. */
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

  /** Who answers for a child: their mentors and the centre's coordinators. */
  async centreSide(studentId: string, instituteId: string) {
    const today = todayIndia();
    const [mentors, coordinators] = await Promise.all([
      this.prisma.cohortMentor.findMany({
        where: {
          cohort: { isActive: true, members: { some: { userId: studentId } } },
          OR: [{ role: "PRIMARY" }, { endsOn: null }, { endsOn: { gte: today } }],
          mentor: { deletedAt: null, status: "ACTIVE" },
        },
        select: { mentor: PERSON },
      }),
      this.prisma.user.findMany({
        where: {
          instituteId,
          deletedAt: null,
          status: "ACTIVE",
          roles: { some: { role: { name: "COORDINATOR" } } },
        },
        ...PERSON,
      }),
    ]);
    const out = new Map<string, { id: string; name: string; role: string }>();
    for (const m of mentors)
      out.set(m.mentor.id, { id: m.mentor.id, name: nameOf(m.mentor), role: "Mentor" });
    for (const c of coordinators)
      if (!out.has(c.id)) out.set(c.id, { id: c.id, name: nameOf(c), role: "Coordinator" });
    return [...out.values()];
  }

  /** Mentors only see their own students' conversations; coordinators and admins their centres'. */
  private async staffWhere(user: RequestUser): Promise<Prisma.FamilyThreadWhereInput> {
    const runsCentre = user.roles.some((r) => r === "COORDINATOR" || r === "ADMINISTRATOR");
    if (runsCentre) return {};
    return { studentId: { in: await this.mentorStudentIds(user.id) } };
  }

  // ------------------------------------------------------------- views

  private async summaries(
    rows: SummaryRow[],
    viewerId: string,
    asParent: boolean,
  ): Promise<FamilyThreadSummary[]> {
    const reads = await this.prisma.familyThreadRead.findMany({
      where: { userId: viewerId, threadId: { in: rows.map((r) => r.id) } },
    });
    const readAt = new Map(reads.map((r) => [r.threadId, r.lastReadAt.getTime()]));
    return rows.map((r) => {
      const last = r.messages[0];
      // New for a parent when the centre wrote last; for staff when the parent did.
      const fromOtherSide = asParent
        ? !!r.lastAuthorId && r.lastAuthorId !== r.parentId
        : r.lastAuthorId === r.parentId;
      return {
        id: r.id,
        subject: r.subject,
        status: r.status as FamilyThreadStatus,
        student: { id: r.student.id, name: nameOf(r.student) },
        parent: { id: r.parent.id, name: nameOf(r.parent) },
        instituteName: r.institute.name,
        lastMessageAt: r.lastMessageAt.toISOString(),
        preview: last ? preview(last.body) : "",
        lastAuthorName: last ? nameOf(last.author) : null,
        unread: fromOtherSide && (readAt.get(r.id) ?? 0) < r.lastMessageAt.getTime(),
        messageCount: r._count.messages,
      };
    });
  }

  private async view(
    threadId: string,
    viewerId: string,
    asParent: boolean,
  ): Promise<FamilyThreadView> {
    const row = await this.prisma.familyThread.findFirst({
      where: { id: threadId },
      include: SUMMARY_INCLUDE,
    });
    if (!row) throw new NotFoundException("Conversation not found");
    const [messages, centreSide] = await Promise.all([
      this.prisma.familyMessage.findMany({
        where: { threadId },
        orderBy: { createdAt: "asc" },
        include: {
          author: {
            select: { ...PERSON.select, roles: { select: { role: { select: { name: true } } } } },
          },
        },
      }),
      this.centreSide(row.studentId, row.instituteId),
    ]);
    // Reading it marks it read.
    await this.prisma.familyThreadRead.upsert({
      where: { threadId_userId: { threadId, userId: viewerId } },
      create: { threadId, userId: viewerId },
      update: { lastReadAt: new Date() },
    });
    const [summary] = await this.summaries([row], viewerId, asParent);
    return {
      ...summary!,
      unread: false,
      messages: messages.map((m): FamilyMessageView => {
        const isParent = m.authorId === row.parentId;
        const role = isParent
          ? null
          : m.author.roles.some((r) => r.role.name === "MENTOR")
            ? "Mentor"
            : m.author.roles.some((r) => r.role.name === "COORDINATOR")
              ? "Coordinator"
              : "Centre";
        return {
          id: m.id,
          body: m.body,
          createdAt: m.createdAt.toISOString(),
          author: { id: m.author.id, name: nameOf(m.author), isParent, role },
          mine: m.authorId === viewerId,
        };
      }),
      centreSide,
    };
  }

  private async post(threadId: string, authorId: string, body: string, reopen: boolean) {
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.familyMessage.create({ data: { threadId, authorId, body, createdAt: now } }),
      this.prisma.familyThread.update({
        where: { id: threadId },
        data: {
          lastMessageAt: now,
          lastAuthorId: authorId,
          ...(reopen ? { status: "OPEN", closedAt: null } : {}),
        },
      }),
      this.prisma.familyThreadRead.upsert({
        where: { threadId_userId: { threadId, userId: authorId } },
        create: { threadId, userId: authorId, lastReadAt: now },
        update: { lastReadAt: now },
      }),
    ]);
  }

  // ------------------------------------------------------------- parents

  async parentInbox(parentId: string, childId: string): Promise<FamilyInbox> {
    const rows = await this.prisma.familyThread.findMany({
      where: { parentId, studentId: childId },
      include: SUMMARY_INCLUDE,
      orderBy: { lastMessageAt: "desc" },
    });
    const threads = await this.summaries(rows, parentId, true);
    return { threads, unread: threads.filter((t) => t.unread).length };
  }

  async start(
    parentId: string,
    childId: string,
    input: { subject: string; body: string },
  ): Promise<FamilyThreadView> {
    const subject = clean(input.subject, "subject", 3, 120);
    const body = clean(input.body, "message", 1, 4000);
    const child = await this.prisma.user.findFirst({
      where: { id: childId },
      select: { id: true, instituteId: true, firstName: true, email: true },
    });
    if (!child) throw new NotFoundException("Child not found");
    if (!child.instituteId)
      throw new BadRequestException(
        "Your child isn't at a centre yet, so there's no one to write to",
      );
    const recent = await this.prisma.familyThread.count({
      where: { parentId, createdAt: { gte: new Date(Date.now() - DAY) } },
    });
    if (recent >= DAILY_LIMIT)
      throw new HttpException(
        "That's a lot of new conversations today. Please reply in an existing one.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    const thread = await this.prisma.familyThread.create({
      data: { instituteId: child.instituteId, studentId: childId, parentId, subject },
      select: { id: true },
    });
    await this.post(thread.id, parentId, body, false);
    await this.tellCentre(thread.id, child, subject, body, "new");
    return this.view(thread.id, parentId, true);
  }

  async parentThread(
    parentId: string,
    childId: string,
    threadId: string,
  ): Promise<FamilyThreadView> {
    await this.mustBeParents(parentId, childId, threadId);
    return this.view(threadId, parentId, true);
  }

  async parentReply(
    parentId: string,
    childId: string,
    threadId: string,
    text: string,
  ): Promise<FamilyThreadView> {
    const body = clean(text, "message", 1, 4000);
    const thread = await this.mustBeParents(parentId, childId, threadId);
    await this.post(threadId, parentId, body, true);
    const child = await this.prisma.user.findFirstOrThrow({
      where: { id: childId },
      select: { firstName: true, email: true },
    });
    await this.tellCentre(threadId, child, thread.subject, body, "reply");
    return this.view(threadId, parentId, true);
  }

  private async mustBeParents(parentId: string, childId: string, threadId: string) {
    const thread = await this.prisma.familyThread.findFirst({
      where: { id: threadId, parentId, studentId: childId },
      select: { id: true, subject: true },
    });
    if (!thread) throw new NotFoundException("Conversation not found");
    return thread;
  }

  private async tellCentre(
    threadId: string,
    child: { firstName: string | null; email: string },
    subject: string,
    body: string,
    kind: "new" | "reply",
  ) {
    const thread = await this.prisma.familyThread.findFirstOrThrow({
      where: { id: threadId },
      select: { studentId: true, instituteId: true, parent: PERSON },
    });
    const who = nameOf(thread.parent);
    for (const person of await this.centreSide(thread.studentId, thread.instituteId)) {
      await this.notifications.enqueue({
        userId: person.id,
        eventType: "family.message",
        category: "family",
        title:
          kind === "new"
            ? `${who} wrote about ${firstName(child)}`
            : `${who} replied about ${firstName(child)}`,
        body: `${subject}: ${preview(body)}`,
        data: { threadId, link: `/family-messages/${threadId}` },
        channels: ["EMAIL"],
      });
    }
  }

  // ------------------------------------------------------------- staff

  async staffInbox(user: RequestUser, status: string): Promise<FamilyInbox> {
    const where: Prisma.FamilyThreadWhereInput = {
      ...(await this.staffWhere(user)),
      ...(status === "OPEN" || status === "CLOSED" ? { status } : {}),
    };
    const rows = await this.prisma.familyThread.findMany({
      where,
      include: SUMMARY_INCLUDE,
      orderBy: { lastMessageAt: "desc" },
      take: 200,
    });
    const threads = await this.summaries(rows, user.id, false);
    return { threads, unread: threads.filter((t) => t.unread).length };
  }

  private async mustSee(user: RequestUser, threadId: string) {
    const thread = await this.prisma.familyThread.findFirst({
      where: { id: threadId, ...(await this.staffWhere(user)) },
      select: { id: true, parentId: true, studentId: true, subject: true, status: true },
    });
    if (!thread) throw new NotFoundException("Conversation not found");
    return thread;
  }

  async staffThread(user: RequestUser, threadId: string): Promise<FamilyThreadView> {
    await this.mustSee(user, threadId);
    return this.view(threadId, user.id, false);
  }

  async staffReply(user: RequestUser, threadId: string, text: string): Promise<FamilyThreadView> {
    const body = clean(text, "reply", 1, 4000);
    const thread = await this.mustSee(user, threadId);
    await this.post(threadId, user.id, body, false);
    const [me, child] = await Promise.all([
      this.prisma.user.findFirstOrThrow({ where: { id: user.id }, ...PERSON }),
      this.prisma.user.findFirstOrThrow({
        where: { id: thread.studentId },
        select: { firstName: true, email: true },
      }),
    ]);
    // `childId` marks it as a parent's alert, so it can also go by text (ADR-0032).
    await this.notifications.enqueue({
      userId: thread.parentId,
      eventType: "family.reply",
      category: "family",
      title: `${firstName(child)}: reply from ${nameOf(me)}`,
      body: preview(body),
      data: {
        threadId,
        childId: thread.studentId,
        link: `/parent/${thread.studentId}?tab=messages&thread=${threadId}`,
      },
      channels: ["EMAIL"],
    });
    return this.view(threadId, user.id, false);
  }

  async setStatus(user: RequestUser, threadId: string, open: boolean): Promise<FamilyThreadView> {
    await this.mustSee(user, threadId);
    await this.prisma.familyThread.update({
      where: { id: threadId },
      data: open ? { status: "OPEN", closedAt: null } : { status: "CLOSED", closedAt: new Date() },
    });
    return this.view(threadId, user.id, false);
  }
}
