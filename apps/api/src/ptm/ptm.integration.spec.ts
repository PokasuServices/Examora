import { randomUUID } from "node:crypto";
import { runAsSystem, runWithTenant } from "@examora/tenancy";
import type { PtmEventInput, RoleName } from "@examora/types";
import type { AuditService } from "../audit/audit.service";
import type { GuardiansService } from "../guardians/guardians.service";
import { CentreContext } from "../centre/centre-context";
import type { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { TenancyService } from "../tenancy/tenancy.service";
import { PtmBookingsService } from "./ptm-bookings.service";
import { PtmEventsService } from "./ptm-events.service";
import { addDaysIso, slotTimes, todayIndia } from "./ptm.util";

describe("parent–teacher meetings (integration)", () => {
  const prisma = new PrismaService();
  const tenancy = new TenancyService(prisma);
  const sent: { userId: string; eventType: string }[] = [];
  const notifications = {
    enqueue: async (n: { userId: string; eventType: string }) => {
      sent.push(n);
    },
  } as unknown as NotificationsService;
  const audit = { record: async () => undefined } as unknown as AuditService;
  const guardians = { tell: async () => 0 } as unknown as GuardiansService;
  const ctx = new CentreContext(prisma, tenancy, notifications);
  const events = new PtmEventsService(prisma, ctx, notifications, audit, guardians);
  const bookings = new PtmBookingsService(prisma, events, notifications, audit, guardians);

  const tag = `ptm-spec-${Date.now()}`;
  const clientId = randomUUID();
  const pune = randomUUID();
  const nashik = randomUUID();
  const ids: Record<string, string> = {};
  let roleIds: Map<string, string>;
  const day = addDaysIso(todayIndia(), 3);

  const asCentre = <T>(centre: string, fn: () => Promise<T>) => runWithTenant(clientId, centre, fn);
  const asStudent = asCentre;
  const person = (key: string, role: RoleName, instituteId: string | null) =>
    runWithTenant(clientId, null, async () => {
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
  const input = (over: Partial<PtmEventInput> = {}): PtmEventInput => ({
    title: "Term 1 PTM",
    date: day,
    startTime: "16:00",
    endTime: "17:00",
    slotMinutes: 15,
    mode: "OFFLINE",
    location: "Pune centre",
    cohortIds: [ids.batch!],
    hosts: [{ userId: ids.mentorA!, room: "Room 1" }, { userId: ids.mentorB! }],
    ...over,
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
    await person("coord", "COORDINATOR", pune);
    await person("mentorA", "MENTOR", pune);
    await person("mentorB", "MENTOR", pune);
    await person("nashikMentor", "MENTOR", nashik);
    await person("s1", "STUDENT", pune);
    await person("s2", "STUDENT", pune);
    await person("outsider", "STUDENT", pune);
    await runWithTenant(clientId, null, async () => {
      ids.batch = (
        await prisma.cohort.create({ data: { name: `${tag} batch`, instituteId: pune } })
      ).id;
      ids.nashikBatch = (
        await prisma.cohort.create({ data: { name: `${tag} nashik`, instituteId: nashik } })
      ).id;
      await prisma.cohortMember.createMany({
        data: [
          { cohortId: ids.batch!, userId: ids.s1! },
          { cohortId: ids.batch!, userId: ids.s2! },
        ],
      });
      await prisma.cohortMentor.create({ data: { cohortId: ids.batch!, mentorId: ids.mentorA! } });
    });
  });

  afterAll(async () => {
    await runAsSystem(async () => {
      await prisma.ptmEvent.deleteMany({ where: { clientId } });
      await prisma.cohort.deleteMany({ where: { clientId } });
      await prisma.user.deleteMany({ where: { clientId } });
    });
    await prisma.institute.deleteMany({ where: { clientId } });
    await prisma.client.delete({ where: { id: clientId } });
    await prisma.$disconnect();
  });

  it("cuts the hours into slots in India time", () => {
    const t = slotTimes("2026-12-05", "16:00", "17:00", 15);
    expect(t).toHaveLength(4);
    expect(t[0]!.startsAt.toISOString()).toBe("2026-12-05T10:30:00.000Z");
    expect(t[3]!.endsAt.toISOString()).toBe("2026-12-05T11:30:00.000Z");
  });

  it("sets up a PTM with slots for every host, only from this centre", async () => {
    await expect(
      asCentre(pune, () => events.create(ids.coord!, input({ cohortIds: [ids.nashikBatch!] }))),
    ).rejects.toThrow(/batches at this centre/);
    await expect(
      asCentre(pune, () =>
        events.create(ids.coord!, input({ hosts: [{ userId: ids.nashikMentor! }] })),
      ),
    ).rejects.toThrow(/mentors or coordinators of this centre/);
    const e = await asCentre(pune, () => events.create(ids.coord!, input()));
    ids.event = e.id;
    expect(e).toMatchObject({ status: "DRAFT", slotCount: 8, invited: 2, booked: 0 });
    expect(e.hosts[0]).toMatchObject({ name: "mentorA", batches: [`${tag} batch`], free: 4 });
    expect(e.hosts[0]!.slots.map((s) => s.time)).toEqual(["16:00", "16:15", "16:30", "16:45"]);
    expect(await asCentre(nashik, () => events.list())).toEqual([]);
  });

  it("invites the families when published, and only then can students book", async () => {
    const draft = await asStudent(pune, () => bookings.mine(ids.s1!));
    expect(draft.upcoming).toHaveLength(0);
    sent.length = 0;
    await asCentre(pune, () => events.publish(ids.coord!, ids.event!));
    expect(
      sent
        .filter((n) => n.eventType === "ptm.invited")
        .map((n) => n.userId)
        .sort(),
    ).toEqual([ids.s1, ids.s2].sort());
    expect(sent.filter((n) => n.eventType === "ptm.hosting")).toHaveLength(2);
    const mine = await asStudent(pune, () => bookings.mine(ids.s1!));
    expect(mine.upcoming).toHaveLength(1);
    expect(mine.upcoming[0]!.canBook).toBe(true);
    expect(mine.upcoming[0]!.hosts[0]!.free).toHaveLength(4);
  });

  it("books one slot per host and no two at the same time", async () => {
    const e = await asCentre(pune, () => events.get(ids.event!));
    const a = e.hosts.find((h) => h.name === "mentorA")!;
    const b = e.hosts.find((h) => h.name === "mentorB")!;
    ids.a0 = a.slots[0]!.id;
    ids.a1 = a.slots[1]!.id;
    ids.b0 = b.slots[0]!.id;
    ids.b1 = b.slots[1]!.id;
    sent.length = 0;
    await asStudent(pune, () =>
      bookings.bookMine(ids.s1!, ids.a0!, { attendees: "Mother", agenda: "Sketching" }),
    );
    expect(sent.some((n) => n.userId === ids.mentorA && n.eventType === "ptm.booked")).toBe(true);
    await expect(asStudent(pune, () => bookings.bookMine(ids.s1!, ids.a1!, {}))).rejects.toThrow(
      /Already booked with mentorA/,
    );
    await expect(asStudent(pune, () => bookings.bookMine(ids.s1!, ids.b0!, {}))).rejects.toThrow(
      /at that time/,
    );
    await expect(asStudent(pune, () => bookings.bookMine(ids.s2!, ids.a0!, {}))).rejects.toThrow(
      /just took this time/,
    );
    await expect(
      asStudent(pune, () => bookings.bookMine(ids.outsider!, ids.a1!, {})),
    ).rejects.toThrow(/isn't invited/);
    await asStudent(pune, () => bookings.bookMine(ids.s1!, ids.b1!, {}));
    const after = await asCentre(pune, () => events.get(ids.event!));
    expect(after).toMatchObject({ booked: 2, families: 1 });
    expect(after.notBooked.map((s) => s.id)).toEqual([ids.s2]);
  });

  it("lets the coordinator book for a family that called, and nudge the rest", async () => {
    sent.length = 0;
    const r = await asCentre(pune, () => events.remindUnbooked(ids.coord!, ids.event!));
    expect(r.sent).toBe(1);
    await asCentre(pune, () =>
      bookings.bookByStaff(ids.coord!, ids.a1!, ids.s2!, { attendees: "Father (phoned)" }),
    );
    expect(sent.some((n) => n.userId === ids.s2 && n.eventType === "ptm.booked_for_you")).toBe(
      true,
    );
    const e = await asCentre(pune, () => events.get(ids.event!));
    const slot = e.hosts.flatMap((h) => h.slots).find((s) => s.id === ids.a1)!;
    expect(slot.booking).toMatchObject({ attendees: "Father (phoned)", bySelf: false });
    expect(e.notBooked).toEqual([]);
  });

  it("guards the day once families have booked", async () => {
    await expect(
      asCentre(pune, () => events.update(ids.coord!, ids.event!, input({ startTime: "15:00" }))),
    ).rejects.toThrow(/can't change now/);
    await expect(
      asCentre(pune, () =>
        events.update(ids.coord!, ids.event!, input({ hosts: [{ userId: ids.mentorB! }] })),
      ),
    ).rejects.toThrow(/mentorA already has bookings/);
    const e = await asCentre(pune, () =>
      events.update(
        ids.coord!,
        ids.event!,
        input({ hosts: [...input().hosts, { userId: ids.coord!, room: "Office" }] }),
      ),
    );
    expect(e.hostCount).toBe(3);
    expect(e.slotCount).toBe(12);
    await expect(
      asCentre(pune, () => events.setBlocked(ids.coord!, ids.a0!, true)),
    ).rejects.toThrow(/booked/);
    const free = e.hosts.find((h) => h.name === "coord")!.slots[3]!.id;
    await asCentre(pune, () => events.setBlocked(ids.coord!, free, true));
    await expect(asStudent(pune, () => bookings.bookMine(ids.s2!, free, {}))).rejects.toThrow(
      /isn't available/,
    );
  });

  it("lets the student cancel, and the host record the meeting once it has begun", async () => {
    await asStudent(pune, () => bookings.cancelMine(ids.s1!, ids.b1!));
    await expect(
      asCentre(pune, () => bookings.record(ids.mentorA!, false, ids.a0!, { outcome: "ATTENDED" })),
    ).rejects.toThrow(/once the meeting has started/);
    await runAsSystem(() =>
      prisma.ptmSlot.update({
        where: { id: ids.a0! },
        data: { startsAt: new Date(Date.now() - 5 * 60_000) },
      }),
    );
    await expect(
      asCentre(pune, () => bookings.record(ids.mentorB!, false, ids.a0!, { outcome: "ATTENDED" })),
    ).rejects.toThrow(/Only the person who met/);
    sent.length = 0;
    await asCentre(pune, () =>
      bookings.record(ids.mentorA!, false, ids.a0!, {
        outcome: "ATTENDED",
        notes: "Practise perspective daily.",
        notesShared: true,
      }),
    );
    expect(sent.some((n) => n.userId === ids.s1 && n.eventType === "ptm.notes_shared")).toBe(true);
    const list = await asCentre(pune, () => bookings.meetings(ids.mentorA!, "upcoming"));
    expect(list.map((m) => [m.student.name, m.outcome])).toEqual([
      ["s1", "ATTENDED"],
      ["s2", null],
    ]);
    expect(list[0]!.room).toBe("Room 1");
  });

  it("reminds the evening before, once", async () => {
    const t = await asCentre(pune, () =>
      events.create(
        ids.coord!,
        input({ title: "Tomorrow PTM", date: addDaysIso(todayIndia(), 1) }),
      ),
    );
    await asCentre(pune, () => events.publish(ids.coord!, t.id));
    const slot = t.hosts[0]!.slots[2]!.id;
    await asStudent(pune, () => bookings.bookMine(ids.s2!, slot, {}));
    sent.length = 0;
    const n = await runWithTenant(clientId, null, () => bookings.remindTomorrow());
    expect(n).toBe(2); // the family and their host
    expect(await runWithTenant(clientId, null, () => bookings.remindTomorrow())).toBe(0);
  });

  it("tells booked families and hosts when a published PTM is cancelled", async () => {
    sent.length = 0;
    const e = await asCentre(pune, () => events.cancel(ids.coord!, ids.event!, "Centre closed"));
    expect(e.status).toBe("CANCELLED");
    const told = new Set(sent.filter((n) => n.eventType === "ptm.cancelled").map((n) => n.userId));
    expect(told).toEqual(new Set([ids.s1, ids.s2, ids.mentorA, ids.mentorB, ids.coord]));
    const mine = await asStudent(pune, () => bookings.mine(ids.s1!));
    expect(mine.upcoming.map((u) => u.event.id)).not.toContain(ids.event);
  });
});
