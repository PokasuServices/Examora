import { randomUUID } from "node:crypto";
import { runAsSystem, runWithTenant } from "@examora/tenancy";
import type { RoleName } from "@examora/types";
import type { AuditService } from "../audit/audit.service";
import type { GuardiansService } from "../guardians/guardians.service";
import type { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { LicenceService } from "../tenancy/licence.service";
import { TenancyService } from "../tenancy/tenancy.service";
import { UsersService } from "../users/users.service";
import { addDays, todayIndia } from "../fees/fees.util";
import { AdmissionsService } from "./admissions.service";
import { CentreContext } from "./centre-context";
import { classesBetween, LeaveService } from "./leave.service";
import { NoticesService } from "./notices.service";

describe("coordinator tools (integration)", () => {
  const prisma = new PrismaService();
  const tenancy = new TenancyService(prisma);
  const licences = new LicenceService(prisma);
  const sent: { userId: string; title: string }[] = [];
  const notifications = {
    enqueue: async (n: { userId: string; title: string }) => {
      sent.push(n);
    },
  } as unknown as NotificationsService;
  const audit = { record: async () => undefined } as unknown as AuditService;
  const guardians = { tell: async () => 0 } as unknown as GuardiansService;
  const ctx = new CentreContext(prisma, tenancy, notifications);
  const admissions = new AdmissionsService(
    prisma,
    ctx,
    new UsersService(prisma, tenancy, licences),
    audit,
  );
  const leave = new LeaveService(prisma, ctx, notifications, audit, guardians);
  const notices = new NoticesService(prisma, ctx, notifications, audit, guardians);

  const tag = `centre-spec-${Date.now()}`;
  // Leave may start at most two weeks back, so the missed class and the leave
  // are dated from today rather than fixed days that age out.
  const missedDay = addDays(todayIndia(), -3);
  const nextDay = addDays(todayIndia(), -2);
  const clientId = randomUUID();
  const pune = randomUUID();
  const nashik = randomUUID();
  const ids: Record<string, string> = {};
  let roleIds: Map<string, string>;

  const asClient = <T>(fn: () => Promise<T>) => runWithTenant(clientId, null, fn);
  const asCentre = <T>(centre: string, fn: () => Promise<T>) => runWithTenant(clientId, centre, fn);
  const person = (key: string, role: RoleName, instituteId: string | null) =>
    asClient(async () => {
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

  beforeAll(async () => {
    roleIds = new Map((await prisma.role.findMany()).map((r) => [r.name, r.id]));
    await prisma.client.create({ data: { id: clientId, name: tag, slug: tag } });
    await prisma.institute.createMany({
      data: [
        { id: pune, clientId, name: "Pune", code: "pune", isMain: true },
        { id: nashik, clientId, name: "Nashik", code: "nashik" },
      ],
    });
    await person("coordPune", "COORDINATOR", pune);
    await person("coordNashik", "COORDINATOR", nashik);
    await person("student", "STUDENT", pune);
    await person("other", "STUDENT", pune);
    await asClient(async () => {
      ids.batch = (
        await prisma.cohort.create({
          data: {
            name: `${tag} batch`,
            instituteId: pune,
            schedule: [
              { day: 1, start: "10:00", end: "11:00" },
              { day: 3, start: "10:00", end: "11:00" },
            ],
          },
        })
      ).id;
      await prisma.cohortMember.createMany({
        data: [
          { cohortId: ids.batch!, userId: ids.student! },
          { cohortId: ids.batch!, userId: ids.other! },
        ],
      });
      // A class a few days ago that the student missed.
      ids.session = (
        await prisma.classSession.create({
          data: {
            cohortId: ids.batch!,
            date: new Date(`${missedDay}T00:00:00Z`),
            start: "10:00",
            end: "11:00",
          },
        })
      ).id;
      await prisma.attendanceRecord.create({
        data: { sessionId: ids.session!, userId: ids.student!, status: "ABSENT" },
      });
    });
  });

  afterAll(async () => {
    await runAsSystem(async () => {
      await prisma.centreNotice.deleteMany({ where: { clientId } });
      await prisma.leaveRequest.deleteMany({ where: { clientId } });
      await prisma.admissionEnquiry.deleteMany({ where: { clientId } });
      await prisma.cohort.deleteMany({ where: { clientId } });
      await prisma.user.deleteMany({ where: { clientId } });
    });
    await prisma.institute.deleteMany({ where: { clientId } });
    await prisma.client.delete({ where: { id: clientId } });
    await prisma.$disconnect();
  });

  it("counts the classes a timetable has in a date range", () => {
    // Mon 23 – Sun 29 Nov 2026: one Monday and one Wednesday class.
    const schedule = [
      { day: 1, start: "10:00", end: "11:00" },
      { day: 3, start: "10:00", end: "11:00" },
    ];
    expect(
      classesBetween(
        [schedule],
        new Date("2026-11-23T00:00:00Z"),
        new Date("2026-11-29T00:00:00Z"),
      ),
    ).toBe(2);
  });

  it("files a website enquiry with the chosen centre and tells its coordinator", async () => {
    sent.length = 0;
    await asClient(() =>
      admissions.publicCreate({
        name: "Rhea Desai",
        phone: "+91 98220 11201",
        instituteId: nashik,
      }),
    );
    expect(sent.map((s) => s.userId)).toContain(ids.coordNashik);
    expect(sent.map((s) => s.userId)).not.toContain(ids.coordPune);
    // Each coordinator sees only their centre's enquiries.
    const nashikSees = await asCentre(nashik, () => admissions.list({}));
    const puneSees = await asCentre(pune, () => admissions.list({}));
    expect(nashikSees.map((e) => e.name)).toEqual(["Rhea Desai"]);
    expect(puneSees).toHaveLength(0);
  });

  it("admits an enquiry: a student account in the centre, in the batch", async () => {
    const e = await asCentre(pune, () =>
      admissions.create("actor", {
        name: "Kabir Sawant",
        phone: "+91 98220 11202",
        examYear: 2027,
      }),
    );
    expect(e.instituteId).toBe(pune);
    const res = await asCentre(pune, () =>
      admissions.admit("actor", e.id, {
        email: `${tag}-kabir@example.test`,
        password: "a-long-password-123",
        cohortId: ids.batch,
      }),
    );
    expect(res).toMatchObject({ created: true, batch: `${tag} batch` });
    expect(res.enquiry.status).toBe("ADMITTED");
    const kabir = await runAsSystem(() =>
      prisma.user.findUnique({
        where: { email: `${tag}-kabir@example.test` },
        include: { cohortMemberships: true },
      }),
    );
    expect(kabir).toMatchObject({ instituteId: pune, status: "ACTIVE", examYear: 2027 });
    expect(kabir?.cohortMemberships.map((m) => m.cohortId)).toEqual([ids.batch]);
  });

  it("approving leave excuses absences in those days; nobody decides their own", async () => {
    const l = await asCentre(pune, () =>
      leave.apply(ids.student!, {
        type: "SICK",
        fromDate: missedDay,
        toDate: nextDay,
        reason: "Fever",
      }),
    );
    expect(l.status).toBe("PENDING");
    await expect(
      asCentre(pune, () =>
        leave.apply(ids.student!, {
          type: "OTHER",
          fromDate: nextDay,
          toDate: nextDay,
          reason: "Again",
        }),
      ),
    ).rejects.toThrow(/already asked/);
    await expect(asCentre(pune, () => leave.decide(ids.student!, l.id, true))).rejects.toThrow(
      /Someone else/,
    );
    // Nashik's coordinator can't even see it.
    await expect(
      asCentre(nashik, () => leave.decide(ids.coordNashik!, l.id, true)),
    ).rejects.toThrow(/not found/);
    const approved = await asCentre(pune, () =>
      leave.decide(ids.coordPune!, l.id, true, "Get well"),
    );
    expect(approved.status).toBe("APPROVED");
    const record = await runAsSystem(() =>
      prisma.attendanceRecord.findUnique({
        where: { sessionId_userId: { sessionId: ids.session!, userId: ids.student! } },
      }),
    );
    expect(record?.status).toBe("EXCUSED");
  });

  it("keeps one centre's classes, marks and members out of another's sight", async () => {
    const seen = (centre: string) =>
      asCentre(centre, async () => ({
        sessions: await prisma.classSession.count({ where: { cohortId: ids.batch } }),
        marks: await prisma.attendanceRecord.count({ where: { sessionId: ids.session } }),
        members: await prisma.cohortMember.count({ where: { cohortId: ids.batch } }),
      }));
    expect(await seen(pune)).toEqual({ sessions: 1, marks: 1, members: 3 });
    expect(await seen(nashik)).toEqual({ sessions: 0, marks: 0, members: 0 });
  });

  it("sends a notice to a batch, and keeps it in the history", async () => {
    sent.length = 0;
    const n = await asCentre(pune, () =>
      notices.send(ids.coordPune!, {
        title: "Mock test on Sunday",
        body: "Bring an A3 sheet.",
        audience: { kind: "batches", cohortIds: [ids.batch!] },
      }),
    );
    // The two original members and the newly admitted student.
    expect(n.recipientCount).toBe(3);
    expect(new Set(sent.map((s) => s.userId)).size).toBe(3);
    const history = await asCentre(pune, () => notices.history());
    expect(history.map((h) => h.title)).toContain("Mock test on Sunday");
    expect(await asCentre(nashik, () => notices.history())).toHaveLength(0);
  });
});
