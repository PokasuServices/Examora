import { randomUUID } from "node:crypto";
import { runAsSystem, runWithTenant } from "@examora/tenancy";
import type { AttentionView, FeeOverview, RoleName } from "@examora/types";
import type { RequestUser } from "../auth/types/request-user";
import type { LeaveService } from "../centre/leave.service";
import type { FeeAccountsService } from "../fees/fee-accounts.service";
import type { FeePaymentsService } from "../fees/fee-payments.service";
import { PermissionsService } from "../permissions/permissions.service";
import { PrismaService } from "../prisma/prisma.service";
import { LicenceService } from "../tenancy/licence.service";
import { HomeService } from "./home.service";

const DAY = 86_400_000;

describe("home attention (integration)", () => {
  const prisma = new PrismaService();
  const licences = new LicenceService(prisma);
  const overview = { overdue: 0, overdueAccounts: 0, dueNext7Days: 0 } as FeeOverview;
  const feePayments = { overview: async () => overview } as unknown as FeePaymentsService;
  const feeAccounts = { mine: async () => ({ accounts: [] }) } as unknown as FeeAccountsService;
  const leave = {
    pendingCount: () => prisma.leaveRequest.count({ where: { status: "PENDING" } }),
  } as unknown as LeaveService;
  const home = new HomeService(
    prisma,
    new PermissionsService(prisma),
    licences,
    feePayments,
    feeAccounts,
    leave,
  );

  const tag = `home-spec-${Date.now()}`;
  const clientId = randomUUID();
  const centre = randomUUID();
  const ids: Record<string, string> = {};
  const roles: Record<string, RoleName[]> = {};
  let roleIds: Map<string, string>;

  const asClient = <T>(fn: () => Promise<T>) => runWithTenant(clientId, null, fn);
  const person = (key: string, role: RoleName, instituteId: string | null = centre) =>
    asClient(async () => {
      roles[key] = [role];
      ids[key] = (
        await prisma.user.create({
          data: {
            email: `${tag}-${key}@example.test`,
            firstName: key,
            instituteId,
            status: "ACTIVE",
            roles: { create: { roleId: roleIds.get(role)! } },
          },
        })
      ).id;
    });
  const user = (key: string): RequestUser => ({
    id: ids[key]!,
    email: `${tag}-${key}@example.test`,
    roles: roles[key]!,
    clientId,
    instituteId: key === "admin" ? null : centre,
  });
  const attention = (key: string): Promise<AttentionView> =>
    runWithTenant(clientId, user(key).instituteId, () => home.attention(user(key)));
  const keys = (v: AttentionView) => v.items.map((i) => i.key);

  beforeAll(async () => {
    roleIds = new Map((await prisma.role.findMany()).map((r) => [r.name, r.id]));
    await prisma.client.create({
      data: {
        id: clientId,
        name: tag,
        slug: tag,
        extraModules: ["fees", "parents", "assignments"],
        maxStudentsPerInstitute: 2,
        licenceEndsAt: new Date(Date.now() + 10 * DAY),
      },
    });
    await prisma.institute.create({
      data: { id: centre, clientId, name: "Pune", code: "pune", isMain: true },
    });
    await person("admin", "ADMINISTRATOR", null);
    await person("mentor", "MENTOR");
    await person("student", "STUDENT");
    await person("classmate", "STUDENT");
    await person("parent", "GUARDIAN");

    await asClient(async () => {
      ids.batch = (
        await prisma.cohort.create({ data: { name: `${tag} batch`, instituteId: centre } })
      ).id;
      await prisma.cohortMember.createMany({
        data: [
          { cohortId: ids.batch!, userId: ids.student! },
          { cohortId: ids.batch!, userId: ids.classmate! },
        ],
      });
      // Three days ago, never marked.
      const today = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
      await prisma.classSession.create({
        data: {
          cohortId: ids.batch!,
          date: new Date(today.getTime() - 3 * DAY),
          start: "10:00",
          end: "11:00",
        },
      });
      await prisma.leaveRequest.create({
        data: {
          userId: ids.student!,
          instituteId: centre,
          fromDate: new Date(today.getTime() + 2 * DAY),
          toDate: new Date(today.getTime() + 2 * DAY),
          reason: "Family function",
        },
      });
      await prisma.deletionRequest.create({
        data: {
          targetType: "QUESTION",
          targetId: randomUUID(),
          targetLabel: "Old question",
          reason: "Duplicate",
          requestedById: ids.mentor!,
        },
      });
      await prisma.familyThread.create({
        data: {
          instituteId: centre,
          studentId: ids.student!,
          parentId: ids.parent!,
          subject: "Missed class",
          lastAuthorId: ids.parent!,
        },
      });
      await prisma.assignment.create({
        data: {
          title: `${tag} still life`,
          slug: `${tag}-still-life`,
          brief: "Draw it",
          fileRules: {},
          marksTotal: 10,
          status: "PUBLISHED",
          publishedAt: new Date(),
          deadline: new Date(Date.now() + 2 * DAY),
        },
      });
    });
  });

  afterAll(async () => {
    await runAsSystem(async () => {
      await prisma.assignment.deleteMany({ where: { clientId } });
      await prisma.familyThread.deleteMany({ where: { clientId } });
      await prisma.deletionRequest.deleteMany({ where: { clientId } });
      await prisma.leaveRequest.deleteMany({ where: { clientId } });
      await prisma.cohort.deleteMany({ where: { clientId } });
      await prisma.user.deleteMany({ where: { clientId } });
    });
    await prisma.institute.deleteMany({ where: { clientId } });
    await prisma.client.delete({ where: { id: clientId } });
    await prisma.$disconnect();
  });

  it("gives an admin what is waiting across modules, most urgent first", async () => {
    const v = await attention("admin");
    expect(keys(v)).toEqual(
      expect.arrayContaining([
        "attendance.unmarked",
        "leave.pending",
        "deletions.pending",
        "family.waiting",
        "licence.ending",
        "licence.nearly-full",
      ]),
    );
    expect(v.items[0]?.tone).toBe("URGENT");
    const tones = v.items.map((i) => i.tone);
    expect(tones.indexOf("WAITING")).toBeGreaterThan(tones.lastIndexOf("URGENT"));
    // Nothing overdue: no fee card, and nothing with a zero count.
    expect(keys(v)).not.toContain("fees.overdue");
    expect(v.items.every((i) => i.count > 0)).toBe(true);
    expect(v.items.find((i) => i.key === "licence.ending")).toMatchObject({
      tone: "WAITING",
      href: "/organisation",
    });
  });

  it("shows fees overdue as money, only while the client has the fees module", async () => {
    overview.overdue = 48_500;
    overview.overdueAccounts = 12;
    expect((await attention("admin")).items.find((i) => i.key === "fees.overdue")).toMatchObject({
      tone: "URGENT",
      amount: 48_500,
      count: 12,
      href: "/fees/dues",
    });
    await prisma.client.update({
      where: { id: clientId },
      data: { extraModules: ["assignments"] },
    });
    licences.invalidate(clientId);
    const v = await attention("admin");
    expect(keys(v)).not.toContain("fees.overdue");
    expect(keys(v)).not.toContain("family.waiting");
    await prisma.client.update({
      where: { id: clientId },
      data: { extraModules: ["fees", "parents", "assignments"] },
    });
    licences.invalidate(clientId);
    overview.overdue = 0;
    overview.overdueAccounts = 0;
  });

  it("gives a mentor only their own students' family messages, and no admin queues", async () => {
    expect(keys(await attention("mentor"))).toEqual([]);
    await asClient(() =>
      prisma.cohortMentor.create({
        data: { cohortId: ids.batch!, mentorId: ids.mentor!, role: "PRIMARY" },
      }),
    );
    expect(keys(await attention("mentor"))).toEqual(["family.waiting"]);
  });

  it("gives a student today's quiz and the assignment due soon", async () => {
    const v = await attention("student");
    expect(keys(v)).toEqual(["assignments.due", "daily-quiz.today"]);
    const due = v.items.find((i) => i.key === "assignments.due")!;
    expect(due.href).toMatch(/^\/assignments\/[0-9a-f-]{36}$/);
    expect(due.detail).toContain("still life");
  });

  it("gives a parent nothing here: their alerts come from the parent home", async () => {
    expect(keys(await attention("parent"))).toEqual([]);
  });
});
