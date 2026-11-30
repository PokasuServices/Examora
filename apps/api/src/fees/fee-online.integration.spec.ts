import { randomUUID } from "node:crypto";
import type { ConfigService } from "@nestjs/config";
import { runAsSystem, runWithTenant } from "@examora/tenancy";
import type { RoleName } from "@examora/types";
import type { AuditService } from "../audit/audit.service";
import { CentreContext } from "../centre/centre-context";
import { SecretBoxService } from "../common/crypto/secret-box";
import type { GuardiansService } from "../guardians/guardians.service";
import type { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { TenancyService } from "../tenancy/tenancy.service";
import { FeeAccountsService } from "./fee-accounts.service";
import { FeeConfigService } from "./fee-config.service";
import {
  checkoutSignature,
  type FeeGatewayService,
  type GatewayPaymentState,
} from "./fee-gateway.service";
import { FeeOnlineService } from "./fee-online.service";
import { FeePaymentsService } from "./fee-payments.service";
import { addDays, todayIndia } from "./fees.util";
import * as crypto from "node:crypto";

describe("online fee payment (integration)", () => {
  const prisma = new PrismaService();
  const tenancy = new TenancyService(prisma);
  const sent: { userId: string; title: string }[] = [];
  const notifications = {
    enqueue: async (n: { userId: string; title: string }) => {
      sent.push(n);
    },
  } as unknown as NotificationsService;
  const audit = { record: async () => undefined } as unknown as AuditService;
  const guardians = { tell: async () => 0 } as unknown as GuardiansService;
  const appConfig = {
    nodeEnv: "test",
    apiPublicUrl: "https://api.example.test",
    globalPrefix: "api/v1",
    secretsKey: "a-secrets-key-for-tests-only-0123456789",
    auth: { accessSecret: "x".repeat(32) },
  };
  const configService = { getOrThrow: () => appConfig } as unknown as ConfigService;
  const box = new SecretBoxService(configService);

  // Razorpay stand-in: orders are numbered; lookups answer what we set.
  let orderNo = 0;
  let lookup: GatewayPaymentState = { status: "PENDING" };
  const gateway = {
    createOrder: async () => `order_spec${++orderNo}`,
    orderState: async () => lookup,
  } as unknown as FeeGatewayService;

  const ctx = new CentreContext(prisma, tenancy, notifications);
  const config = new FeeConfigService(prisma, ctx, audit);
  const accounts = new FeeAccountsService(prisma, ctx, config, audit);
  const payments = new FeePaymentsService(prisma, ctx, config, notifications, audit, guardians);
  const online = new FeeOnlineService(prisma, ctx, payments, gateway, box, configService, audit);

  const tag = `online-spec-${Date.now()}`;
  const clientId = randomUUID();
  const pune = randomUUID();
  const ids: Record<string, string> = {};
  let roleIds: Map<string, string>;
  const today = todayIndia();
  const KEY_SECRET = "spec_key_secret_abcdef";
  const HOOK_SECRET = "spec_webhook_secret_123";

  const asHeadOffice = <T>(fn: () => Promise<T>) => runWithTenant(clientId, null, fn);
  const asCentre = <T>(fn: () => Promise<T>) => runWithTenant(clientId, pune, fn);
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
  const newAccount = async (studentKey: string) =>
    (
      await asCentre(() =>
        accounts.create(ids.coord!, {
          studentId: ids[studentKey]!,
          title: "NID 2027",
          items: [{ label: "Tuition", amount: 30000 }],
          startDate: addDays(today, -40),
          instalments: [
            { label: "First", amount: 10000, dueDate: addDays(today, -30) },
            { label: "Second", amount: 10000, dueDate: addDays(today, 10) },
            { label: "Third", amount: 10000, dueDate: addDays(today, 60) },
          ],
        }),
      )
    ).id;
  const receiptsOf = (accountId: string) =>
    asCentre(() => prisma.feePayment.findMany({ where: { studentFeeId: accountId } }));
  const hookBody = (event: string, orderId: string, paymentId: string) =>
    Buffer.from(
      JSON.stringify({
        event,
        payload: { payment: { entity: { id: paymentId, order_id: orderId } } },
      }),
    );
  const sign = (raw: Buffer) => crypto.createHmac("sha256", HOOK_SECRET).update(raw).digest("hex");

  beforeAll(async () => {
    roleIds = new Map((await prisma.role.findMany()).map((r) => [r.name, r.id]));
    await prisma.client.create({ data: { id: clientId, name: tag, slug: tag } });
    await prisma.institute.create({
      data: { id: pune, clientId, name: "Pune", code: "pune", isMain: true },
    });
    await person("coord", "COORDINATOR", pune);
    await person("admin", "ADMINISTRATOR", null);
    await person("student", "STUDENT", pune);
    await person("other", "STUDENT", pune);
    await person("parent", "GUARDIAN", pune);
  });

  afterAll(async () => {
    await runAsSystem(async () => {
      await prisma.feeOnlinePayment.deleteMany({ where: { clientId } });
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

  it("is off until head office turns it on; a centre can't", async () => {
    expect(await asCentre(() => online.availability())).toBeNull();
    await expect(
      asCentre(() => online.updateSettings(ids.coord!, { provider: "TEST" })),
    ).rejects.toThrow(/Only head office/);
    await expect(
      asHeadOffice(() => online.updateSettings(ids.admin!, { provider: "RAZORPAY" })),
    ).rejects.toThrow(/key id and key secret/);
    const s = await asHeadOffice(() => online.updateSettings(ids.admin!, { provider: "TEST" }));
    expect(s.provider).toBe("TEST");
    expect(s.webhookUrl).toBe(`https://api.example.test/api/v1/fees/online/webhook/${clientId}`);
    expect(await asCentre(() => online.availability())).toEqual({
      provider: "TEST",
      anyAmount: true,
    });
  });

  it("takes a practice payment and issues an ONLINE receipt recorded as the payer", async () => {
    ids.account = await newAccount("student");
    await expect(
      asCentre(() => online.start(ids.student!, ids.student!, ids.account!, 30001)),
    ).rejects.toThrow(/more than/);
    // Someone else's fee account is out of reach.
    await expect(
      asCentre(() => online.start(ids.other!, ids.other!, ids.account!, 100)),
    ).rejects.toThrow(/not found/);

    const checkout = await asCentre(() =>
      online.start(ids.parent!, ids.student!, ids.account!, 10000),
    );
    expect(checkout).toMatchObject({ provider: "TEST", amount: 10000, keyId: null });
    expect(checkout.prefill.name).toBe("parent");

    sent.length = 0;
    const r = await asCentre(() => online.confirm(ids.student!, checkout.id, {}));
    expect(r).toMatchObject({ status: "PAID", amount: 10000, excess: 0 });
    expect(r.receiptNo).toMatch(/^PUNE\//);
    const again = await asCentre(() => online.confirm(ids.student!, checkout.id, {}));
    expect(again.paymentId).toBe(r.paymentId);

    const receipts = await receiptsOf(ids.account!);
    expect(receipts).toHaveLength(1);
    expect(receipts[0]).toMatchObject({ mode: "ONLINE", amount: 10000, recordedById: ids.parent });
    expect(sent.some((n) => n.userId === ids.student && n.title === "Fee payment received")).toBe(
      true,
    );
  });

  it("lets a practice payment fail, and keeps the fee unpaid", async () => {
    const c = await asCentre(() => online.start(ids.student!, ids.student!, ids.account!, 500));
    const r = await asCentre(() => online.decline(ids.student!, c.id));
    expect(r).toMatchObject({ status: "FAILED", paymentId: null });
    expect(await receiptsOf(ids.account!)).toHaveLength(1);
  });

  it("allows only what's due now or the whole balance when typed amounts are off", async () => {
    await asHeadOffice(() => online.updateSettings(ids.admin!, { anyAmount: false }));
    // First instalment is paid; the second (₹10,000, not yet due) is due now.
    await expect(
      asCentre(() => online.start(ids.student!, ids.student!, ids.account!, 4000)),
    ).rejects.toThrow(/due now or the whole balance/);
    await asCentre(() => online.start(ids.student!, ids.student!, ids.account!, 10000));
    await asCentre(() => online.start(ids.student!, ids.student!, ids.account!, 20000));
    await asHeadOffice(() => online.updateSettings(ids.admin!, { anyAmount: true }));
  });

  it("stores the client's Razorpay secrets encrypted and never shows them", async () => {
    await expect(
      asHeadOffice(() =>
        online.updateSettings(ids.admin!, { provider: "RAZORPAY", razorpayKeyId: "nope" }),
      ),
    ).rejects.toThrow(/rzp_live_/);
    const s = await asHeadOffice(() =>
      online.updateSettings(ids.admin!, {
        provider: "RAZORPAY",
        razorpayKeyId: "rzp_test_Spec1234",
        razorpayKeySecret: KEY_SECRET,
        razorpayWebhookSecret: HOOK_SECRET,
      }),
    );
    expect(s).toMatchObject({ hasKeySecret: true, hasWebhookSecret: true });
    expect(JSON.stringify(s)).not.toContain(KEY_SECRET);
    const row = await runAsSystem(() => prisma.feeSettings.findFirst({ where: { clientId } }));
    expect(row!.razorpayKeySecret).not.toContain(KEY_SECRET);
    expect(box.open(row!.razorpayKeySecret!)).toBe(KEY_SECRET);
    // A new key id needs its own secret.
    await expect(
      asHeadOffice(() => online.updateSettings(ids.admin!, { razorpayKeyId: "rzp_test_Other999" })),
    ).rejects.toThrow(/key secret/);
  });

  it("accepts a Razorpay checkout only with a valid signature", async () => {
    const c = await asCentre(() => online.start(ids.student!, ids.student!, ids.account!, 2000));
    expect(c).toMatchObject({ provider: "RAZORPAY", keyId: "rzp_test_Spec1234" });
    expect(c.gatewayOrderId).toMatch(/^order_spec/);
    await expect(
      asCentre(() =>
        online.confirm(ids.student!, c.id, { gatewayPaymentId: "pay_1", signature: "forged" }),
      ),
    ).rejects.toThrow(/couldn't confirm/);
    const r = await asCentre(() =>
      online.confirm(ids.student!, c.id, {
        gatewayPaymentId: "pay_1",
        signature: checkoutSignature(c.gatewayOrderId, "pay_1", KEY_SECRET),
      }),
    );
    expect(r).toMatchObject({ status: "PAID", amount: 2000 });
    // Razorpay's webhook for the same payment arrives later: nothing more happens.
    const raw = hookBody("payment.captured", c.gatewayOrderId, "pay_1");
    await online.webhook(clientId, raw, sign(raw));
    expect((await receiptsOf(ids.account!)).filter((p) => p.reference === "pay_1")).toHaveLength(1);
  });

  it("settles from the webhook alone, once, and refuses a bad signature", async () => {
    const c = await asCentre(() => online.start(ids.student!, ids.student!, ids.account!, 3000));
    const raw = hookBody("payment.captured", c.gatewayOrderId, "pay_2");
    await expect(online.webhook(clientId, raw, "bad")).rejects.toThrow(/Invalid signature/);
    await expect(online.webhook(randomUUID(), raw, sign(raw))).rejects.toThrow(/Invalid signature/);
    // Captured and order.paid both arrive, at the same moment.
    const paid = hookBody("order.paid", c.gatewayOrderId, "pay_2");
    await Promise.all([
      online.webhook(clientId, raw, sign(raw)),
      online.webhook(clientId, paid, sign(paid)),
    ]);
    const mine = (await receiptsOf(ids.account!)).filter((p) => p.reference === "pay_2");
    expect(mine).toHaveLength(1);
    expect(await asCentre(() => online.result(ids.student!, c.id))).toMatchObject({
      status: "PAID",
    });
  });

  it("records a failed attempt, and still settles if a retry succeeds", async () => {
    const c = await asCentre(() => online.start(ids.student!, ids.student!, ids.account!, 1000));
    const failed = hookBody("payment.failed", c.gatewayOrderId, "pay_3");
    await online.webhook(clientId, failed, sign(failed));
    expect(await asCentre(() => online.result(ids.student!, c.id))).toMatchObject({
      status: "FAILED",
    });
    const ok = hookBody("payment.captured", c.gatewayOrderId, "pay_4");
    await online.webhook(clientId, ok, sign(ok));
    expect(await asCentre(() => online.result(ids.student!, c.id))).toMatchObject({
      status: "PAID",
    });
  });

  it("flags money paid beyond the balance for a refund", async () => {
    const acc = await newAccount("other");
    const c = await asCentre(() => online.start(ids.other!, ids.other!, acc, 30000));
    // Meanwhile the family pays ₹5,000 in cash at the office.
    await asCentre(() =>
      payments.record(ids.coord!, acc, { amount: 5000, mode: "CASH", paidOn: today }),
    );
    lookup = { status: "PAID", paymentId: "pay_5" };
    const row = await asCentre(() => online.check(ids.coord!, c.id));
    expect(row).toMatchObject({ status: "PAID", excess: 5000 });
    expect(row.receipt?.receiptNo).toBeTruthy();
    const list = await asCentre(() => online.list({ status: "REFUND" }));
    expect(list.rows.map((r) => r.id)).toEqual([c.id]);
    expect(list.toRefund).toBe(5000);
    const fees = await asCentre(() => accounts.mine(ids.other!));
    expect(fees.accounts[0]).toMatchObject({ balance: 0, standing: "PAID_UP" });
  });
});
