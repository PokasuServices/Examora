import { randomUUID } from "node:crypto";
import { runAsSystem, runWithTenant } from "@examora/tenancy";
import type { RoleName } from "@examora/types";
import type { AuditService } from "../audit/audit.service";
import { CentreContext } from "../centre/centre-context";
import type { GuardiansService } from "../guardians/guardians.service";
import type { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { TenancyService } from "../tenancy/tenancy.service";
import { FeeAccountsService } from "./fee-accounts.service";
import { FeeConfigService } from "./fee-config.service";
import { FeeGstService } from "./fee-gst.service";
import { FeePaymentsService } from "./fee-payments.service";
import { addDays, todayIndia } from "./fees.util";

describe("GST on fees (integration)", () => {
  const prisma = new PrismaService();
  const tenancy = new TenancyService(prisma);
  const notifications = { enqueue: async () => undefined } as unknown as NotificationsService;
  const audit = { record: async () => undefined } as unknown as AuditService;
  const guardians = { tell: async () => 0 } as unknown as GuardiansService;
  const ctx = new CentreContext(prisma, tenancy, notifications);
  const config = new FeeConfigService(prisma, ctx, audit);
  const accounts = new FeeAccountsService(prisma, ctx, config, audit);
  const payments = new FeePaymentsService(prisma, ctx, config, notifications, audit, guardians);
  const gst = new FeeGstService(prisma, ctx, audit);

  const tag = `gst-spec-${Date.now()}`;
  const clientId = randomUUID();
  const pune = randomUUID();
  const nashik = randomUUID();
  const ids: Record<string, string> = {};
  const today = todayIndia();
  const month = today.slice(0, 7);
  const asHeadOffice = <T>(fn: () => Promise<T>) => runWithTenant(clientId, null, fn);
  const asCentre = <T>(centre: string, fn: () => Promise<T>) => runWithTenant(clientId, centre, fn);

  const person = async (key: string, role: RoleName, instituteId: string) => {
    const roleId = (await prisma.role.findFirstOrThrow({ where: { name: role } })).id;
    ids[key] = await asHeadOffice(
      async () =>
        (
          await prisma.user.create({
            data: {
              email: `${tag}-${key}@example.test`,
              firstName: key,
              instituteId,
              status: "ACTIVE",
              roles: { create: { roleId } },
            },
          })
        ).id,
    );
  };
  const account = (centre: string, studentKey: string) =>
    asCentre(centre, () =>
      accounts.create(ids.admin!, {
        studentId: ids[studentKey]!,
        title: "NID 2027",
        items: [
          { label: "Tuition", amount: 40000 },
          { label: "Exam form (NID)", amount: 10000, exempt: true },
        ],
        startDate: addDays(today, -10),
        instalments: [
          { label: "First", amount: 25000, dueDate: addDays(today, -5) },
          { label: "Second", amount: 25000, dueDate: addDays(today, 30) },
        ],
      }),
    );
  const pay = (centre: string, accountId: string, amount: number) =>
    asCentre(centre, () =>
      payments.record(ids.admin!, accountId, { amount, mode: "UPI", paidOn: today }),
    );

  beforeAll(async () => {
    await prisma.client.create({ data: { id: clientId, name: tag, slug: tag } });
    await prisma.institute.createMany({
      data: [
        { id: pune, clientId, name: "Pune", code: "pune-dg", isMain: true },
        { id: nashik, clientId, name: "Nashik", code: "nashik-cr" },
      ],
    });
    await person("admin", "ADMINISTRATOR", pune);
    await person("student", "STUDENT", pune);
    await person("nashikStudent", "STUDENT", nashik);
  });

  afterAll(async () => {
    await runAsSystem(async () => {
      await prisma.feePayment.deleteMany({ where: { clientId } });
      await prisma.studentFee.deleteMany({ where: { clientId } });
      await prisma.feeReceiptCounter.deleteMany({ where: { clientId } });
      await prisma.feeSettings.deleteMany({ where: { clientId } });
      await prisma.user.deleteMany({ where: { clientId } });
    });
    await prisma.institute.deleteMany({ where: { clientId } });
    await prisma.client.delete({ where: { id: clientId } });
    await prisma.$disconnect();
  });

  it("keeps receipts as they were while GST is off", async () => {
    ids.account = (await account(pune, "student")).id;
    const p = await pay(pune, ids.account, 1000);
    expect(p.receiptNo).toMatch(/^PUNE-DG\//);
    const r = await asCentre(pune, () => payments.receipt(p.id));
    expect(r.gst).toBeNull();
  });

  it("checks GSTINs and prefixes, and only head office sets them", async () => {
    await expect(
      asCentre(pune, () => gst.updateCentre(ids.admin!, pune, { gstin: "27AAACV1234K1ZE" })),
    ).rejects.toThrow(/Only head office/);
    await expect(
      asHeadOffice(() => gst.updateCentre(ids.admin!, pune, { gstin: "27AAACV1234K1ZX" })),
    ).rejects.toThrow(/valid GSTIN/);
    await expect(
      asHeadOffice(() => gst.updateCentre(ids.admin!, pune, { receiptPrefix: "TOOLONG" })),
    ).rejects.toThrow(/up to 5/);
    // GST can't be turned on before any centre has a GSTIN.
    await expect(
      asHeadOffice(() => gst.updateSettings(ids.admin!, { enabled: true })),
    ).rejects.toThrow(/GSTIN/);
    const v = await asHeadOffice(() =>
      gst.updateCentre(ids.admin!, pune, { gstin: "27aaacv1234k1ze", receiptPrefix: "pdg" }),
    );
    expect(v.centres.find((c) => c.id === pune)).toMatchObject({
      gstin: "27AAACV1234K1ZE",
      receiptPrefix: "PDG",
    });
    await expect(
      asHeadOffice(() => gst.updateCentre(ids.admin!, nashik, { receiptPrefix: "PDG" })),
    ).rejects.toThrow(/already uses PDG/);
    const on = await asHeadOffice(() =>
      gst.updateSettings(ids.admin!, {
        enabled: true,
        rate: 18,
        legalName: "Vijay Design Studio LLP",
      }),
    );
    expect(on).toMatchObject({ enabled: true, rate: 18, sac: "999293" });
    await expect(asHeadOffice(() => gst.updateSettings(ids.admin!, { rate: 17 }))).rejects.toThrow(
      /per cent/,
    );
  });

  it("makes a tax invoice with its own split and a 16-character number", async () => {
    const p = await pay(pune, ids.account!, 10000);
    expect(p.receiptNo).toMatch(/^PDG\/\d{4}\/\d{5}$/);
    expect(p.receiptNo.length).toBeLessThanOrEqual(16);
    const r = await asCentre(pune, () => payments.receipt(p.id));
    // A fifth of the fee is the exam form, which has no GST.
    expect(r.gst).toMatchObject({
      rate: 18,
      sac: "999293",
      gstin: "27AAACV1234K1ZE",
      legalName: "Vijay Design Studio LLP",
      exempt: 200_000,
    });
    expect(r.gst!.taxable + r.gst!.cgst + r.gst!.sgst).toBe(800_000);
    expect(r.gst!.cgst).toBe(r.gst!.sgst);
  });

  it("keeps an issued invoice's GST when the settings change later", async () => {
    const p = await pay(pune, ids.account!, 2000);
    await asHeadOffice(() => gst.updateSettings(ids.admin!, { rate: 12 }));
    const r = await asCentre(pune, () => payments.receipt(p.id));
    expect(r.gst!.rate).toBe(18);
    await asHeadOffice(() => gst.updateSettings(ids.admin!, { rate: 18 }));
  });

  it("issues no tax invoice at a centre without a GSTIN", async () => {
    const acc = await account(nashik, "nashikStudent");
    const p = await pay(nashik, acc.id, 500);
    expect(p.receiptNo).toMatch(/^NASHIK-CR\//);
    expect((await asCentre(nashik, () => payments.receipt(p.id))).gst).toBeNull();
  });

  it("totals the month's invoices by centre, leaving out cancelled ones", async () => {
    const extra = await pay(pune, ids.account!, 1180);
    await asHeadOffice(() => payments.void(ids.admin!, extra.id, "Entered twice"));
    const report = await asHeadOffice(() => gst.report(month));
    const c = report.centres.find((x) => x.id === pune)!;
    expect(c).toMatchObject({ gstin: "27AAACV1234K1ZE", invoices: 2, cancelled: 1 });
    expect(c.gross).toBe((10000 + 2000) * 100);
    expect(c.taxable + c.cgst + c.sgst + c.exempt).toBe(c.gross);
    // Receipts from before GST, and the Nashik one, aren't tax invoices.
    expect(report.rows).toHaveLength(3);
    expect(report.rows.find((r) => r.paymentId === extra.id)?.status).toBe("VOID");
    expect((await asCentre(pune, () => gst.report(month))).centres).toHaveLength(1);
  });

  it("keeps the 'no GST' mark on fee heads", async () => {
    const a = await asCentre(pune, () => accounts.get(ids.account!));
    expect(a.items).toEqual([
      { label: "Tuition", amount: 40000 },
      { label: "Exam form (NID)", amount: 10000, exempt: true },
    ]);
    const options = await asHeadOffice(() => accounts.options());
    expect(options.gstEnabled).toBe(true);
  });
});
