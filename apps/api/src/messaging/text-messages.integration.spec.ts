import { randomUUID } from "node:crypto";
import type { ConfigService } from "@nestjs/config";
import type { ModuleRef } from "@nestjs/core";
import { runAsSystem, runWithTenant } from "@examora/tenancy";
import type { EffectiveLicence, LicenceModuleKey, RoleName } from "@examora/types";
import type { AuditService } from "../audit/audit.service";
import { NotificationPreferencesService } from "../notifications/notification-preferences.service";
import type { NotificationQueueService } from "../notifications/notification-queue.service";
import { NotificationsService } from "../notifications/notifications.service";
import { TextMessagePolicy } from "../notifications/text-message-policy.service";
import { PrismaService } from "../prisma/prisma.service";
import type { LicenceService } from "../tenancy/licence.service";
import { MessagingService } from "./messaging.service";

describe("text messages (integration)", () => {
  const prisma = new PrismaService();
  const queued: string[] = [];
  const queue = {
    enqueueDelivery: async (id: string) => {
      queued.push(id);
    },
  } as unknown as NotificationQueueService;

  // The licence is whatever the test says it is.
  let modules: LicenceModuleKey[] = [];
  let limit: number | null = null;
  const licence = (): EffectiveLicence => ({
    status: "ACTIVE",
    block: null,
    planId: null,
    planName: "Spec",
    startsAt: null,
    endsAt: null,
    limits: {
      institutes: null,
      staffPerInstitute: null,
      studentsPerInstitute: null,
      messagesPerMonth: limit,
    },
    modules,
  });
  const licences = {
    forClient: async () => licence(),
    assertModule: async (_c: string, key: LicenceModuleKey) => {
      if (!modules.includes(key))
        throw new Error("SMS & WhatsApp isn't part of your Examora plan.");
    },
  } as unknown as LicenceService;
  const moduleRef = { get: () => licences } as unknown as ModuleRef;
  const configService = {
    getOrThrow: () => ({
      notifications: { twilio: { configured: false, smsFrom: "", whatsappFrom: "" } },
    }),
  } as unknown as ConfigService;
  const audit = { record: async () => undefined } as unknown as AuditService;

  const policy = new TextMessagePolicy(prisma, moduleRef);
  const preferences = new NotificationPreferencesService(prisma);
  const notifications = new NotificationsService(prisma, queue, preferences, policy);
  const messaging = new MessagingService(prisma, licences, audit, configService);

  const tag = `texts-spec-${Date.now()}`;
  const clientId = randomUUID();
  const pune = randomUUID();
  const ids: Record<string, string> = {};
  const asHeadOffice = <T>(fn: () => Promise<T>) => runWithTenant(clientId, null, fn);
  const asCentre = <T>(fn: () => Promise<T>) => runWithTenant(clientId, pune, fn);

  const person = async (key: string, role: RoleName, phone: string | null) => {
    const roleId = (await prisma.role.findFirstOrThrow({ where: { name: role } })).id;
    ids[key] = await asHeadOffice(
      async () =>
        (
          await prisma.user.create({
            data: {
              email: `${tag}-${key}@example.test`,
              firstName: key,
              instituteId: pune,
              phone,
              status: "ACTIVE",
              roles: { create: { roleId } },
            },
          })
        ).id,
    );
  };

  /** Sends one notification and returns its text delivery, if any. */
  const send = async (
    key: string,
    eventType: string,
    opts: { parentOf?: string; transactional?: boolean } = {},
  ) => {
    const n = await asCentre(() =>
      notifications.enqueue({
        userId: ids[key]!,
        eventType,
        category: "fees",
        title: "Fee overdue",
        body: "₹15,000 is overdue.",
        data: opts.parentOf ? { childId: ids[opts.parentOf] } : {},
        channels: [],
        isTransactional: opts.transactional,
      }),
    );
    return asCentre(() =>
      prisma.notificationDelivery.findFirst({
        where: { notificationId: n.id, channel: { in: ["SMS", "WHATSAPP"] } },
      }),
    );
  };

  beforeAll(async () => {
    await prisma.client.create({ data: { id: clientId, name: tag, slug: tag } });
    await prisma.institute.create({
      data: { id: pune, clientId, name: "Pune", code: "pune", isMain: true },
    });
    await person("student", "STUDENT", "+91 98220 41870");
    await person("parent", "GUARDIAN", "98220 11111");
    await person("noPhone", "GUARDIAN", null);
    await person("mentor", "MENTOR", "+91 90000 00000");
    await asHeadOffice(() =>
      prisma.messagingSettings.create({
        data: {
          clientId,
          channel: "SMS",
          parentTopics: ["absence", "fee_reminders"],
          studentTopics: ["fee_reminders"],
        },
      }),
    );
  });

  afterAll(async () => {
    await runAsSystem(async () => {
      await prisma.notificationDelivery.deleteMany({ where: { clientId } });
      await prisma.notification.deleteMany({ where: { clientId } });
      await prisma.notificationPreference.deleteMany({ where: { clientId } });
      await prisma.messagingSettings.deleteMany({ where: { clientId } });
      await prisma.user.deleteMany({ where: { clientId } });
    });
    await prisma.institute.deleteMany({ where: { clientId } });
    await prisma.client.delete({ where: { id: clientId } });
    await prisma.$disconnect();
  });

  beforeEach(() => {
    queued.length = 0;
  });

  it("sends nothing by text when the plan doesn't include it", async () => {
    modules = [];
    expect(await send("parent", "attendance.absent", { parentOf: "student" })).toBeNull();
  });

  it("texts a parent about an absence, and a student about a fee, as turned on", async () => {
    modules = ["messaging"];
    const toParent = await send("parent", "attendance.absent", { parentOf: "student" });
    expect(toParent).toMatchObject({ channel: "SMS", status: "QUEUED" });
    expect(queued).toContain(toParent!.id);
    expect(await send("student", "fees.overdue")).toMatchObject({
      channel: "SMS",
      status: "QUEUED",
    });
  });

  it("leaves out topics that are off, other audiences and unrelated alerts", async () => {
    modules = ["messaging"];
    // Absences go to parents only here, not to the student.
    expect(await send("student", "attendance.absent")).toBeNull();
    // Staff never get texts from this feature.
    expect(await send("mentor", "centre.notice")).toBeNull();
    // Meetings aren't turned on for parents.
    expect(await send("parent", "ptm.invited", { parentOf: "student" })).toBeNull();
    // Not a text topic at all.
    expect(await send("parent", "timetable.cover", { parentOf: "student" })).toBeNull();
    expect(queued).toHaveLength(0);
  });

  it("records a skipped text for someone with no mobile number", async () => {
    modules = ["messaging"];
    const d = await send("noPhone", "fees.overdue", { parentOf: "student" });
    expect(d).toMatchObject({ status: "SUPPRESSED", suppressedReason: "no_mobile_number" });
    expect(queued).toHaveLength(0);
  });

  it("respects a person who turned texts off, except for transactional alerts", async () => {
    modules = ["messaging"];
    await asCentre(() => preferences.update(ids.parent!, { smsEnabled: false }));
    expect(await send("parent", "fees.overdue", { parentOf: "student" })).toMatchObject({
      status: "SUPPRESSED",
      suppressedReason: "channel_opted_out",
    });
    expect(
      await send("parent", "fees.overdue", { parentOf: "student", transactional: true }),
    ).toMatchObject({ status: "QUEUED" });
    await asCentre(() => preferences.update(ids.parent!, { smsEnabled: true }));
  });

  it("stops at the monthly allowance", async () => {
    modules = ["messaging"];
    limit = await asCentre(() => policy.usedThisMonth());
    expect(await send("student", "fees.overdue")).toMatchObject({
      status: "SUPPRESSED",
      suppressedReason: "monthly_limit_reached",
    });
    limit = null;
  });

  it("uses WhatsApp when head office chooses it", async () => {
    modules = ["messaging"];
    await asHeadOffice(() => messaging.update(ids.mentor!, { channel: "WHATSAPP" }));
    expect(await send("student", "fees.overdue")).toMatchObject({ channel: "WHATSAPP" });
    await asHeadOffice(() => messaging.update(ids.mentor!, { channel: "SMS" }));
  });

  it("shows head office the settings, this month's usage and who has no number", async () => {
    modules = ["messaging"];
    limit = 500;
    const v = await asHeadOffice(() => messaging.view());
    expect(v).toMatchObject({
      licensed: true,
      channel: "SMS",
      parentTopics: ["absence", "fee_reminders"],
      studentTopics: ["fee_reminders"],
      providerReady: { sms: false, whatsapp: false },
    });
    expect(v.usage.limit).toBe(500);
    expect(v.usage.sent).toBeGreaterThanOrEqual(4);
    expect(v.usage.skipped).toBeGreaterThanOrEqual(3);
    expect(v.withoutPhone).toEqual({ parents: 1, students: 0 });
    limit = null;
  });

  it("drops topics an audience can't have, and lets only head office change settings", async () => {
    modules = ["messaging"];
    const v = await asHeadOffice(() =>
      messaging.update(ids.mentor!, { studentTopics: ["absence", "meetings"] }),
    );
    expect(v.studentTopics).toEqual(["meetings"]);
    await expect(asCentre(() => messaging.update(ids.mentor!, { channel: "SMS" }))).rejects.toThrow(
      /head-office/,
    );
    modules = [];
    await expect(
      asHeadOffice(() => messaging.update(ids.mentor!, { channel: "SMS" })),
    ).rejects.toThrow(/isn't part of your Examora plan/);
  });

  it("lists recent texts with who they went to and why some weren't sent", async () => {
    const all = await asHeadOffice(() => messaging.log());
    expect(all.rows.length).toBeGreaterThan(0);
    const skipped = await asHeadOffice(() => messaging.log("SKIPPED"));
    expect(skipped.rows.every((r) => r.status === "SKIPPED")).toBe(true);
    const noNumber = skipped.rows.find((r) => r.reason === "no_mobile_number");
    expect(noNumber?.recipient).toMatchObject({ name: "noPhone", isParent: true, phone: null });
  });
});
