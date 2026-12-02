import { randomUUID } from "node:crypto";
import { runAsSystem, runWithTenant } from "@examora/tenancy";
import type { RoleName } from "@examora/types";
import type { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";
import { BrandLogoService } from "./brand-logo.service";
import { LicenceService } from "./licence.service";
import { OrganisationService } from "./organisation.service";
import { TenancyService } from "./tenancy.service";

describe("organisation: centres, people and batches (integration)", () => {
  const prisma = new PrismaService();
  const licences = new LicenceService(prisma);
  const audit = { record: async () => undefined } as unknown as AuditService;
  const logos = new BrandLogoService(prisma);
  const org = new OrganisationService(prisma, licences, new TenancyService(prisma), audit, logos);
  const tag = `org-spec-${Date.now()}`;
  const clientId = randomUUID();
  const planId = randomUUID();
  const pune = randomUUID();
  const nashik = randomUUID();
  let roleIds: Map<string, string>;
  const ids: Record<string, string> = {};

  const asHeadOffice = <T>(fn: () => Promise<T>) => runWithTenant(clientId, null, fn);
  const asCentre = <T>(centre: string, fn: () => Promise<T>) => runWithTenant(clientId, centre, fn);

  const person = (key: string, role: RoleName, instituteId: string | null) =>
    asHeadOffice(async () => {
      const u = await prisma.user.create({
        data: {
          email: `${tag}-${key}@example.test`,
          firstName: key,
          instituteId,
          status: "ACTIVE",
          roles: { create: { roleId: roleIds.get(role)! } },
        },
      });
      ids[key] = u.id;
    });

  beforeAll(async () => {
    roleIds = new Map((await prisma.role.findMany()).map((r) => [r.name, r.id]));
    await prisma.plan.create({
      data: { id: planId, code: tag, name: "Spec", maxStudentsPerInstitute: 3, modules: [] },
    });
    await prisma.client.create({ data: { id: clientId, name: tag, slug: tag, planId } });
    await prisma.institute.createMany({
      data: [
        { id: pune, clientId, name: "Pune", code: "pune", isMain: true },
        { id: nashik, clientId, name: "Nashik", code: "nashik" },
      ],
    });
    await person("headAdmin", "ADMINISTRATOR", null);
    await person("puneMentor", "MENTOR", pune);
    await person("nashikMentor", "MENTOR", nashik);
    await person("s1", "STUDENT", pune);
    await person("s2", "STUDENT", pune);
    await person("n1", "STUDENT", nashik);
    await person("n2", "STUDENT", nashik);
    await asHeadOffice(async () => {
      await prisma.cohort.create({
        data: { id: (ids.puneBatch = randomUUID()), name: `${tag} Pune batch`, instituteId: pune },
      });
      await prisma.cohort.create({
        data: { id: (ids.puneOther = randomUUID()), name: `${tag} Pune other`, instituteId: pune },
      });
      await prisma.cohortMember.createMany({
        data: [
          { cohortId: ids.puneBatch!, userId: ids.s1! },
          { cohortId: ids.puneBatch!, userId: ids.s2! },
          { cohortId: ids.puneOther!, userId: ids.s1! },
        ],
      });
      await prisma.cohortMentor.create({
        data: { cohortId: ids.puneBatch!, mentorId: ids.puneMentor! },
      });
    });
  });

  afterAll(async () => {
    await runAsSystem(async () => {
      await prisma.cohort.deleteMany({ where: { clientId } });
      await prisma.user.deleteMany({ where: { clientId } });
    });
    await prisma.institute.deleteMany({ where: { clientId } });
    await prisma.client.delete({ where: { id: clientId } });
    await prisma.plan.delete({ where: { id: planId } });
    await prisma.$disconnect();
  });

  const namesSeenBy = (centre: string | null) =>
    (centre ? (fn: () => Promise<unknown>) => asCentre(centre, fn) : asHeadOffice)(async () =>
      (
        await prisma.user.findMany({
          where: { email: { startsWith: tag } },
          select: { firstName: true },
          orderBy: { firstName: "asc" },
        })
      ).map((u) => u.firstName),
    );

  it("shows someone bound to a centre only that centre's people, plus client-wide staff", async () => {
    expect(await namesSeenBy(nashik)).toEqual(["headAdmin", "n1", "n2", "nashikMentor"]);
    expect(await namesSeenBy(null)).toHaveLength(7);
    // …and by id too.
    const other = await asCentre(nashik, () => prisma.user.findUnique({ where: { id: ids.s1 } }));
    expect(other).toBeNull();
  });

  it("lets only head-office admins run the organisation", async () => {
    await expect(asCentre(pune, () => org.view())).rejects.toThrow(/head-office admin/);
    const view = await asHeadOffice(() => org.view());
    expect(view.centres.map((c) => [c.name, c.students])).toEqual([
      ["Pune", 2],
      ["Nashik", 2],
    ]);
  });

  it("moves a person, taking them out of the old centre's batches", async () => {
    const res = await asHeadOffice(() => org.movePerson("actor", ids.s1!, nashik));
    expect(res).toEqual({ moved: true, leftBatches: 2 });
    const s1 = await runAsSystem(() =>
      prisma.user.findUnique({ where: { id: ids.s1 }, include: { cohortMemberships: true } }),
    );
    expect(s1?.instituteId).toBe(nashik);
    expect(s1?.cohortMemberships).toHaveLength(0);
  });

  it("refuses a move when the other centre is full", async () => {
    // Nashik now has 3 students, its limit.
    await expect(asHeadOffice(() => org.movePerson("actor", ids.s2!, nashik))).rejects.toThrow(
      /Nashik has reached its licence limit of 3 students/,
    );
  });

  it("only lets admins work across all centres", async () => {
    await expect(asHeadOffice(() => org.movePerson("actor", ids.n1!, null))).rejects.toThrow(
      /Only admins/,
    );
  });

  it("moves a batch with its students; other-centre mentors come off it", async () => {
    await prisma.plan.update({ where: { id: planId }, data: { maxStudentsPerInstitute: null } });
    licences.invalidate(clientId);
    const res = await asHeadOffice(() => org.moveBatch("actor", ids.puneBatch!, nashik, true));
    expect(res).toEqual({ moved: true, students: 1, mentorsRemoved: 1 });
    const batch = await runAsSystem(() =>
      prisma.cohort.findUnique({
        where: { id: ids.puneBatch },
        include: { mentors: true, members: { include: { user: true } } },
      }),
    );
    expect(batch?.instituteId).toBe(nashik);
    expect(batch?.mentors).toHaveLength(0);
    expect(batch?.members.map((m) => m.user.instituteId)).toEqual([nashik]);
  });
  it("keeps the institute's own colour as #rrggbb and refuses anything else", async () => {
    const own = await asHeadOffice(() =>
      org.updateBranding(ids.headAdmin!, { brandColor: "#1F6FEB" as never }),
    );
    expect(own.branding.brandColor).toBe("#1f6feb");
    await expect(
      asHeadOffice(() => org.updateBranding(ids.headAdmin!, { brandColor: "#12345" as never })),
    ).rejects.toThrow(/brand colours/);
    await expect(
      asHeadOffice(() => org.updateBranding(ids.headAdmin!, { brandColor: "tomato" as never })),
    ).rejects.toThrow(/brand colours/);
    const preset = await asHeadOffice(() =>
      org.updateBranding(ids.headAdmin!, { brandColor: "teal" }),
    );
    expect(preset.branding.brandColor).toBe("teal");
  });

  it("uploads a logo, serves it, and removes it", async () => {
    // A 1×1 PNG.
    const png =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    const up = await asHeadOffice(() => org.uploadLogo(ids.headAdmin!, { data: png }));
    expect(up.branding.logoUrl).toMatch(
      new RegExp(`/public/branding/logo/${clientId}\\?v=[0-9a-z]+$`),
    );
    expect((await logos.get(clientId)).mimeType).toBe("image/png");

    // Saving the form with the same address keeps the image.
    await asHeadOffice(() => org.updateBranding(ids.headAdmin!, { logoUrl: up.branding.logoUrl }));
    expect((await logos.get(clientId)).data.length).toBeGreaterThan(0);

    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>').toString(
      "base64",
    );
    await expect(asHeadOffice(() => org.uploadLogo(ids.headAdmin!, { data: svg }))).rejects.toThrow(
      /PNG, JPG or WebP/,
    );
    const big = Buffer.concat([
      Buffer.from("89504e470d0a1a0a", "hex"),
      Buffer.alloc(600 * 1024),
    ]).toString("base64");
    await expect(asHeadOffice(() => org.uploadLogo(ids.headAdmin!, { data: big }))).rejects.toThrow(
      /512 KB/,
    );
    await expect(
      asCentre(pune, () => org.uploadLogo(ids.headAdmin!, { data: png })),
    ).rejects.toThrow();

    const gone = await asHeadOffice(() => org.removeLogo(ids.headAdmin!));
    expect(gone.branding.logoUrl).toBeNull();
    await expect(logos.get(clientId)).rejects.toThrow(/No logo/);
  });
});
