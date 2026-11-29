import { randomUUID } from "node:crypto";
import { runAsSystem, runWithTenant } from "@examora/tenancy";
import type { RoleName } from "@examora/types";
import { PrismaService } from "../prisma/prisma.service";
import { LicenceService } from "./licence.service";

describe("licence limits (integration)", () => {
  const prisma = new PrismaService();
  const licences = new LicenceService(prisma);
  const tag = `licence-spec-${Date.now()}`;
  const clientId = randomUUID();
  const planId = randomUUID();
  const main = randomUUID();
  const branch = randomUUID();
  let roleIds: Map<string, string>;

  const person = (role: RoleName, instituteId: string | null, status = "ACTIVE" as const) =>
    runWithTenant(clientId, null, () =>
      prisma.user.create({
        data: {
          email: `${tag}-${randomUUID().slice(0, 8)}@example.test`,
          instituteId,
          status,
          roles: { create: { roleId: roleIds.get(role)! } },
        },
      }),
    );

  beforeAll(async () => {
    roleIds = new Map((await prisma.role.findMany()).map((r) => [r.name, r.id]));
    await prisma.plan.create({
      data: {
        id: planId,
        code: tag,
        name: "Tiny",
        maxInstitutes: 2,
        maxStaffPerInstitute: 2,
        maxStudentsPerInstitute: 2,
        modules: ["practice"],
      },
    });
    await prisma.client.create({ data: { id: clientId, name: tag, slug: tag, planId } });
    await prisma.institute.createMany({
      data: [
        { id: main, clientId, name: "Main", code: "main", isMain: true },
        { id: branch, clientId, name: "Branch", code: "branch" },
      ],
    });
  });

  afterAll(async () => {
    await runAsSystem(() => prisma.user.deleteMany({ where: { clientId } }));
    await prisma.institute.deleteMany({ where: { clientId } });
    await prisma.client.delete({ where: { id: clientId } });
    await prisma.plan.delete({ where: { id: planId } });
    await prisma.$disconnect();
  });

  it("counts staff and students per institute, with client-wide staff at the head office", async () => {
    await person("ADMINISTRATOR", null);
    await person("MENTOR", branch);
    await person("STUDENT", branch);
    await person("STUDENT", branch, "ARCHIVED" as never); // archived: no seat
    await person("GUARDIAN", branch); // guardians take no seat
    const usage = await licences.usage(clientId);
    expect(usage.map((u) => [u.code, u.staff, u.students])).toEqual([
      ["main", 1, 0],
      ["branch", 1, 1],
    ]);
  });

  it("refuses a seat once an institute is full, and says how much room is left", async () => {
    await person("STUDENT", branch);
    await expect(licences.assertSeat(clientId, branch, "student")).rejects.toThrow(
      /Branch has reached its licence limit of 2 students/,
    );
    await expect(licences.assertSeat(clientId, null, "student", 3)).rejects.toThrow(
      /room for 2 more students/,
    );
    await expect(licences.assertSeat(clientId, null, "student", 2)).resolves.toBeUndefined();
  });

  it("lets the client's own limit override the plan", async () => {
    await prisma.client.update({ where: { id: clientId }, data: { maxStudentsPerInstitute: 10 } });
    licences.invalidate(clientId);
    await expect(licences.assertSeat(clientId, branch, "student")).resolves.toBeUndefined();
  });

  it("caps the number of open institutes", async () => {
    await expect(licences.assertCanAddInstitute(clientId)).rejects.toThrow(/allows 2 institutes/);
    await prisma.institute.update({ where: { id: branch }, data: { isActive: false } });
    await expect(licences.assertCanAddInstitute(clientId)).resolves.toBeUndefined();
  });

  it("blocks a suspended client and modules outside the plan", async () => {
    await expect(licences.assertModule(clientId, "practice")).resolves.toBeUndefined();
    await expect(licences.assertModule(clientId, "community")).rejects.toThrow(/Community/);
    await prisma.client.update({ where: { id: clientId }, data: { status: "SUSPENDED" } });
    licences.invalidate(clientId);
    await expect(licences.assertActive(clientId)).rejects.toThrow(/on hold/);
  });
});
