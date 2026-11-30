import * as crypto from "node:crypto";
import { deriveKey, open, seal } from "../common/crypto/secret-box";
import {
  checkoutSignature,
  checkoutSignatureOk,
  parseFeeWebhook,
  webhookSignatureOk,
} from "./fee-gateway.service";
import { dueNowOf } from "./fee-online.service";

describe("secret box", () => {
  const key = deriveKey("a-passphrase-of-at-least-32-characters!");

  it("round-trips, and never stores the plain text", () => {
    const sealed = seal("rzp_secret_value", key);
    expect(sealed.startsWith("v1:")).toBe(true);
    expect(sealed).not.toContain("rzp_secret_value");
    expect(open(sealed, key)).toBe("rzp_secret_value");
    expect(seal("same", key)).not.toBe(seal("same", key));
  });

  it("refuses a tampered value or the wrong key", () => {
    const sealed = seal("value", key);
    const raw = Buffer.from(sealed.slice(3), "base64");
    raw[raw.length - 1] = raw[raw.length - 1]! ^ 1;
    expect(() => open(`v1:${raw.toString("base64")}`, key)).toThrow();
    expect(() => open(sealed, deriveKey("another-passphrase-of-32-characters!!"))).toThrow();
  });
});

describe("Razorpay signatures", () => {
  it("checks the checkout signature over order|payment", () => {
    const expected = crypto.createHmac("sha256", "sec").update("order_1|pay_1").digest("hex");
    expect(checkoutSignature("order_1", "pay_1", "sec")).toBe(expected);
    expect(checkoutSignatureOk("order_1", "pay_1", expected, "sec")).toBe(true);
    expect(checkoutSignatureOk("order_1", "pay_2", expected, "sec")).toBe(false);
    expect(checkoutSignatureOk("order_1", "pay_1", "short", "sec")).toBe(false);
  });

  it("checks a webhook over its raw body and reads the order and payment", () => {
    const raw = JSON.stringify({
      event: "payment.failed",
      payload: {
        payment: {
          entity: { id: "pay_9", order_id: "order_9", error_description: "Bank declined" },
        },
      },
    });
    const sig = crypto.createHmac("sha256", "hook").update(raw).digest("hex");
    expect(webhookSignatureOk(raw, sig, "hook")).toBe(true);
    expect(webhookSignatureOk(`${raw} `, sig, "hook")).toBe(false);
    expect(parseFeeWebhook(raw)).toEqual({
      event: "payment.failed",
      orderId: "order_9",
      paymentId: "pay_9",
      reason: "Bank declined",
    });
  });
});

describe("what's due now", () => {
  it("is the overdue part, else the next instalment, never more than the balance", () => {
    expect(dueNowOf({ overdue: 5000, nextDue: { date: "", amount: 9000 }, balance: 20000 })).toBe(
      5000,
    );
    expect(dueNowOf({ overdue: 0, nextDue: { date: "", amount: 9000 }, balance: 20000 })).toBe(
      9000,
    );
    expect(dueNowOf({ overdue: 0, nextDue: { date: "", amount: 9000 }, balance: 4000 })).toBe(4000);
    expect(dueNowOf({ overdue: 0, nextDue: null, balance: 700 })).toBe(700);
  });
});
