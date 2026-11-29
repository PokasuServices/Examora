import { randomUUID } from "node:crypto";
import { runAsSystem, runWithTenant } from "@examora/tenancy";
import type { RoleName } from "@examora/types";
import type { AuditService } from "../audit/audit.service";
import { CentreContext } from "../centre/centre-context";
import { LeaveService } from "../centre/leave.service";
import { FeeAccountsService } from "../fees/fee-accounts.service";
import { FeeConfigService } from "../fees/fee-config.service";
import { GuardiansService } from "../guardians/guardians.service";
import type { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { PtmBookingsService } from "../ptm/ptm-bookings.service";
import { PtmEventsService } from "../ptm/ptm-events.service";
import { LicenceService } from "../tenancy/licence.service";
import { TenancyService } from "../tenancy/tenancy.service";
import { UsersService } from "../users/users.service";
import { ParentLinksService } from "./parent-links.service";
import { ParentPortalService } from "./parent-portal.service";

const todayIso = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const plusDays = (n: number) =>
  new Date(new Date(`${todayIso()}T00:00:00Z`).getTime() + n * 86_400_000)
    .toISOString()
    .slice(0, 10);

describe("parents (integration)", () => {
  const prisma = new PrismaService();
  const tenancy = new TenancyService(prisma);
  const licences = new LicenceService(prisma);
  const sent: { userId: string; eventType: string; title: string }[] = [];
  const notifications = {
    enqueue: async (n: { userId: string; eventType: string; title: string }) => {
      sent.push(n);
    },
  } as unknown as NotificationsService;
  const audit = { record: async () => undefined } as unknown as AuditService;
  const ctx = new CentreContext(prisma, tenancy, notifications);
  const guardians = new GuardiansService(prisma, notifications, licences);
  const links = new ParentLinksService(prisma, new UsersService(prisma, tenancy, licences), audit);
  const config = new FeeConfigService(prisma, ctx, audit);
  const fees = new FeeAccountsService(prisma, ctx, config, audit);
  const portal = new ParentPortalService(prisma, guardians, licences, fees);
  const leave = new LeaveService(prisma, ctx, notifications, audit, guardians);
  const events = new PtmEventsService(prisma, ctx, notifications, audit, guardians);
  const ptm = new PtmBookingsService(prisma, events, notifications, audit, guardians);

  const tag = `parents-spec-${Date.now()}`;
  const clientId = randomUUID();
  const pune = randomUUID();
  const nashik = randomUUID();
  const ids: Record<string, string> = {};
  let roleIds: Map<string, string>;
  const asCentre = <T>(centre: string | null, fn: () => Promise<T>) =>
    runWithTenant(clientId, centre, fn);
  const person = (key: string, role: RoleName, instituteId: string | null) =>
    asCentre(null, async () => {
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
  const parentEmail = `${tag}-mother@example.test`;

  beforeAll(async () => {
    roleIds = new Map((await prisma.role.findMany()).map((r) => [r.name, r.id]));
    const plan = await prisma.plan.findFirst({
      where: { modules: { hasEvery: ["parents", "fees", "ptm"] } },
    });
    await prisma.client.create({
      data: { id: clientId, name: tag, slug: tag, planId: plan?.id ?? null },
    });
    await prisma.institute.createMany({
      data: [
        { id: pune, clientId, name: "Pune", code: "pune", isMain: true },
        { id: nashik, clientId, name: "Nashik", code: "nashik" },
      ],
    });
    await person("coord", "COORDINATOR", pune);
    await person("mentor", "MENTOR", pune);
    await person("kid1", "STUDENT", pune);
    await person("kid2", "STUDENT", pune);
    await person("other", "STUDENT", pune);
    await person("nashikKid", "STUDENT", nashik);
    await asCentre(null, async () => {
      ids.batch = (
        await prisma.cohort.create({ data: { name: `${tag} batch`, instituteId: pune } })
      ).id;
      await prisma.cohortMember.createMany({
        data: [
          { cohortId: ids.batch!, userId: ids.kid1! },
          { cohortId: ids.batch!, userId: ids.kid2! },
        ],
      });
    });
  });

  afterAll(async () => {
    await runAsSystem(async () => {
      await prisma.ptmEvent.deleteMany({ where: { clientId } });
      await prisma.leaveRequest.deleteMany({ where: { clientId } });
      await prisma.guardianLink.deleteMany({ where: { clientId } });
      await prisma.cohort.deleteMany({ where: { clientId } });
      await prisma.user.deleteMany({ where: { clientId } });
    });
    await prisma.institute.deleteMany({ where: { clientId } });
    await prisma.client.delete({ where: { id: clientId } });
    await prisma.$disconnect();
  });

  it("gives a student a parent login, and links the same parent to a second child", async () => {
    const first = await asCentre(pune, () =>
      links.add(ids.coord!, {
        studentId: ids.kid1!,
        email: parentEmail,
        firstName: "Meena",
        relation: "MOTHER",
        password: "a-strong-password-123",
      }),
    );
    expect(first.created).toBe(true);
    ids.parent = first.parentId;
    const parent = await runAsSystem(() =>
      prisma.user.findUniqueOrThrow({
        where: { id: first.parentId },
        select: {
          status: true,
          instituteId: true,
          roles: { select: { role: { select: { name: true } } } },
        },
      }),
    );
    expect(parent).toMatchObject({ status: "ACTIVE", instituteId: pune });
    expect(parent.roles.map((r) => r.role.name)).toEqual(["GUARDIAN"]);
    const second = await asCentre(pune, () =>
      links.add(ids.coord!, {
        studentId: ids.kid2!,
        email: parentEmail,
        firstName: "x",
        relation: "MOTHER",
      }),
    );
    expect(second).toEqual({ parentId: ids.parent, created: false });
    await expect(
      asCentre(pune, () =>
        links.add(ids.coord!, {
          studentId: ids.kid2!,
          email: parentEmail,
          firstName: "x",
          relation: "MOTHER",
        }),
      ),
    ).rejects.toThrow(/already linked/);
    await expect(
      asCentre(pune, () =>
        links.add(ids.coord!, {
          studentId: ids.kid1!,
          email: `${tag}-other@example.test`,
          firstName: "x",
          relation: "FATHER",
        }),
      ),
    ).rejects.toThrow(/not a parent/);
    const rows = await asCentre(pune, () => links.list(tag));
    const kid1 = rows.find((r) => r.student.id === ids.kid1)!;
    expect(kid1.parents[0]).toMatchObject({
      name: "Meena",
      relation: "MOTHER",
      otherChildren: ["kid2"],
    });
  });

  it("shows a parent only their own children", async () => {
    const home = await asCentre(pune, () => portal.home(ids.parent!));
    expect(home.children.map((c) => c.firstName).sort()).toEqual(["kid1", "kid2"]);
    expect(home.modules).toEqual({ fees: true, ptm: true });
    await expect(asCentre(pune, () => portal.child(ids.parent!, ids.other!))).rejects.toThrow(
      /Child not found/,
    );
    const kid = await asCentre(pune, () => portal.child(ids.parent!, ids.kid1!));
    expect(kid.batches).toEqual([`${tag} batch`]);
  });

  it("copies news about a child to their parents, named", async () => {
    sent.length = 0;
    const n = await asCentre(pune, () =>
      guardians.tell([ids.kid1!, ids.other!], {
        eventType: "attendance.absent",
        category: "attendance",
        title: "Absent from class",
        body: "x",
      }),
    );
    expect(n).toBe(1);
    expect(sent[0]).toMatchObject({ userId: ids.parent, title: "kid1: Absent from class" });
  });

  it("lets a parent ask for leave for their child; the coordinator sees who asked", async () => {
    sent.length = 0;
    const v = await asCentre(pune, () =>
      leave.apply(
        ids.kid1!,
        { type: "FAMILY", fromDate: plusDays(5), toDate: plusDays(6), reason: "Family wedding" },
        ids.parent!,
      ),
    );
    expect(v.requestedBy).toMatchObject({ id: ids.parent, name: "Meena" });
    expect(sent.some((n) => n.userId === ids.coord && n.eventType === "leave.requested")).toBe(
      true,
    );
    const home = await asCentre(pune, () => portal.home(ids.parent!));
    expect(home.children.find((c) => c.id === ids.kid1)!.pendingLeave).toBe(1);
  });

  it("lets a parent book a PTM slot for their child, and invites parents when a PTM opens", async () => {
    const e = await asCentre(pune, () =>
      events.create(ids.coord!, {
        title: "PTM",
        date: plusDays(4),
        startTime: "16:00",
        endTime: "16:30",
        slotMinutes: 15,
        mode: "OFFLINE",
        cohortIds: [ids.batch!],
        hosts: [{ userId: ids.mentor! }],
      }),
    );
    sent.length = 0;
    await asCentre(pune, () => events.publish(ids.coord!, e.id));
    expect(
      sent.filter((n) => n.userId === ids.parent && n.eventType === "ptm.invited"),
    ).toHaveLength(2);
    const before = await asCentre(pune, () => portal.home(ids.parent!));
    expect(before.children.every((c) => c.meetingsToBook === 1)).toBe(true);
    const slot = e.hosts[0]!.slots[0]!.id;
    const view = await asCentre(pune, () =>
      ptm.bookForChild(ids.parent!, ids.kid1!, slot, { attendees: "Mother" }),
    );
    expect(view.upcoming[0]!.hosts[0]!.mine?.time).toBe("16:00");
    const booked = await asCentre(pune, () => events.get(e.id));
    expect(booked.hosts[0]!.slots[0]!.booking).toMatchObject({
      bySelf: false,
      bookedBy: { id: ids.parent, name: "Meena" },
    });
    const after = await asCentre(pune, () => portal.home(ids.parent!));
    expect(after.children.find((c) => c.id === ids.kid1)!.nextMeeting).toMatchObject({
      time: "16:00",
    });
  });

  it("places a parent client-wide when their children are at different centres", async () => {
    await asCentre(null, () =>
      links.add(ids.coord!, {
        studentId: ids.nashikKid!,
        email: parentEmail,
        firstName: "x",
        relation: "MOTHER",
      }),
    );
    const p = await runAsSystem(() =>
      prisma.user.findUniqueOrThrow({ where: { id: ids.parent! }, select: { instituteId: true } }),
    );
    expect(p.instituteId).toBeNull();
    const rows = await asCentre(pune, () => links.list(tag));
    const link = rows.find((r) => r.student.id === ids.kid2)!.parents[0]!;
    await asCentre(pune, () => links.remove(ids.coord!, link.linkId));
    const home = await asCentre(null, () => portal.home(ids.parent!));
    expect(home.children.map((c) => c.firstName).sort()).toEqual(["kid1", "nashikKid"]);
  });
});
