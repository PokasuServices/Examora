import { formatPaise } from "@examora/types";
import { monthSpan } from "./fee-gst.service";
import {
  defaultReceiptPrefix,
  gstinOk,
  gstReceiptNumber,
  gstSplit,
  receiptNumber,
} from "./fees.util";

describe("gstinOk", () => {
  it("accepts a GSTIN whose check character matches", () => {
    // The example GSTIN used in the GST portal's own documentation.
    expect(gstinOk("27AAPFU0939F1ZV")).toBe(true);
    expect(gstinOk("27AAACV1234K1ZE")).toBe(true);
  });

  it("refuses a wrong check character, a bad shape or lower case", () => {
    expect(gstinOk("27AAPFU0939F1ZW")).toBe(false);
    expect(gstinOk("27AAPFU0939F1Z")).toBe(false);
    expect(gstinOk("27aapfu0939f1zv")).toBe(false);
    expect(gstinOk("XXAAPFU0939F1ZV")).toBe(false);
  });
});

describe("GST receipt numbers", () => {
  it("fit in 16 characters, unlike the usual format", () => {
    expect(receiptNumber("pune-dg", "26-27", 24)).toHaveLength(18);
    const n = gstReceiptNumber(defaultReceiptPrefix("pune-dg"), "26-27", 24);
    expect(n).toBe("PUNED/2627/00024");
    expect(n.length).toBeLessThanOrEqual(16);
    expect(gstReceiptNumber("ABCDE", "26-27", 99_999)).toHaveLength(16);
  });

  it("makes a prefix from the centre code", () => {
    expect(defaultReceiptPrefix("nashik-cr")).toBe("NASHI");
    expect(defaultReceiptPrefix("hq")).toBe("HQ");
    expect(defaultReceiptPrefix("---")).toBe("FEE");
  });
});

describe("gstSplit", () => {
  it("carves 18% out of a payment that includes it", () => {
    const g = gstSplit({
      amount: 11800,
      items: [{ label: "Tuition", amount: 50000 }],
      discount: 0,
      rate: 18,
    });
    expect(g).toEqual({ taxable: 1_000_000, cgst: 90_000, sgst: 90_000, exempt: 0 });
  });

  it("keeps the part on a head without GST out of tax, pro rata", () => {
    const items = [
      { label: "Tuition", amount: 40000 },
      { label: "Exam form (NID)", amount: 10000, exempt: true },
    ];
    // A fifth of each payment is the exam form fee.
    const g = gstSplit({ amount: 10000, items, discount: 0, rate: 18 });
    expect(g.exempt).toBe(200_000);
    expect(g.taxable + g.cgst + g.sgst).toBe(800_000);
    expect(g.taxable).toBe(677_966);
  });

  it("takes a discount off the taxed heads first", () => {
    const items = [
      { label: "Tuition", amount: 40000 },
      { label: "Exam form", amount: 10000, exempt: true },
    ];
    // Net 45,000: 35,000 taxed and 10,000 exempt.
    const g = gstSplit({ amount: 45000, items, discount: 5000, rate: 18 });
    expect(g.exempt).toBe(1_000_000);
    expect(g.taxable + g.cgst + g.sgst).toBe(3_500_000);
  });

  it("always adds back up to the amount, splitting odd paise", () => {
    for (const amount of [1, 7, 333, 12_345, 99_999]) {
      const g = gstSplit({
        amount,
        items: [{ label: "T", amount: 100_000 }],
        discount: 0,
        rate: 18,
      });
      expect(g.taxable + g.cgst + g.sgst + g.exempt).toBe(amount * 100);
      expect(Math.abs(g.cgst - g.sgst)).toBeLessThanOrEqual(1);
    }
  });

  it("is all tax-free when every head is exempt", () => {
    const g = gstSplit({
      amount: 500,
      items: [{ label: "Form", amount: 500, exempt: true }],
      discount: 0,
      rate: 18,
    });
    expect(g).toEqual({ taxable: 0, cgst: 0, sgst: 0, exempt: 50_000 });
  });
});

describe("monthSpan and formatPaise", () => {
  it("knows the last day of each month", () => {
    expect(monthSpan("2026-11")).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(monthSpan("2028-02")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
  });

  it("formats paise as rupees with two decimals", () => {
    expect(formatPaise(1_000_050)).toBe("₹10,000.50");
  });
});
