import type { Prisma } from "@examora/database";
import type {
  FeeAccountSummary,
  FeeAccountView,
  FeeCustomValues,
  FeePaymentStatus,
  FeePaymentView,
  PaymentMode,
} from "@examora/types";
import { nameOf } from "../centre/centre-context";
import { isoDate, readItems, standingOf } from "./fees.util";

const PERSON = { select: { id: true, firstName: true, lastName: true, email: true } } as const;

export const PAYMENT_INCLUDE = {
  student: PERSON,
  recordedBy: PERSON,
  voidedBy: PERSON,
  studentFee: { select: { title: true } },
  institute: { select: { name: true } },
} as const;
export type PaymentRow = Prisma.FeePaymentGetPayload<{ include: typeof PAYMENT_INCLUDE }>;

export const SUMMARY_INCLUDE = {
  institute: { select: { name: true } },
  student: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
  cohort: { select: { id: true, name: true } },
  instalments: true,
  payments: { where: { status: "PAID" }, select: { amount: true } },
} as const;
export type SummaryRow = Prisma.StudentFeeGetPayload<{ include: typeof SUMMARY_INCLUDE }>;

export const ACCOUNT_INCLUDE = {
  ...SUMMARY_INCLUDE,
  payments: {
    include: PAYMENT_INCLUDE,
    orderBy: [
      { paidOn: "desc" },
      { createdAt: "desc" },
    ] as Prisma.FeePaymentOrderByWithRelationInput[],
  },
} as const;
export type AccountRow = Prisma.StudentFeeGetPayload<{ include: typeof ACCOUNT_INCLUDE }>;

export const customOf = (json: unknown): FeeCustomValues =>
  json && typeof json === "object" && !Array.isArray(json) ? (json as FeeCustomValues) : {};

export function paymentView(p: PaymentRow): FeePaymentView {
  return {
    id: p.id,
    receiptNo: p.receiptNo,
    amount: p.amount,
    mode: p.mode as PaymentMode,
    reference: p.reference,
    paidOn: isoDate(p.paidOn),
    notes: p.notes,
    customFields: customOf(p.customFields),
    status: p.status as FeePaymentStatus,
    recordedBy: p.recordedBy ? { id: p.recordedBy.id, name: nameOf(p.recordedBy) } : null,
    voidedBy: p.voidedBy ? { id: p.voidedBy.id, name: nameOf(p.voidedBy) } : null,
    voidedAt: p.voidedAt?.toISOString() ?? null,
    voidReason: p.voidReason,
    createdAt: p.createdAt.toISOString(),
    student: { id: p.student.id, name: nameOf(p.student) },
    accountId: p.studentFeeId,
    accountTitle: p.studentFee.title,
    instituteName: p.institute.name,
  };
}

export function summaryView(r: SummaryRow | AccountRow, today?: string): FeeAccountSummary {
  const net = r.gross - r.discount;
  const paidTotal = r.payments
    .filter((p) => !("status" in p) || p.status === "PAID")
    .reduce((s, p) => s + p.amount, 0);
  const st = standingOf(r.instalments, paidTotal, net, r.status === "CANCELLED", today);
  return {
    id: r.id,
    title: r.title,
    student: {
      id: r.student.id,
      name: nameOf(r.student),
      email: r.student.email,
      phone: r.student.phone,
    },
    instituteId: r.instituteId,
    instituteName: r.institute.name,
    cohort: r.cohort,
    gross: r.gross,
    discount: r.discount,
    net,
    paid: st.paid,
    balance: r.status === "CANCELLED" ? 0 : st.balance,
    overdue: st.overdue,
    nextDue: st.nextDue,
    standing: st.standing,
    status: r.status as "ACTIVE" | "CANCELLED",
    startDate: isoDate(r.startDate),
    createdAt: r.createdAt.toISOString(),
  };
}

export function accountView(r: AccountRow, today?: string): FeeAccountView {
  const net = r.gross - r.discount;
  const paidTotal = r.payments.filter((p) => p.status === "PAID").reduce((s, p) => s + p.amount, 0);
  const st = standingOf(r.instalments, paidTotal, net, r.status === "CANCELLED", today);
  return {
    ...summaryView(r, today),
    planId: r.planId,
    items: readItems(r.items),
    discountReason: r.discountReason,
    customFields: customOf(r.customFields),
    notes: r.notes,
    instalments: st.instalments,
    payments: r.payments.map(paymentView),
  };
}
