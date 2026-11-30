import { randomUUID } from "node:crypto";
import { runAsSystem, runWithTenant } from "@examora/tenancy";
import type { EffectiveLicence, RoleName } from "@examora/types";
import type { AuditService } from "../audit/audit.service";
import type { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import type { LicenceService } from "../tenancy/licence.service";
import type { UsersService } from "../users/users.service";
import type { ParentLinksService } from "./parent-links.service";
import { hashCode, newCode, normaliseCode, ParentInvitesService } from "./parent-invites.service";

describe("parent invite codes (integration)", () => {
  const prisma = new PrismaService();
  const sent: { userId: string; title: string }[] = [];
  const notifications = {
    enqueue: async (n: { userId: string; title: string }) => {
      sent.push(n);
    },
  } as unknown as NotificationsService;
  const audit = { record: async () => undefined } as unknown as AuditService;
  let parentsLicensed = true;
  const licences = {
    assertModule: async () => {
      if (!parentsLicensed) throw new Error("Parent access isn't part of your Examora plan.");
    },
    forClient: async () => ({}) as EffectiveLicence,
  } as unknown as LicenceService;
  const synced: string[] = [];
  const links = {
    syncCentre: async (id: string) => void synced.push(id),
  } as unknown as ParentLinksService;
  // The real UsersService needs more wiring; a parent account is a user with the GUARDIAN role.
  const users = {
    createWithDefaultRole: async (p: {
      email: string;
      passwordHash: string;
      firstName: string;
      lastName?: string;
      instituteId: string;
    }) => {
      const roleId = (await prisma.role.findFirstOrThrow({ where: { name: "GUARDIAN" } })).id;
      return prisma.user.create({
        data: {
          email: p.email,
          passwordHash: p.passwordHash,
          firstName: p.firstName,
          lastName: p.lastName,
          instituteId: p.instituteId,
          roles: { create: { roleId } },
        },
      });
    },
  } as unknown as UsersService;
  const invites = new ParentInvitesService(prisma, links, users, licences, notifications, audit);

  const tag = `invite-spec-${Date.now()}`;
  const clientId = randomUUID();
  const pune = randomUUID();
  const nashik = randomUUID();
  const ids: Record<string, string> = {};
  const as = <T>(fn: () => Promise<T>) => runWithTenant(clientId, pune, fn);
  const asPublic = <T>(fn: () => Promise<T>) => runWithTenant(clientId, null, fn);
  const person = async (
    key: string,
    role: RoleName,
    first: string,
    last?: string,
    centre = pune,
  ) => {
    const roleId = (await prisma.role.findFirstOrThrow({ where: { name: role } })).id;
    ids[key] = (
      await asPublic(() =>
        prisma.user.create({
          data: {
            email: `${tag}-${key}@example.test`,
            firstName: first,
            lastName: last,
            instituteId: centre,
            status: "ACTIVE",
            roles: { create: { roleId } },
          },
        }),
      )
    ).id;
  };
  const join = (code: string, email: string, over: Record<string, unknown> = {}) =>
    asPublic(() =>
      invites.join({
        code,
        firstName: "Suresh",
        lastName: "Menon",
        email,
        relation: "FATHER",
        password: "a-long-enough-password",
        acceptTerms: true,
        ...over,
      } as never),
    );
  let code = "";

  beforeAll(async () => {
    await prisma.client.create({ data: { id: clientId, name: tag, slug: tag } });
    await prisma.institute.create({
      data: { id: pune, clientId, name: "Pune", code: "pune", isMain: true },
    });
    await prisma.institute.create({
      data: { id: nashik, clientId, name: "Nashik", code: "nashik" },
    });
    await person("coord", "COORDINATOR", "Rohan");
    await person("student", "STUDENT", "Kavya", "Menon");
    await person("other", "STUDENT", "Aarav", "Shah");
    await person("existingParent", "GUARDIAN", "Lakshmi");
    await person("nashikKid", "STUDENT", "Om", "Shinde", nashik);
    await person("nashikCoord", "COORDINATOR", "Sneha", undefined, nashik);
  });

  afterAll(async () => {
    await runAsSystem(async () => {
      await prisma.parentInvite.deleteMany({ where: { clientId } });
      await prisma.guardianLink.deleteMany({ where: { student: { clientId } } });
      await prisma.consentRecord.deleteMany({ where: { user: { clientId } } });
      await prisma.user.deleteMany({ where: { clientId } });
    });
    await prisma.institute.deleteMany({ where: { clientId } });
    await prisma.client.delete({ where: { id: clientId } });
    await prisma.$disconnect();
  });

  it("makes readable codes and only ever stores their hash", async () => {
    const c = newCode();
    expect(c).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(normaliseCode(" kv7q m2xd ")).toBe("KV7QM2XD");
    expect(hashCode(clientId, "kv7q-m2xd")).toBe(hashCode(clientId, "KV7QM2XD"));
    expect(hashCode(clientId, "KV7QM2XD")).not.toBe(hashCode(randomUUID(), "KV7QM2XD"));

    const made = await as(() => invites.make(ids.coord!, [ids.student!]));
    code = made[0]!.code;
    expect(made[0]).toMatchObject({ studentName: "Kavya Menon", instituteName: "Pune" });
    const row = await as(() =>
      prisma.parentInvite.findFirstOrThrow({ where: { studentId: ids.student! } }),
    );
    expect(row.codeHash).not.toContain(normaliseCode(code));
    expect(row.hint).toBe(normaliseCode(code).slice(-4));
  });

  it("tells a family whose parent they're becoming, and little else", async () => {
    const check = await asPublic(() => invites.check(code.toLowerCase()));
    expect(check).toEqual({ child: "Kavya M.", centre: "Pune", organisation: tag, placesLeft: 2 });
    await expect(asPublic(() => invites.check("AAAA-BBBB"))).rejects.toThrow(/doesn't work/);
    await expect(asPublic(() => invites.check("123"))).rejects.toThrow(/8 letters/);
  });

  it("signs a parent up, links them to the child and tells the coordinator", async () => {
    sent.length = 0;
    const r = await join(code, `${tag}-suresh@example.test`);
    expect(r).toEqual({ email: `${tag}-suresh@example.test`, child: "Kavya M." });
    const parent = await asPublic(() =>
      prisma.user.findFirstOrThrow({
        where: { email: `${tag}-suresh@example.test` },
        include: { roles: { include: { role: true } }, guardianOf: true },
      }),
    );
    expect(parent.status).toBe("ACTIVE");
    expect(parent.roles.map((x) => x.role.name)).toEqual(["GUARDIAN"]);
    expect(parent.guardianOf).toMatchObject([{ studentId: ids.student, relation: "FATHER" }]);
    expect(synced).toContain(parent.id);
    expect(sent).toEqual([
      expect.objectContaining({
        userId: ids.coord,
        title: "Suresh Menon joined as Kavya Menon's parent",
      }),
    ]);
    expect((await asPublic(() => invites.check(code))).placesLeft).toBe(1);
  });

  it("won't reuse an email, and sends an existing parent to sign in instead", async () => {
    await expect(join(code, `${tag}-suresh@example.test`)).rejects.toThrow(/already has a login/);
    await expect(join(code, `${tag}-x@example.test`, { acceptTerms: false })).rejects.toThrow(
      /accept the terms/,
    );
    await expect(join(code, `${tag}-x@example.test`, { password: "short" })).rejects.toThrow(
      /12 characters/,
    );
  });

  it("lets a parent with a login add the child, then the code is used up", async () => {
    const r = await asPublic(() => invites.addChild(ids.existingParent!, code, "MOTHER"));
    expect(r.child).toBe("Kavya M.");
    await expect(asPublic(() => invites.check(code))).rejects.toThrow(/doesn't work/);
    await expect(join(code, `${tag}-third@example.test`)).rejects.toThrow(/doesn't work/);
  });

  it("lets a parent at one centre add a child at another, and tells that centre", async () => {
    const c = (
      await runWithTenant(clientId, nashik, () => invites.make(ids.nashikCoord!, [ids.nashikKid!]))
    )[0]!.code;
    sent.length = 0;
    // The parent is signed in at Pune; the code is for a child at Nashik.
    const r = await as(() => invites.addChild(ids.existingParent!, c, "MOTHER"));
    expect(r.child).toBe("Om S.");
    expect(sent.map((n) => n.userId)).toEqual([ids.nashikCoord]);
  });

  it("cancels the old code when a new one is made, and shows staff the live one", async () => {
    const first = (await as(() => invites.make(ids.coord!, [ids.other!])))[0]!.code;
    const second = (await as(() => invites.make(ids.coord!, [ids.other!])))[0]!.code;
    await expect(asPublic(() => invites.check(first))).rejects.toThrow(/doesn't work/);
    expect((await asPublic(() => invites.check(second))).child).toBe("Aarav S.");
    const states = await as(() => invites.states([ids.other!, ids.student!]));
    expect(states.get(ids.other!)).toMatchObject({
      hint: normaliseCode(second).slice(-4),
      uses: 0,
    });
    // Kavya's code is used up, so there's no live one.
    expect(states.has(ids.student!)).toBe(false);
    await as(() => invites.cancel(ids.coord!, ids.other!));
    await expect(asPublic(() => invites.check(second))).rejects.toThrow(/doesn't work/);
  });

  it("refuses a code whose time is up, or when the plan has no parent access", async () => {
    const c = (await as(() => invites.make(ids.coord!, [ids.other!])))[0]!.code;
    await as(() =>
      prisma.parentInvite.updateMany({
        where: { studentId: ids.other!, revokedAt: null },
        data: { expiresAt: new Date(Date.now() - 1000) },
      }),
    );
    await expect(asPublic(() => invites.check(c))).rejects.toThrow(/doesn't work/);
    parentsLicensed = false;
    await expect(asPublic(() => invites.check(c))).rejects.toThrow(/plan/);
    parentsLicensed = true;
  });
});
