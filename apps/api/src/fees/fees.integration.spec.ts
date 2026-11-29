import { randomUUID } from "node:crypto";
import { runAsSystem, runWithTenant } from "@examora/tenancy";
import { financialYear, type RoleName } from "@examora/types";
import type { AuditService } from "../audit/audit.service";
import type { GuardiansService } from "../guardians/guardians.service";
import { CentreContext } from "../centre/centre-context";
import type { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { TenancyService } from "../tenancy/tenancy.service";
import { FeeAccountsService } from "./fee-accounts.service";
import { FeeConfigService } from "./fee-config.service";
import { FeePaymentsService } from "./fee-payments.service";
import { addDays, todayIndia } from "./fees.util";

describe("fees & payments (integration)", () => {
  const prisma = new PrismaService();
  const tenancy = new TenancyService(prisma);
  const sent: { userId: string; title: string; eventType: string }[] = [];
  const notifications = {
    enqueue: async (n: { userId: string; title: string; eventType: string }) => {
      sent.push(n);
    },
  } as unknown as NotificationsService;
  const audit = { record: async () => undefined } as unknown as AuditService;
  const guardians = { tell: async () => 0 } as unknown as GuardiansService;
  const ctx = new CentreContext(prisma, tenancy, notifications);
  const config = new FeeConfigService(prisma, ctx, audit);
  const accounts = new FeeAccountsService(prisma, ctx, config, audit);
  const payments = new FeePaymentsService(prisma, ctx, config, notifications, audit, guardians);

  const tag = `fees-spec-${Date.now()}`;
  const clientId = randomUUID();
  const pune = randomUUID();
  const nashik = randomUUID();
  const ids: Record<string, string> = {};
  let roleIds: Map<string, string>;
  const today = todayIndia();
  const fy = financialYear(today);
  const actor = () => ids.coord!;

  const asHeadOffice = <T>(fn: () => Promise<T>) => runWithTenant(clientId, null, fn);
  const asCentre = <T>(centre: string, fn: () => Promise<T>) => runWithTenant(clientId, centre, fn);
  const person = (key: string, role: RoleName, instituteId: string | null) =>
    asHeadOffice(async () => {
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

  const accountInput = (studentId: string, over: Record<string, unknown> = {}) => ({
    studentId,
    title: "NID 2027 – Classroom",
    items: [
      { label: "Tuition", amount: 45000 },
      { label: "Study material", amount: 5000 },
    ],
    discount: 5000,
    discountReason: "Early bird",
    startDate: addDays(today, -60),
    instalments: [
      { label: "On admission", amount: 20000, dueDate: addDays(today, -60) },
      { label: "Second", amount: 15000, dueDate: addDays(today, -5) },
      { label: "Third", amount: 10000, dueDate: addDays(today, 40) },
    ],
    customFields: { form_no: "VDS-101" },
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
    await person("student", "STUDENT", pune);
    await person("other", "STUDENT", pune);
    await person("nashikStudent", "STUDENT", nashik);
  });

  afterAll(async () => {
    await runAsSystem(async () => {
      await prisma.feePayment.deleteMany({ where: { clientId } });
      await prisma.studentFee.deleteMany({ where: { clientId } });
      await prisma.feeReceiptCounter.deleteMany({ where: { clientId } });
      await prisma.feePlan.deleteMany({ where: { clientId } });
      await prisma.feeCustomField.deleteMany({ where: { clientId } });
      await prisma.feeSettings.deleteMany({ where: { clientId } });
      await prisma.user.deleteMany({ where: { clientId } });
    });
    await prisma.institute.deleteMany({ where: { clientId } });
    await prisma.client.delete({ where: { id: clientId } });
    await prisma.$disconnect();
  });

  it("lets only head office add the organisation's custom fields", async () => {
    await expect(
      asCentre(pune, () =>
        config.createField(actor(), { appliesTo: "ACCOUNT", label: "Form no.", type: "TEXT" }),
      ),
    ).rejects.toThrow(/Only head office/);
    const f = await asHeadOffice(() =>
      config.createField(actor(), {
        appliesTo: "ACCOUNT",
        label: "Form no",
        type: "TEXT",
        required: true,
        onReceipt: true,
      }),
    );
    expect(f.key).toBe("form_no");
    await asHeadOffice(() =>
      config.createField(actor(), {
        appliesTo: "PAYMENT",
        label: "Paid by",
        type: "SELECT",
        options: ["Student", "Parent"],
        onReceipt: true,
      }),
    );
    await asHeadOffice(() =>
      config.updateSettings(actor(), { receiptNote: "Fees once paid are not refundable." }),
    );
  });

  it("keeps a centre's plan to that centre", async () => {
    const plan = await asCentre(pune, () =>
      config.createPlan(actor(), {
        name: "Pune weekend",
        instituteId: nashik, // ignored: a centre's plans are its own
        items: [{ label: "Tuition", amount: 30000 }],
        instalments: [
          { label: "On admission", amount: 10000, dueAfterDays: 0 },
          { label: "Rest", amount: 20000, dueAfterDays: 30 },
        ],
      }),
    );
    expect(plan.instituteId).toBe(pune);
    ids.plan = plan.id;
    const nashikPlans = await asCentre(nashik, () => config.plans());
    expect(nashikPlans.map((p) => p.id)).not.toContain(plan.id);
    await expect(
      asHeadOffice(() =>
        accounts.create(actor(), accountInput(ids.nashikStudent!, { planId: plan.id })),
      ),
    ).rejects.toThrow(/another centre/);
  });

  it("applies a fee to a student with a schedule that adds up", async () => {
    await expect(
      asCentre(pune, () =>
        accounts.create(actor(), accountInput(ids.student!, { customFields: {} })),
      ),
    ).rejects.toThrow(/Form no is required/);
    await expect(
      asCentre(pune, () => accounts.create(actor(), accountInput(ids.student!, { discount: 0 }))),
    ).rejects.toThrow(/add up/);
    const a = await asCentre(pune, () => accounts.create(actor(), accountInput(ids.student!)));
    ids.account = a.id;
    expect(a).toMatchObject({ gross: 50000, net: 45000, paid: 0, balance: 45000 });
    expect(a.standing).toBe("OVERDUE");
    expect(a.overdue).toBe(35000);
    expect(a.instituteId).toBe(pune);
  });

  it("keeps fee accounts inside their centre", async () => {
    const nashikList = await asCentre(nashik, () => accounts.list({ standing: "ALL" }));
    expect(nashikList.map((r) => r.id)).not.toContain(ids.account);
    await expect(asCentre(nashik, () => accounts.get(ids.account!))).rejects.toThrow(/not found/);
    await expect(
      asCentre(nashik, () =>
        payments.record(actor(), ids.account!, { amount: 100, mode: "CASH", paidOn: today }),
      ),
    ).rejects.toThrow(/not found/);
    const puneList = await asCentre(pune, () => accounts.list({ standing: "OVERDUE" }));
    expect(puneList.map((r) => r.id)).toContain(ids.account);
  });

  it("numbers receipts per centre and year, and never lets a fee be overpaid", async () => {
    sent.length = 0;
    const first = await asCentre(pune, () =>
      payments.record(actor(), ids.account!, {
        amount: 20000,
        mode: "UPI",
        reference: "UPI-1",
        paidOn: today,
        customFields: { paid_by: "Parent" },
      }),
    );
    expect(first.receiptNo).toBe(`PUNE/${fy}/0001`);
    expect(
      sent.some((n) => n.userId === ids.student && n.eventType === "fees.payment_received"),
    ).toBe(true);
    // Two at once still get different numbers.
    const [b, c] = await Promise.all([
      asCentre(pune, () =>
        payments.record(actor(), ids.account!, { amount: 5000, mode: "CASH", paidOn: today }),
      ),
      asCentre(pune, () =>
        payments.record(actor(), ids.account!, { amount: 5000, mode: "CASH", paidOn: today }),
      ),
    ]);
    expect(new Set([b.receiptNo, c.receiptNo])).toEqual(
      new Set([`PUNE/${fy}/0002`, `PUNE/${fy}/0003`]),
    );
    await expect(
      asCentre(pune, () =>
        payments.record(actor(), ids.account!, { amount: 20000, mode: "CASH", paidOn: today }),
      ),
    ).rejects.toThrow(/more than the ₹15,000 still owed/);
    await expect(
      asCentre(pune, () =>
        payments.record(actor(), ids.account!, { amount: 100, mode: "CHEQUE", paidOn: today }),
      ),
    ).rejects.toThrow(/cheque number/);
    const a = await asCentre(pune, () => accounts.get(ids.account!));
    expect(a).toMatchObject({ paid: 30000, balance: 15000, standing: "OVERDUE", overdue: 5000 });
    ids.receipt = first.id;
    ids.cashReceipt = b.id;
  });

  it("prints a receipt with the client's fields, words and balance", async () => {
    const r = await asCentre(pune, () => payments.receipt(ids.receipt!));
    expect(r.payment.receiptNo).toBe(`PUNE/${fy}/0001`);
    expect(r.amountInWords).toBe("Rupees Twenty Thousand Only");
    expect(r.fields).toEqual([
      { label: "Form no", value: "VDS-101" },
      { label: "Paid by", value: "Parent" },
    ]);
    expect(r.note).toBe("Fees once paid are not refundable.");
    expect(r.account.net).toBe(45000);
    expect(r.organisation.name).toBe(tag);
  });

  it("voids a receipt: the money is owed again and the number is not reused", async () => {
    const v = await asCentre(pune, () => payments.void(actor(), ids.cashReceipt!, "Entered twice"));
    expect(v.status).toBe("VOID");
    const a = await asCentre(pune, () => accounts.get(ids.account!));
    expect(a.balance).toBe(20000);
    const next = await asCentre(pune, () =>
      payments.record(actor(), ids.account!, { amount: 1000, mode: "CASH", paidOn: today }),
    );
    expect(next.receiptNo).toBe(`PUNE/${fy}/0004`);
    const day = await asCentre(pune, () => payments.collection({ from: today, to: today }));
    expect(day.total).toBe(26000);
    expect(day.byMode.find((m) => m.mode === "CASH")).toMatchObject({ amount: 6000, count: 2 });
  });

  it("shows a student their own fees and receipts only", async () => {
    const mine = await asCentre(pune, () => accounts.mine(ids.student!));
    expect(mine.accounts).toHaveLength(1);
    expect(mine.accounts[0]!.payments.length).toBe(4);
    await expect(asCentre(pune, () => payments.receipt(ids.receipt!, ids.other!))).rejects.toThrow(
      /not found/,
    );
    expect((await asCentre(pune, () => accounts.mine(ids.other!))).accounts).toHaveLength(0);
  });

  it("reminds about overdue fees, but not twice in a day", async () => {
    sent.length = 0;
    const first = await asCentre(pune, () => payments.remind(actor(), [ids.account!]));
    expect(first).toEqual({ sent: 1, skipped: 0 });
    expect(sent[0]).toMatchObject({ userId: ids.student, eventType: "fees.overdue" });
    const again = await asCentre(pune, () => payments.remind(actor(), [ids.account!]));
    expect(again).toEqual({ sent: 0, skipped: 1 });
    const dues = await asCentre(pune, () => payments.dues());
    expect(dues.overdue.map((d) => d.accountId)).toContain(ids.account);
    expect(dues.upcoming.some((d) => d.accountId === ids.account)).toBe(false); // 40 days out
  });

  it("sums up a centre for the overview, and every centre for head office", async () => {
    const o = await asCentre(pune, () => payments.overview());
    expect(o.collectedToday).toBe(26000);
    expect(o.outstanding).toBe(19000);
    expect(o.overdueAccounts).toBe(1);
    expect(o.byCentre).toEqual([]);
    const ho = await asHeadOffice(() => payments.overview());
    expect(ho.byCentre.map((c) => [c.name, c.outstanding])).toEqual([
      ["Pune", 19000],
      ["Nashik", 0],
    ]);
  });

  it("won't cut a fee below what's been paid, and moves the schedule with a new discount", async () => {
    await expect(
      asCentre(pune, () =>
        accounts.update(actor(), ids.account!, {
          discount: 30000,
          instalments: [{ label: "All", amount: 20000, dueDate: today }],
        }),
      ),
    ).rejects.toThrow(/already been paid/);
    const a = await asCentre(pune, () =>
      accounts.update(actor(), ids.account!, {
        discount: 10000,
        instalments: [
          { label: "On admission", amount: 20000, dueDate: addDays(today, -60) },
          { label: "Second", amount: 20000, dueDate: addDays(today, 10) },
        ],
      }),
    );
    expect(a).toMatchObject({ net: 40000, balance: 14000, standing: "ON_TRACK", overdue: 0 });
  });
});
