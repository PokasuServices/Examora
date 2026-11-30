import * as crypto from "node:crypto";
import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { currentClientId, runAsSystem, runWithTenant } from "@examora/tenancy";
import type { Prisma } from "@examora/database";
import {
  formatRupees,
  type FeeAccountSummary,
  type FeeCheckoutView,
  type FeeOnlineAvailability,
  type FeeOnlineConfirmInput,
  type FeeOnlineList,
  type FeeOnlineProvider,
  type FeeOnlineResult,
  type FeeOnlineRow,
  type FeeOnlineSettingsInput,
  type FeeOnlineSettingsView,
  type FeeOnlineStatus,
} from "@examora/types";
import type { AppConfig } from "../config/configuration";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { AuditService } from "../audit/audit.service";
import { CentreContext, nameOf } from "../centre/centre-context";
import { SecretBoxService } from "../common/crypto/secret-box";
import { PrismaService } from "../prisma/prisma.service";
import {
  checkoutSignatureOk,
  FeeGatewayService,
  parseFeeWebhook,
  webhookSignatureOk,
  type FeeGatewayKeys,
} from "./fee-gateway.service";
import { FeePaymentsService, PAYABLE_SELECT } from "./fee-payments.service";
import { SUMMARY_INCLUDE, summaryView } from "./fee-views";
import { todayIndia } from "./fees.util";

const PROVIDERS: FeeOnlineProvider[] = ["OFF", "RAZORPAY", "TEST"];
const KEY_ID = /^rzp_(test|live)_[A-Za-z0-9]{6,32}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** At most this many unfinished payments per payer in ten minutes. */
const OPEN_LIMIT = 10;

const PERSON = { select: { id: true, firstName: true, lastName: true, email: true } } as const;
const ROW_INCLUDE = {
  student: PERSON,
  payer: PERSON,
  studentFee: { select: { title: true } },
  institute: { select: { name: true } },
  feePayment: { select: { id: true, receiptNo: true } },
} as const;
type OnlineRow = Prisma.FeeOnlinePaymentGetPayload<{ include: typeof ROW_INCLUDE }>;

type SettingsRow = NonNullable<Awaited<ReturnType<PrismaService["feeSettings"]["findFirst"]>>>;

/** What's due now: the overdue part, or else the next instalment, or the rest. */
export function dueNowOf(a: Pick<FeeAccountSummary, "overdue" | "nextDue" | "balance">): number {
  if (a.overdue > 0) return Math.min(a.overdue, a.balance);
  if (a.nextDue) return Math.min(a.nextDue.amount, a.balance);
  return a.balance;
}

function rowView(r: OnlineRow): FeeOnlineRow {
  return {
    id: r.id,
    status: r.status as FeeOnlineStatus,
    provider: r.provider as FeeOnlineRow["provider"],
    amount: r.amount,
    excess: r.excess,
    gatewayOrderId: r.gatewayOrderId,
    gatewayPaymentId: r.gatewayPaymentId,
    failureReason: r.failureReason,
    student: { id: r.student.id, name: nameOf(r.student) },
    payer: r.payer
      ? { id: r.payer.id, name: nameOf(r.payer), isParent: r.payer.id !== r.studentId }
      : null,
    accountId: r.studentFeeId,
    accountTitle: r.studentFee.title,
    instituteName: r.institute.name,
    receipt: r.feePayment,
    createdAt: r.createdAt.toISOString(),
    paidAt: r.paidAt?.toISOString() ?? null,
  };
}

/**
 * Students and parents paying fees online (phase 8, ADR-0031). Money goes to
 * the client's own Razorpay account. A payment counts only once the gateway's
 * signature checks out (from the checkout, the webhook, or a staff "check
 * with Razorpay"); each of those can arrive first, and settling is idempotent.
 */
@Injectable()
export class FeeOnlineService {
  private readonly logger = new Logger(FeeOnlineService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: CentreContext,
    private readonly payments: FeePaymentsService,
    private readonly gateway: FeeGatewayService,
    private readonly box: SecretBoxService,
    private readonly configService: ConfigService,
    private readonly audit: AuditService,
  ) {}

  private get app() {
    return this.configService.getOrThrow<AppConfig>("app");
  }

  /** Practice payments never exist on the live site. */
  private testAllowed() {
    return this.app.nodeEnv !== "production";
  }

  private settingsRow() {
    return this.prisma.feeSettings.findFirst({});
  }

  private keys(s: SettingsRow | null): FeeGatewayKeys {
    if (!s?.razorpayKeyId || !s.razorpayKeySecret)
      throw new BadRequestException("The Razorpay keys aren't saved in fee settings");
    return { keyId: s.razorpayKeyId, keySecret: this.box.open(s.razorpayKeySecret) };
  }

  // --------------------------------------------------------------- settings

  async settings(): Promise<FeeOnlineSettingsView> {
    const s = await this.settingsRow();
    const { apiPublicUrl, globalPrefix } = this.app;
    return {
      provider: (s?.onlineProvider ?? "OFF") as FeeOnlineProvider,
      anyAmount: s?.onlineAnyAmount ?? true,
      razorpayKeyId: s?.razorpayKeyId ?? null,
      hasKeySecret: !!s?.razorpayKeySecret,
      hasWebhookSecret: !!s?.razorpayWebhookSecret,
      webhookUrl: `${apiPublicUrl}/${globalPrefix}/fees/online/webhook/${currentClientId()}`,
      testAvailable: this.testAllowed(),
    };
  }

  async updateSettings(
    actorId: string,
    input: FeeOnlineSettingsInput,
  ): Promise<FeeOnlineSettingsView> {
    if (this.ctx.own())
      throw new ForbiddenException("Only head office can change this for the organisation");
    const s = await this.settingsRow();
    const provider = input.provider ?? ((s?.onlineProvider ?? "OFF") as FeeOnlineProvider);
    if (!PROVIDERS.includes(provider)) throw new BadRequestException("Pick how to take payments");
    if (provider === "TEST" && !this.testAllowed())
      throw new BadRequestException("Practice mode isn't available on the live site");

    const keyId =
      input.razorpayKeyId === undefined
        ? (s?.razorpayKeyId ?? null)
        : input.razorpayKeyId?.trim() || null;
    if (keyId && !KEY_ID.test(keyId))
      throw new BadRequestException("A Razorpay key id looks like rzp_live_… or rzp_test_…");
    const secret = input.razorpayKeySecret?.trim() || null;
    const hook = input.razorpayWebhookSecret?.trim() || null;
    if (keyId && keyId !== s?.razorpayKeyId && !secret)
      throw new BadRequestException("Enter the key secret that goes with the new key id");
    if (provider === "RAZORPAY") {
      if (!keyId || !(secret || s?.razorpayKeySecret))
        throw new BadRequestException("Enter the Razorpay key id and key secret first");
      // Test keys take pretend money: on the live site that would hand out
      // real receipts for nothing.
      if (!this.testAllowed() && keyId.startsWith("rzp_test_"))
        throw new BadRequestException("Use your live Razorpay keys (rzp_live_…) on the live site");
    }

    const data = {
      onlineProvider: provider,
      ...(input.anyAmount === undefined ? {} : { onlineAnyAmount: input.anyAmount }),
      razorpayKeyId: keyId,
      ...(secret ? { razorpayKeySecret: this.box.seal(secret) } : {}),
      ...(hook ? { razorpayWebhookSecret: this.box.seal(hook) } : {}),
      // No key id, no secrets to keep.
      ...(keyId ? {} : { razorpayKeySecret: null, razorpayWebhookSecret: null }),
    };
    await this.prisma.feeSettings.upsert({
      where: { clientId: currentClientId() },
      create: { clientId: currentClientId(), ...data },
      update: data,
    });
    await this.audit.record({
      actorId,
      action: "fees.online_settings_updated",
      entityType: "FeeSettings",
      entityId: currentClientId(),
      // Never the secrets themselves.
      after: {
        provider,
        anyAmount: input.anyAmount,
        razorpayKeyId: keyId,
        keySecretChanged: !!secret,
        webhookSecretChanged: !!hook,
      },
    });
    return this.settings();
  }

  /** Whether students and parents can pay online right now. */
  async availability(): Promise<FeeOnlineAvailability | null> {
    const s = await this.settingsRow();
    if (!s) return null;
    if (s.onlineProvider === "RAZORPAY" && s.razorpayKeyId && s.razorpayKeySecret)
      return { provider: "RAZORPAY", anyAmount: s.onlineAnyAmount };
    if (s.onlineProvider === "TEST" && this.testAllowed())
      return { provider: "TEST", anyAmount: s.onlineAnyAmount };
    return null;
  }

  // ------------------------------------------------------------ the payer

  /** Opens a payment for `studentId`'s fee account, paid by `payerId`. */
  async start(
    payerId: string,
    studentId: string,
    accountId: string,
    amount: number,
  ): Promise<FeeCheckoutView> {
    const online = await this.availability();
    if (!online)
      throw new BadRequestException(
        "Online payment isn't turned on. Please pay at the centre's office.",
      );
    const account = await this.prisma.studentFee.findFirst({
      where: { id: accountId, studentId },
      include: SUMMARY_INCLUDE,
    });
    if (!account) throw new NotFoundException("Fee account not found");
    if (account.status !== "ACTIVE") throw new BadRequestException("This fee account is cancelled");
    const sum = summaryView(account);
    if (sum.balance <= 0) throw new BadRequestException("This fee is already paid in full");
    if (!Number.isInteger(amount) || amount < 1)
      throw new BadRequestException("Enter an amount in whole rupees");
    if (amount > sum.balance)
      throw new BadRequestException(`That's more than the ${formatRupees(sum.balance)} still owed`);
    if (!online.anyAmount && amount !== sum.balance && amount !== dueNowOf(sum))
      throw new BadRequestException("Pay what's due now or the whole balance");

    const open = await this.prisma.feeOnlinePayment.count({
      where: {
        payerId,
        status: "CREATED",
        createdAt: { gte: new Date(Date.now() - 10 * 60_000) },
      },
    });
    if (open >= OPEN_LIMIT)
      throw new HttpException(
        "Too many payments started. Please wait a few minutes.",
        HttpStatus.TOO_MANY_REQUESTS,
      );

    const id = crypto.randomUUID();
    const studentName = nameOf(account.student);
    const gatewayOrderId =
      online.provider === "RAZORPAY"
        ? await this.gateway.createOrder(this.keys(await this.settingsRow()), {
            amount,
            receipt: id,
            notes: { student: studentName, fee: account.title.slice(0, 200), examora: id },
          })
        : `test_order_${crypto.randomBytes(8).toString("hex")}`;
    await this.prisma.feeOnlinePayment.create({
      data: {
        id,
        instituteId: account.instituteId,
        studentFeeId: account.id,
        studentId,
        payerId,
        amount,
        provider: online.provider,
        gatewayOrderId,
      },
    });
    const [client, payer] = await Promise.all([
      this.prisma.client.findUnique({ where: { id: currentClientId() }, select: { name: true } }),
      this.prisma.user.findFirst({
        where: { id: payerId },
        select: { firstName: true, lastName: true, email: true, phone: true },
      }),
    ]);
    return {
      id,
      provider: online.provider,
      keyId: online.provider === "RAZORPAY" ? (await this.settingsRow())!.razorpayKeyId : null,
      gatewayOrderId,
      amount,
      currency: "INR",
      organisation: client?.name ?? "Fees",
      description: `${account.title} — ${studentName}`,
      prefill: {
        name: payer ? nameOf(payer) : studentName,
        email: payer?.email ?? "",
        phone: payer?.phone ?? null,
      },
    };
  }

  /** The checkout came back: check Razorpay's signature, then issue the receipt. */
  async confirm(
    studentId: string,
    id: string,
    input: FeeOnlineConfirmInput,
  ): Promise<FeeOnlineResult> {
    const row = await this.prisma.feeOnlinePayment.findFirst({ where: { id, studentId } });
    if (!row) throw new NotFoundException("Payment not found");
    if (row.status !== "PAID") {
      if (row.provider === "TEST") {
        if (!this.testAllowed()) throw new BadRequestException("Practice payments are off");
        await this.settle(row.id, `test_pay_${crypto.randomBytes(6).toString("hex")}`);
      } else {
        if (!input.gatewayPaymentId || !input.signature)
          throw new BadRequestException("The payment details are missing");
        const { keySecret } = this.keys(await this.settingsRow());
        if (
          !checkoutSignatureOk(
            row.gatewayOrderId,
            input.gatewayPaymentId,
            input.signature,
            keySecret,
          )
        )
          throw new BadRequestException(
            "We couldn't confirm this payment. If money left your account, the centre will see it shortly.",
          );
        await this.settle(row.id, input.gatewayPaymentId);
      }
    }
    return this.result(studentId, id);
  }

  /** A practice payment the payer chose to fail, to see what that looks like. */
  async decline(studentId: string, id: string): Promise<FeeOnlineResult> {
    const row = await this.prisma.feeOnlinePayment.findFirst({ where: { id, studentId } });
    if (!row) throw new NotFoundException("Payment not found");
    if (row.provider !== "TEST")
      throw new BadRequestException("Only practice payments can be declined here");
    await this.prisma.feeOnlinePayment.updateMany({
      where: { id, status: "CREATED" },
      data: { status: "FAILED", failureReason: "Declined (practice payment)" },
    });
    return this.result(studentId, id);
  }

  async result(studentId: string, id: string): Promise<FeeOnlineResult> {
    const row = await this.prisma.feeOnlinePayment.findFirst({
      where: { id, studentId },
      include: { feePayment: { select: { id: true, receiptNo: true } } },
    });
    if (!row) throw new NotFoundException("Payment not found");
    return {
      id: row.id,
      status: row.status as FeeOnlineStatus,
      amount: row.amount,
      paymentId: row.feePayment?.id ?? null,
      receiptNo: row.feePayment?.receiptNo ?? null,
      excess: row.excess,
      failureReason: row.failureReason,
    };
  }

  // ------------------------------------------------------------- settling

  /**
   * Marks the payment paid and issues its receipt, in one transaction. Only
   * the first caller wins; the rest (a second webhook, the checkout after the
   * webhook) find nothing to do. Returns whether this call settled it.
   */
  async settle(id: string, gatewayPaymentId: string): Promise<boolean> {
    const done = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.feeOnlinePayment.updateMany({
        where: { id, status: { in: ["CREATED", "FAILED"] } },
        data: { status: "PAID", gatewayPaymentId, paidAt: new Date(), failureReason: null },
      });
      if (!claimed.count) return null;
      const row = await tx.feeOnlinePayment.findFirstOrThrow({ where: { id } });
      const account = await tx.studentFee.findFirstOrThrow({
        where: { id: row.studentFeeId },
        select: PAYABLE_SELECT,
      });
      const receipt = await this.payments.insertPayment(tx, account, {
        amount: row.amount,
        mode: "ONLINE",
        reference: gatewayPaymentId,
        paidOn: todayIndia(),
        notes: null,
        customFields: {},
        recordedById: row.payerId,
        allowExcess: true,
      });
      await tx.feeOnlinePayment.update({
        where: { id },
        data: { feePaymentId: receipt.id, excess: receipt.excess },
      });
      return { receipt, account, payerId: row.payerId };
    });
    if (!done) return false;
    await this.payments.afterRecorded(done.payerId, done.receipt.id, done.account);
    if (done.receipt.excess > 0) {
      this.logger.warn(`Online fee payment ${id} paid ${done.receipt.excess} beyond the balance`);
      await this.audit.record({
        action: "fees.online_overpaid",
        entityType: "FeeOnlinePayment",
        entityId: id,
        after: { excess: done.receipt.excess, receiptNo: done.receipt.receiptNo },
      });
    }
    return true;
  }

  /**
   * Razorpay calls this for the client's account. Its signature, under the
   * client's own webhook secret, is the only authorisation (no session).
   */
  async webhook(clientId: string, raw: Buffer, signature: string | undefined): Promise<void> {
    if (!UUID.test(clientId) || !signature) throw new UnauthorizedException("Invalid signature");
    const settings = await runAsSystem(() =>
      this.prisma.feeSettings.findFirst({ where: { clientId } }),
    );
    if (!settings?.razorpayWebhookSecret) throw new UnauthorizedException("Invalid signature");
    if (!webhookSignatureOk(raw, signature, this.box.open(settings.razorpayWebhookSecret)))
      throw new UnauthorizedException("Invalid signature");

    const ev = parseFeeWebhook(raw);
    if (!ev.orderId) return;
    await runWithTenant(clientId, null, async () => {
      const row = await this.prisma.feeOnlinePayment.findFirst({
        where: { gatewayOrderId: ev.orderId! },
      });
      if (!row) return; // Not a fee payment (the same account may sell other things).
      if ((ev.event === "payment.captured" || ev.event === "order.paid") && ev.paymentId) {
        await this.settle(row.id, ev.paymentId);
      } else if (ev.event === "payment.failed") {
        await this.prisma.feeOnlinePayment.updateMany({
          where: { id: row.id, status: "CREATED" },
          data: {
            status: "FAILED",
            gatewayPaymentId: ev.paymentId,
            failureReason: ev.reason ?? "The payment failed",
          },
        });
      }
    });
  }

  // ---------------------------------------------------------------- staff

  async list(f: { status?: string; instituteId?: string }): Promise<FeeOnlineList> {
    const where: Prisma.FeeOnlinePaymentWhereInput = {
      ...(f.instituteId ? { instituteId: f.instituteId } : {}),
      ...(f.status === "REFUND"
        ? { excess: { gt: 0 } }
        : f.status && f.status !== "ALL"
          ? { status: f.status }
          : {}),
    };
    const rows = await this.prisma.feeOnlinePayment.findMany({
      where,
      include: ROW_INCLUDE,
      orderBy: { createdAt: "desc" },
      take: 500,
    });
    const paid = rows.filter((r) => r.status === "PAID");
    return {
      rows: rows.map(rowView),
      paid: paid.reduce((s, r) => s + r.amount, 0),
      toRefund: paid.reduce((s, r) => s + r.excess, 0),
    };
  }

  private async one(id: string): Promise<FeeOnlineRow> {
    const row = await this.prisma.feeOnlinePayment.findFirst({
      where: { id },
      include: ROW_INCLUDE,
    });
    if (!row) throw new NotFoundException("Payment not found");
    return rowView(row);
  }

  /** For one that never came back: ask Razorpay what happened. */
  async check(actorId: string, id: string): Promise<FeeOnlineRow> {
    const row = await this.prisma.feeOnlinePayment.findFirst({ where: { id } });
    if (!row) throw new NotFoundException("Payment not found");
    if (row.provider === "RAZORPAY" && row.status !== "PAID") {
      const state = await this.gateway.orderState(
        this.keys(await this.settingsRow()),
        row.gatewayOrderId,
      );
      if (state.status === "PAID") {
        await this.settle(id, state.paymentId);
        await this.audit.record({
          actorId,
          action: "fees.online_checked",
          entityType: "FeeOnlinePayment",
          entityId: id,
          after: { found: "PAID" },
        });
      } else if (state.status === "FAILED") {
        await this.prisma.feeOnlinePayment.updateMany({
          where: { id, status: "CREATED" },
          data: {
            status: "FAILED",
            gatewayPaymentId: state.paymentId,
            failureReason: state.reason,
          },
        });
      }
    }
    return this.one(id);
  }
}
