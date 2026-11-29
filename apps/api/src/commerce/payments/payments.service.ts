import { Inject, Injectable, Logger, UnauthorizedException } from "@nestjs/common";
import { runAsSystem, runWithTenant } from "@examora/tenancy";
import type { Prisma } from "@examora/database";
import { AuditService } from "../../audit/audit.service";
import { EnrollmentService } from "../../enrollment/enrollment.service";
import { NotificationsService } from "../../notifications/notifications.service";
import { PrismaService } from "../../prisma/prisma.service";
import { CouponsService } from "../coupons/coupons.service";
import { PAYMENT_GATEWAY_PORT, type PaymentGatewayPort } from "../payment-gateway.port";

const SUCCESS_EVENTS = new Set(["payment.captured", "order.paid"]);
const FAILURE_EVENTS = new Set(["payment.failed"]);

/**
 * Only a verified webhook can move a Payment/Order to a paid state — a
 * client-side callback is never trusted (SRS-02 Table 6, ADR-0018).
 * Idempotent by gatewayPaymentId: a duplicate or forged-but-valid-looking
 * replay for an already-processed payment is a no-op.
 */
@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly enrollmentService: EnrollmentService,
    private readonly couponsService: CouponsService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    @Inject(PAYMENT_GATEWAY_PORT) private readonly gateway: PaymentGatewayPort,
  ) {}

  async handleWebhook(
    rawBody: Buffer | string,
    signatureHeader: string | undefined,
  ): Promise<void> {
    if (!signatureHeader || !this.gateway.verifyWebhookSignature(rawBody, signatureHeader)) {
      throw new UnauthorizedException("Invalid webhook signature");
    }

    const event = this.gateway.parseWebhookEvent(rawBody);
    // The gateway doesn't say which client the order is for: find it across
    // clients, then handle the rest of the webhook as that client.
    const payment = await runAsSystem(() =>
      this.prisma.payment.findFirst({
        where: { gatewayOrderId: event.gatewayOrderId },
        include: { order: { include: { coupon: true } } },
      }),
    );
    if (!payment) {
      this.logger.warn(`Webhook for unknown gateway order ${event.gatewayOrderId}`);
      return;
    }
    await runWithTenant(payment.clientId, null, () => this.applyWebhook(event, payment));
  }

  private async applyWebhook(
    event: ReturnType<PaymentGatewayPort["parseWebhookEvent"]>,
    payment: Prisma.PaymentGetPayload<{ include: { order: { include: { coupon: true } } } }>,
  ): Promise<void> {
    // Idempotent: this exact payment has already been finalized.
    if (payment.gatewayPaymentId === event.gatewayPaymentId && payment.status !== "CREATED") {
      return;
    }

    if (SUCCESS_EVENTS.has(event.event)) {
      await this.markCaptured(payment.id, event.gatewayPaymentId, payment.order);
    } else if (FAILURE_EVENTS.has(event.event)) {
      await this.markFailed(payment.id, event.gatewayPaymentId, payment.order);
    } else {
      this.logger.warn(`Unhandled webhook event type: ${event.event}`);
    }
  }

  private async markCaptured(
    paymentId: string,
    gatewayPaymentId: string,
    order: Prisma.OrderGetPayload<{ include: { coupon: true } }>,
  ): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.payment.update({
        where: { id: paymentId },
        data: { gatewayPaymentId, status: "CAPTURED", verifiedAt: new Date() },
      }),
      this.prisma.order.update({ where: { id: order.id }, data: { status: "PAID" } }),
    ]);

    await this.enrollmentService.grantFromOrder(order.userId, order.courseId, order.id);
    if (order.couponId) {
      await this.couponsService.recordRedemption(order.couponId);
    }
    await this.issueInvoice(order.id, Number(order.totalAmount), order.currency);

    await this.auditService.record({
      action: "commerce.payment_captured",
      entityType: "Order",
      entityId: order.id,
      after: { userId: order.userId, courseId: order.courseId, amount: Number(order.totalAmount) },
    });

    await this.notificationsService.enqueue({
      userId: order.userId,
      eventType: "commerce.payment_success",
      category: "commerce",
      title: "Payment received",
      body: `We received your payment of ${order.currency} ${Number(order.totalAmount).toFixed(2)}. Your invoice is ready.`,
      data: { orderId: order.id, amount: Number(order.totalAmount), currency: order.currency },
      channels: ["EMAIL"],
      isTransactional: true,
    });
  }

  private async markFailed(
    paymentId: string,
    gatewayPaymentId: string,
    order: Prisma.OrderGetPayload<{ include: { coupon: true } }>,
  ): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.payment.update({
        where: { id: paymentId },
        data: { gatewayPaymentId, status: "FAILED" },
      }),
      this.prisma.order.update({ where: { id: order.id }, data: { status: "FAILED" } }),
    ]);
    await this.auditService.record({
      action: "commerce.payment_failed",
      entityType: "Order",
      entityId: order.id,
    });

    await this.notificationsService.enqueue({
      userId: order.userId,
      eventType: "commerce.payment_failed",
      category: "commerce",
      title: "Payment failed",
      body: "Your payment could not be completed. Please try checking out again.",
      data: { orderId: order.id },
      channels: ["EMAIL"],
      isTransactional: true,
    });
  }

  private async issueInvoice(orderId: string, amount: number, currency: string): Promise<void> {
    // Invoice numbers are unique across the platform, so count every client's.
    const count = await runAsSystem(() => this.prisma.invoice.count());
    const invoiceNumber = `INV-${String(count + 1).padStart(6, "0")}`;
    await this.prisma.invoice.create({
      data: { orderId, invoiceNumber, amount, currency },
    });
  }

  async listMine(userId: string, params: { page: number; pageSize: number }) {
    const where: Prisma.PaymentWhereInput = { order: { userId } };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.payment.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (params.page - 1) * params.pageSize,
        take: params.pageSize,
      }),
      this.prisma.payment.count({ where }),
    ]);
    return { items, total };
  }
}
