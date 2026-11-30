import * as crypto from "node:crypto";
import { BadGatewayException, Injectable, Logger } from "@nestjs/common";
import Razorpay from "razorpay";

/** A client's own Razorpay keys (decrypted, never logged). */
export interface FeeGatewayKeys {
  keyId: string;
  keySecret: string;
}

export type GatewayPaymentState =
  | { status: "PAID"; paymentId: string }
  | { status: "FAILED"; paymentId: string; reason: string }
  | { status: "PENDING" };

const hmac = (secret: string, data: Buffer | string) =>
  crypto.createHmac("sha256", secret).update(data).digest("hex");

function sameHex(expected: string, actual: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(actual);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Razorpay Checkout's signature: HMAC-SHA256("order_id|payment_id", key secret). */
export const checkoutSignature = (orderId: string, paymentId: string, keySecret: string) =>
  hmac(keySecret, `${orderId}|${paymentId}`);

export const checkoutSignatureOk = (
  orderId: string,
  paymentId: string,
  signature: string,
  keySecret: string,
) => sameHex(checkoutSignature(orderId, paymentId, keySecret), signature);

/** A webhook's X-Razorpay-Signature: HMAC-SHA256(raw body, webhook secret). */
export const webhookSignatureOk = (raw: Buffer | string, signature: string, secret: string) =>
  sameHex(hmac(secret, raw), signature);

/** The parts of a Razorpay webhook fees care about. */
export function parseFeeWebhook(raw: Buffer | string): {
  event: string;
  orderId: string | null;
  paymentId: string | null;
  reason: string | null;
} {
  const body = JSON.parse(raw.toString()) as {
    event?: string;
    payload?: {
      payment?: { entity?: { id?: string; order_id?: string; error_description?: string } };
      order?: { entity?: { id?: string } };
    };
  };
  const payment = body.payload?.payment?.entity;
  return {
    event: body.event ?? "",
    orderId: payment?.order_id ?? body.payload?.order?.entity?.id ?? null,
    paymentId: payment?.id ?? null,
    reason: payment?.error_description ?? null,
  };
}

/**
 * Talks to the client's own Razorpay account (ADR-0031): fees go straight to
 * the client, never through Examora. Separate from the store's gateway
 * (ADR-0018), which uses the platform's account.
 */
@Injectable()
export class FeeGatewayService {
  private readonly logger = new Logger(FeeGatewayService.name);

  private client(keys: FeeGatewayKeys) {
    return new Razorpay({ key_id: keys.keyId, key_secret: keys.keySecret });
  }

  private fail(e: unknown, what: string): never {
    const err = e as { statusCode?: number; error?: { description?: string } };
    this.logger.warn(
      `Razorpay ${what} failed: ${err.statusCode ?? ""} ${err.error?.description ?? e}`,
    );
    throw new BadGatewayException(
      err.statusCode === 401
        ? "The centre's payment account isn't set up correctly. Please pay at the office for now."
        : "The payment service didn't respond. Please try again in a minute.",
    );
  }

  /** Amount in whole rupees; returns Razorpay's order id. */
  async createOrder(
    keys: FeeGatewayKeys,
    p: { amount: number; receipt: string; notes: Record<string, string> },
  ): Promise<string> {
    try {
      const order = await this.client(keys).orders.create({
        amount: p.amount * 100,
        currency: "INR",
        receipt: p.receipt.slice(0, 40),
        notes: p.notes,
      });
      return order.id;
    } catch (e) {
      this.fail(e, "order");
    }
  }

  /** Asks Razorpay what became of an order, for one that never came back. */
  async orderState(keys: FeeGatewayKeys, orderId: string): Promise<GatewayPaymentState> {
    try {
      const res = (await this.client(keys).orders.fetchPayments(orderId)) as {
        items?: { id: string; status: string; error_description?: string | null }[];
      };
      const items = res.items ?? [];
      const paid = items.find((i) => i.status === "captured");
      if (paid) return { status: "PAID", paymentId: paid.id };
      const failed = items.find((i) => i.status === "failed");
      if (failed && !items.some((i) => i.status === "authorized" || i.status === "created"))
        return {
          status: "FAILED",
          paymentId: failed.id,
          reason: failed.error_description ?? "The payment failed",
        };
      return { status: "PENDING" };
    } catch (e) {
      this.fail(e, "order lookup");
    }
  }
}
