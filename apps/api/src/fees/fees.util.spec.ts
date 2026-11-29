import { financialYear, rupeesInWords } from "@examora/types";
import type { FeeCustomFieldView } from "@examora/types";
import {
  checkSchedule,
  cleanCustomValues,
  displayValue,
  fieldKey,
  receiptNumber,
  standingOf,
} from "./fees.util";

const inst = (seq: number, amount: number, due: string) => ({
  id: `i${seq}`,
  seq,
  label: `Instalment ${seq}`,
  amount,
  dueDate: new Date(`${due}T00:00:00Z`),
  lastRemindedAt: null,
});

const field = (over: Partial<FeeCustomFieldView>): FeeCustomFieldView => ({
  id: "f",
  appliesTo: "ACCOUNT",
  key: "k",
  label: "Field",
  type: "TEXT",
  options: [],
  required: false,
  onReceipt: false,
  sortOrder: 0,
  isActive: true,
  ...over,
});

describe("fees maths", () => {
  const rows = [
    inst(1, 20000, "2026-10-01"),
    inst(2, 15000, "2026-12-01"),
    inst(3, 15000, "2027-02-01"),
  ];

  it("covers instalments in order and marks what is overdue", () => {
    const st = standingOf(rows, 25000, 50000, false, "2026-12-05");
    expect(st.instalments.map((i) => [i.status, i.paid, i.balance])).toEqual([
      ["PAID", 20000, 0],
      ["OVERDUE", 5000, 10000],
      ["UPCOMING", 0, 15000],
    ]);
    expect(st.balance).toBe(25000);
    expect(st.overdue).toBe(10000);
    expect(st.standing).toBe("OVERDUE");
    expect(st.nextDue).toEqual({ date: "2026-12-01", amount: 10000 });
  });

  it("is on track when nothing is late, and paid up when nothing is left", () => {
    const early = standingOf(rows, 25000, 50000, false, "2026-11-15");
    expect(early.standing).toBe("ON_TRACK");
    expect(early.instalments[1]!.status).toBe("PART_PAID");
    expect(standingOf(rows, 50000, 50000, false, "2027-03-01").standing).toBe("PAID_UP");
    expect(standingOf(rows, 0, 50000, true, "2027-03-01")).toMatchObject({
      standing: "CANCELLED",
      overdue: 0,
      nextDue: null,
    });
  });

  it("insists the schedule adds up to the fee after discount, in date order", () => {
    const ok = [
      { label: "A", amount: 30000, dueDate: "2026-12-01" },
      { label: "B", amount: 15000, dueDate: "2027-01-01" },
    ];
    expect(() => checkSchedule(ok, 45000)).not.toThrow();
    expect(() => checkSchedule(ok, 50000)).toThrow(/add up to ₹45,000/);
    expect(() => checkSchedule([ok[1]!, ok[0]!], 45000)).toThrow(/date order/);
    expect(() => checkSchedule([{ label: "A", amount: 0, dueDate: "2026-12-01" }], 0)).toThrow(
      /above zero/,
    );
  });

  it("checks custom values by type and requires what is required", () => {
    const fields = [
      field({ key: "form_no", label: "Form no.", required: true }),
      field({ key: "cat", label: "Category", type: "SELECT", options: ["Merit", "Sibling"] }),
      field({ key: "cheque_date", label: "Cheque date", type: "DATE", appliesTo: "PAYMENT" }),
      field({ key: "hostel", label: "Hostel", type: "YESNO" }),
    ];
    expect(
      cleanCustomValues(fields, "ACCOUNT", {
        form_no: " A-12 ",
        cat: "Merit",
        hostel: "yes",
        junk: 1,
      }),
    ).toEqual({ form_no: "A-12", cat: "Merit", hostel: true });
    expect(() => cleanCustomValues(fields, "ACCOUNT", {})).toThrow(/Form no\. is required/);
    expect(() => cleanCustomValues(fields, "ACCOUNT", { form_no: "1", cat: "Other" })).toThrow(
      /one of: Merit, Sibling/,
    );
    expect(() => cleanCustomValues(fields, "PAYMENT", { cheque_date: "soon" })).toThrow(/a date/);
    // Earlier values are kept when a field isn't sent again.
    expect(cleanCustomValues(fields, "ACCOUNT", { cat: "Sibling" }, { form_no: "A-1" })).toEqual({
      form_no: "A-1",
      cat: "Sibling",
    });
  });

  it("writes receipts the Indian way", () => {
    expect(rupeesInWords(125000)).toBe("Rupees One Lakh Twenty Five Thousand Only");
    expect(rupeesInWords(10_05_00_019)).toBe("Rupees Ten Crore Five Lakh Nineteen Only");
    expect(rupeesInWords(999)).toBe("Rupees Nine Hundred Ninety Nine Only");
    expect(financialYear("2026-11-29")).toBe("26-27");
    expect(financialYear("2027-03-31")).toBe("26-27");
    expect(financialYear("2027-04-01")).toBe("27-28");
    expect(receiptNumber("pune-dg", "26-27", 7)).toBe("PUNE-DG/26-27/0007");
    expect(fieldKey("Admission form no.")).toBe("admission_form_no");
    expect(displayValue(field({ type: "YESNO" }), false)).toBe("No");
    expect(displayValue(field({ type: "DATE" }), "2026-11-29")).toBe("29 Nov 2026");
  });
});
