import { randomUUID } from "node:crypto";
import { runAsSystem, runWithTenant } from "@examora/tenancy";
import type { RoleName } from "@examora/types";
import type { RequestUser } from "../auth/types/request-user";
import type { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { FamilyMessagesService } from "./family-messages.service";

describe("family messages (integration)", () => {
  const prisma = new PrismaService();
  const sent: {
    userId: string;
    eventType: string;
    title: string;
    data?: Record<string, unknown>;
  }[] = [];
  const notifications = {
    enqueue: async (n: (typeof sent)[number]) => {
      sent.push(n);
    },
  } as unknown as NotificationsService;
  const family = new FamilyMessagesService(prisma, notifications);

  const tag = `family-spec-${Date.now()}`;
  const clientId = randomUUID();
  const pune = randomUUID();
  const nashik = randomUUID();
  const ids: Record<string, string> = {};
  const users: Record<string, RequestUser> = {};
  const as = <T>(centre: string | null, fn: () => Promise<T>) =>
    runWithTenant(clientId, centre, fn);

  const person = async (
    key: string,
    role: RoleName,
    instituteId: string | null,
    first?: string,
  ) => {
    const roleId = (await prisma.role.findFirstOrThrow({ where: { name: role } })).id;
    const u = await as(null, () =>
      prisma.user.create({
        data: {
          email: `${tag}-${key}@example.test`,
          firstName: first ?? key,
          instituteId,
          status: "ACTIVE",
          roles: { create: { roleId } },
        },
      }),
    );
    ids[key] = u.id;
    users[key] = { id: u.id, email: u.email, roles: [role], clientId, instituteId } as RequestUser;
  };

  beforeAll(async () => {
    await prisma.client.create({ data: { id: clientId, name: tag, slug: tag } });
    await prisma.institute.createMany({
      data: [
        { id: pune, clientId, name: "Pune", code: "pune", isMain: true },
        { id: nashik, clientId, name: "Nashik", code: "nashik" },
      ],
    });
    await person("student", "STUDENT", pune, "Kavya");
    await person("parent", "GUARDIAN", pune, "Suresh");
    await person("otherParent", "GUARDIAN", pune);
    await person("mentor", "MENTOR", pune, "Ananya");
    await person("otherMentor", "MENTOR", pune);
    await person("coord", "COORDINATOR", pune, "Rohan");
    await person("nashikCoord", "COORDINATOR", nashik);
    await as(pune, async () => {
      const mine = await prisma.cohort.create({ data: { instituteId: pune, name: "NID Weekend" } });
      const other = await prisma.cohort.create({
        data: { instituteId: pune, name: "NIFT Evening" },
      });
      await prisma.cohortMember.create({ data: { cohortId: mine.id, userId: ids.student! } });
      await prisma.cohortMentor.create({ data: { cohortId: mine.id, mentorId: ids.mentor! } });
      await prisma.cohortMentor.create({
        data: { cohortId: other.id, mentorId: ids.otherMentor! },
      });
    });
  });

  afterAll(async () => {
    await runAsSystem(async () => {
      await prisma.familyThread.deleteMany({ where: { clientId } });
      await prisma.cohort.deleteMany({ where: { clientId } });
      await prisma.user.deleteMany({ where: { clientId } });
    });
    await prisma.institute.deleteMany({ where: { clientId } });
    await prisma.client.delete({ where: { id: clientId } });
    await prisma.$disconnect();
  });

  it("sends a parent's message to the child's mentor and the centre's coordinator only", async () => {
    sent.length = 0;
    const t = await as(pune, () =>
      family.start(ids.parent!, ids.student!, {
        subject: "Test scores",
        body: "Kavya is worried about her last two tests. How can we help at home?",
      }),
    );
    ids.thread = t.id;
    expect(t.centreSide.map((p) => `${p.name}:${p.role}`).sort()).toEqual([
      "Ananya:Mentor",
      "Rohan:Coordinator",
    ]);
    expect(t.messages).toHaveLength(1);
    expect(t.messages[0]).toMatchObject({ mine: true, author: { isParent: true } });
    expect(sent.map((n) => n.userId).sort()).toEqual([ids.mentor, ids.coord].sort());
    expect(sent[0]).toMatchObject({
      eventType: "family.message",
      title: "Suresh wrote about Kavya",
    });
  });

  it("shows it as new to the mentor and coordinator, and to no one else", async () => {
    const mentor = await as(pune, () => family.staffInbox(users.mentor!, "OPEN"));
    expect(mentor.unread).toBe(1);
    expect(mentor.threads[0]).toMatchObject({
      subject: "Test scores",
      unread: true,
      messageCount: 1,
    });
    expect((await as(pune, () => family.staffInbox(users.coord!, "OPEN"))).threads).toHaveLength(1);
    expect(
      (await as(pune, () => family.staffInbox(users.otherMentor!, "ALL"))).threads,
    ).toHaveLength(0);
    expect(
      (await as(nashik, () => family.staffInbox(users.nashikCoord!, "ALL"))).threads,
    ).toHaveLength(0);
    await expect(
      as(pune, () => family.staffThread(users.otherMentor!, ids.thread!)),
    ).rejects.toThrow(/not found/);
  });

  it("lets the mentor answer; the parent hears, by a text-capable alert", async () => {
    sent.length = 0;
    const opened = await as(pune, () => family.staffThread(users.mentor!, ids.thread!));
    expect(opened.unread).toBe(false);
    expect((await as(pune, () => family.staffInbox(users.mentor!, "OPEN"))).unread).toBe(0);
    const t = await as(pune, () =>
      family.staffReply(
        users.mentor!,
        ids.thread!,
        "Let's go through her mistakes together on Saturday.",
      ),
    );
    expect(t.messages.at(-1)).toMatchObject({
      mine: true,
      author: { role: "Mentor", isParent: false },
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      userId: ids.parent,
      eventType: "family.reply",
      title: "Kavya: reply from Ananya",
      data: { childId: ids.student },
    });
    const inbox = await as(pune, () => family.parentInbox(ids.parent!, ids.student!));
    expect(inbox).toMatchObject({ unread: 1 });
    expect(inbox.threads[0]).toMatchObject({ lastAuthorName: "Ananya", messageCount: 2 });
  });

  it("keeps a conversation between that parent and the centre", async () => {
    await expect(
      as(pune, () => family.parentThread(ids.otherParent!, ids.student!, ids.thread!)),
    ).rejects.toThrow(/not found/);
    const empty = await as(pune, () => family.parentInbox(ids.otherParent!, ids.student!));
    expect(empty.threads).toHaveLength(0);
  });

  it("reopens a closed conversation when the parent writes again", async () => {
    const closed = await as(pune, () => family.setStatus(users.coord!, ids.thread!, false));
    expect(closed.status).toBe("CLOSED");
    expect((await as(pune, () => family.staffInbox(users.coord!, "OPEN"))).threads).toHaveLength(0);
    sent.length = 0;
    const t = await as(pune, () =>
      family.parentReply(ids.parent!, ids.student!, ids.thread!, "Thank you, Saturday works."),
    );
    expect(t.status).toBe("OPEN");
    expect(sent.map((n) => n.title)).toContain("Suresh replied about Kavya");
    expect((await as(pune, () => family.staffInbox(users.coord!, "OPEN"))).threads[0]?.unread).toBe(
      true,
    );
  });

  it("refuses an empty message or subject", async () => {
    await expect(
      as(pune, () => family.start(ids.parent!, ids.student!, { subject: "Hi", body: "x" })),
    ).rejects.toThrow(/subject/);
    await expect(
      as(pune, () => family.staffReply(users.mentor!, ids.thread!, "   ")),
    ).rejects.toThrow(/reply/);
  });
});
