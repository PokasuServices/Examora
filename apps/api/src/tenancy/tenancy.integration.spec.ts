import { randomUUID } from "node:crypto";
import { Prisma } from "@examora/database";
import {
  buildTenancyMap,
  GLOBAL_MODELS,
  runAsSystem,
  runInContext,
  runWithTenant,
  TenantAccessError,
  TenantContextMissingError,
  setTenantFallback,
  DEMO_CLIENT_ID,
} from "@examora/tenancy";
import { PrismaService } from "../prisma/prisma.service";

describe("tenancy coverage", () => {
  it("every table is either shared on purpose or tagged with its client", () => {
    const models = Prisma.dmmf.datamodel.models;
    const map = buildTenancyMap(models, { exclude: GLOBAL_MODELS });
    const global = new Set<string>(GLOBAL_MODELS);
    const untagged = models.map((m) => m.name).filter((n) => !map.tenant.has(n) && !global.has(n));
    // A new model without `clientId` would be readable across clients. Add the
    // field (see schema.prisma) or, if it really is shared, list it in GLOBAL_MODELS.
    expect(untagged).toEqual([]);
  });
});

describe("tenancy isolation (integration)", () => {
  const prisma = new PrismaService();
  const a = { id: randomUUID(), institute: randomUUID() };
  const b = { id: randomUUID(), institute: randomUUID() };
  const tag = `tenancy-spec-${Date.now()}`;

  beforeAll(async () => {
    // These checks need "no context" to mean no context.
    setTenantFallback(null);
    for (const [c, slug] of [
      [a, `${tag}-a`],
      [b, `${tag}-b`],
    ] as const) {
      await prisma.client.create({ data: { id: c.id, name: slug, slug } });
      await prisma.institute.create({
        data: { id: c.institute, clientId: c.id, name: "Main", code: "main", isMain: true },
      });
    }
  });

  afterAll(async () => {
    await runAsSystem(async () => {
      await prisma.question.deleteMany({ where: { clientId: { in: [a.id, b.id] } } });
      await prisma.cohort.deleteMany({ where: { clientId: { in: [a.id, b.id] } } });
    });
    await prisma.institute.deleteMany({ where: { clientId: { in: [a.id, b.id] } } });
    await prisma.client.deleteMany({ where: { id: { in: [a.id, b.id] } } });
    setTenantFallback({ kind: "tenant", clientId: DEMO_CLIENT_ID, instituteId: null });
    await prisma.$disconnect();
  });

  const newQuestion = (text: string) =>
    prisma.question.create({
      data: {
        type: "SINGLE_CHOICE",
        text,
        options: { create: [{ text: "Yes", isCorrect: true }, { text: "No" }] },
      },
      include: { options: true },
    });

  it("tags new rows, including nested ones, with the current client", async () => {
    const q = await runWithTenant(a.id, null, () => newQuestion(`${tag} A`));
    expect(q.clientId).toBe(a.id);
    expect(q.options.every((o) => o.clientId === a.id)).toBe(true);
  });

  it("hides one client's rows from another, by list and by id", async () => {
    const qb = await runWithTenant(b.id, null, () => newQuestion(`${tag} B`));
    const seenByA = await runWithTenant(a.id, null, () =>
      prisma.question.findMany({ where: { text: { startsWith: tag } }, select: { text: true } }),
    );
    expect(seenByA.map((q) => q.text)).toEqual([`${tag} A`]);
    const byId = await runWithTenant(a.id, null, () =>
      prisma.question.findUnique({ where: { id: qb.id } }),
    );
    expect(byId).toBeNull();
  });

  it("can't change or delete another client's rows", async () => {
    const qb = await runWithTenant(b.id, null, () =>
      prisma.question.findFirstOrThrow({ where: { text: `${tag} B` } }),
    );
    await expect(
      runWithTenant(a.id, null, () =>
        prisma.question.update({ where: { id: qb.id }, data: { text: "hijacked" } }),
      ),
    ).rejects.toThrow();
    const n = await runWithTenant(a.id, null, () =>
      prisma.question.deleteMany({ where: { id: qb.id } }),
    );
    expect(n.count).toBe(0);
    const still = await runAsSystem(() => prisma.question.findUnique({ where: { id: qb.id } }));
    expect(still?.text).toBe(`${tag} B`);
  });

  it("limits batches to the bound institute", async () => {
    const other = randomUUID();
    await prisma.institute.create({
      data: { id: other, clientId: a.id, name: "Branch", code: "branch" },
    });
    await runWithTenant(a.id, null, async () => {
      await prisma.cohort.create({ data: { name: `${tag} main`, instituteId: a.institute } });
      await prisma.cohort.create({ data: { name: `${tag} branch`, instituteId: other } });
    });
    const wholeClient = await runWithTenant(a.id, null, () =>
      prisma.cohort.count({ where: { name: { startsWith: tag } } }),
    );
    const branchOnly = await runWithTenant(a.id, other, () =>
      prisma.cohort.findMany({ where: { name: { startsWith: tag } }, select: { name: true } }),
    );
    expect(wholeClient).toBe(2);
    expect(branchOnly.map((c) => c.name)).toEqual([`${tag} branch`]);
  });

  it("fails closed without a context and blocks the platform owner", async () => {
    await expect(prisma.question.count()).rejects.toThrow(TenantContextMissingError);
    await expect(runInContext({ kind: "platform" }, () => prisma.question.count())).rejects.toThrow(
      TenantAccessError,
    );
  });

  it("refuses rows written outside the guard without a client", async () => {
    // System mode skips tagging; the column default then has no client to use.
    await expect(
      runAsSystem(() => prisma.category.create({ data: { name: "x", slug: `${tag}-x` } })),
    ).rejects.toThrow();
  });
});
