/**
 * Fees & payments (licensing phase 5, ADR-0028). Amounts are whole rupees.
 *
 * A fee plan is a template (heads such as tuition and material, and an
 * instalment schedule). Applying it to a student makes their fee account,
 * with its own editable schedule. Payments are recorded against the account,
 * each with a receipt, and cover the instalments in order.
 */

export const PAYMENT_MODES = [
  { key: "CASH", label: "Cash" },
  { key: "UPI", label: "UPI" },
  { key: "CARD", label: "Card" },
  { key: "BANK_TRANSFER", label: "Bank transfer" },
  { key: "CHEQUE", label: "Cheque" },
  { key: "ONLINE", label: "Online" },
] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number]["key"];

export const FEE_FIELD_TYPES = [
  { key: "TEXT", label: "Text" },
  { key: "NUMBER", label: "Number" },
  { key: "DATE", label: "Date" },
  { key: "SELECT", label: "Choice" },
  { key: "YESNO", label: "Yes / no" },
] as const;
export type FeeFieldType = (typeof FEE_FIELD_TYPES)[number]["key"];

/** Where a custom field appears: on the student's fee account, or on each payment. */
export type FeeFieldTarget = "ACCOUNT" | "PAYMENT";

export type FeeCustomValue = string | number | boolean | null;
export type FeeCustomValues = Record<string, FeeCustomValue>;

export interface FeeItem {
  label: string;
  amount: number;
  /** No GST on this head, e.g. an exam form fee collected for the exam body (phase 10). */
  exempt?: boolean;
}

export interface FeePlanInstalment {
  label: string;
  amount: number;
  /** Days after the student's start date. */
  dueAfterDays: number;
}

export interface FeePlanView {
  id: string;
  name: string;
  description: string | null;
  /** null = every centre. */
  instituteId: string | null;
  instituteName: string | null;
  items: FeeItem[];
  instalments: FeePlanInstalment[];
  total: number;
  isActive: boolean;
  /** Students on this plan. */
  accounts: number;
}

export interface FeePlanInput {
  name: string;
  description?: string | null;
  instituteId?: string | null;
  items: FeeItem[];
  instalments: FeePlanInstalment[];
  isActive?: boolean;
}

export interface FeeCustomFieldView {
  id: string;
  appliesTo: FeeFieldTarget;
  key: string;
  label: string;
  type: FeeFieldType;
  options: string[];
  required: boolean;
  onReceipt: boolean;
  sortOrder: number;
  isActive: boolean;
}

export interface FeeCustomFieldInput {
  appliesTo: FeeFieldTarget;
  label: string;
  type: FeeFieldType;
  options?: string[];
  required?: boolean;
  onReceipt?: boolean;
  sortOrder?: number;
  isActive?: boolean;
}

/** PAID; PART_PAID (some paid, not yet due); UPCOMING (nothing paid, not yet due); OVERDUE. */
export type InstalmentStatus = "PAID" | "PART_PAID" | "UPCOMING" | "OVERDUE";

export interface FeeInstalmentView {
  id: string;
  seq: number;
  label: string;
  amount: number;
  dueDate: string;
  paid: number;
  balance: number;
  status: InstalmentStatus;
  lastRemindedAt: string | null;
}

export type FeePaymentStatus = "PAID" | "VOID";

export interface FeePaymentView {
  id: string;
  receiptNo: string;
  amount: number;
  mode: PaymentMode;
  reference: string | null;
  paidOn: string;
  notes: string | null;
  customFields: FeeCustomValues;
  status: FeePaymentStatus;
  recordedBy: { id: string; name: string } | null;
  voidedBy: { id: string; name: string } | null;
  voidedAt: string | null;
  voidReason: string | null;
  createdAt: string;
  student: { id: string; name: string };
  accountId: string;
  accountTitle: string;
  instituteName: string;
}

/** PAID_UP: nothing left; OVERDUE: something past its date; ON_TRACK: owes, but nothing late. */
export type FeeStanding = "PAID_UP" | "OVERDUE" | "ON_TRACK" | "CANCELLED";

export interface FeeAccountSummary {
  id: string;
  title: string;
  student: { id: string; name: string; email: string; phone: string | null };
  instituteId: string;
  instituteName: string;
  cohort: { id: string; name: string } | null;
  gross: number;
  discount: number;
  /** What the student pays: gross minus discount. */
  net: number;
  paid: number;
  balance: number;
  /** Past its due date and unpaid. */
  overdue: number;
  nextDue: { date: string; amount: number } | null;
  standing: FeeStanding;
  status: "ACTIVE" | "CANCELLED";
  startDate: string;
  createdAt: string;
}

export interface FeeAccountView extends FeeAccountSummary {
  planId: string | null;
  items: FeeItem[];
  discountReason: string | null;
  customFields: FeeCustomValues;
  notes: string | null;
  instalments: FeeInstalmentView[];
  payments: FeePaymentView[];
}

export interface FeeScheduleRow {
  label: string;
  amount: number;
  dueDate: string;
}

export interface FeeAccountInput {
  studentId: string;
  planId?: string | null;
  cohortId?: string | null;
  title: string;
  items: FeeItem[];
  discount?: number;
  discountReason?: string | null;
  startDate: string;
  /** Must add up to the items minus the discount. */
  instalments: FeeScheduleRow[];
  customFields?: FeeCustomValues;
  notes?: string | null;
}

export interface FeeAccountUpdate {
  title?: string;
  cohortId?: string | null;
  items?: FeeItem[];
  discount?: number;
  discountReason?: string | null;
  /** The whole schedule again; must still add up to the net amount. */
  instalments?: FeeScheduleRow[];
  customFields?: FeeCustomValues;
  notes?: string | null;
  status?: "ACTIVE" | "CANCELLED";
}

export interface FeePaymentInput {
  amount: number;
  mode: PaymentMode;
  reference?: string | null;
  paidOn: string;
  notes?: string | null;
  customFields?: FeeCustomValues;
}

export interface FeeReceiptView {
  payment: FeePaymentView;
  organisation: { name: string; logoUrl: string | null };
  centre: { name: string; city: string | null };
  student: { name: string; email: string; phone: string | null };
  account: { title: string; net: number; paidAfter: number; balanceAfter: number };
  /** The client's custom fields marked "on receipt", from the account and the payment. */
  fields: { label: string; value: string }[];
  amountInWords: string;
  note: string | null;
  /** Set when the receipt is a GST tax invoice (phase 10). */
  gst: FeeReceiptGst | null;
}

/** GST on one receipt; amounts in paise (phase 10, ADR-0033). */
export interface FeeReceiptGst {
  rate: number;
  sac: string;
  gstin: string;
  legalName: string;
  /** Taxable value, before GST. */
  taxable: number;
  cgst: number;
  sgst: number;
  /** Part of the amount on fee heads without GST. */
  exempt: number;
}

export interface FeeDueRow {
  instalmentId: string;
  accountId: string;
  student: { id: string; name: string };
  instituteName: string;
  cohortName: string | null;
  label: string;
  dueDate: string;
  amount: number;
  /** Still unpaid on this instalment. */
  balance: number;
  /** Negative: due in that many days. */
  daysOverdue: number;
  lastRemindedAt: string | null;
}

export interface FeeDuesView {
  overdue: FeeDueRow[];
  /** Due in the next 30 days. */
  upcoming: FeeDueRow[];
}

export interface FeeOverview {
  collectedToday: number;
  collectedThisMonth: number;
  outstanding: number;
  overdue: number;
  overdueAccounts: number;
  dueNext7Days: number;
  accounts: number;
  byMode: { mode: PaymentMode; amount: number; count: number }[];
  /** Head office only: one row per centre. */
  byCentre: {
    id: string;
    name: string;
    collectedThisMonth: number;
    outstanding: number;
    overdue: number;
  }[];
  recent: FeePaymentView[];
}

export interface FeeCollectionView {
  rows: FeePaymentView[];
  total: number;
  byMode: { mode: PaymentMode; amount: number; count: number }[];
}

export interface FeeSettingsView {
  autoReminders: boolean;
  remindDaysBefore: number;
  overdueEveryDays: number;
  receiptNote: string | null;
}

export interface FeeReminderResult {
  sent: number;
  /** Paid up, cancelled, or reminded in the last day. */
  skipped: number;
}

/** What someone choosing a student / batch / plan needs. */
export interface FeeOptions {
  plans: FeePlanView[];
  batches: { id: string; name: string; instituteId: string }[];
  centres: { id: string; name: string }[];
  fields: FeeCustomFieldView[];
  /** GST is on: fee heads can be marked as having none. */
  gstEnabled: boolean;
}

export interface MyFeesView {
  accounts: FeeAccountView[];
  /** Online payment, when the client has turned it on (phase 8). */
  online: FeeOnlineAvailability | null;
}

// ------------------------------------------------------- GST (phase 10)

/** GST rates a client can choose; coaching is 18%. */
export const GST_RATES = [5, 12, 18, 28] as const;

export interface FeeGstSettingsView {
  enabled: boolean;
  rate: number;
  sac: string;
  legalName: string | null;
  /** The organisation's name, used when no legal name is set. */
  organisationName: string;
  centres: { id: string; name: string; gstin: string | null; receiptPrefix: string | null }[];
}

export interface FeeGstSettingsInput {
  enabled?: boolean;
  rate?: number;
  sac?: string;
  legalName?: string | null;
}

export interface FeeGstCentreInput {
  gstin?: string | null;
  receiptPrefix?: string | null;
}

export interface FeeGstCentreSummary {
  id: string;
  name: string;
  gstin: string | null;
  invoices: number;
  /** Received, in paise. */
  gross: number;
  taxable: number;
  cgst: number;
  sgst: number;
  exempt: number;
  /** Cancelled invoices in the month (not counted above). */
  cancelled: number;
}

export interface FeeGstRow {
  paymentId: string;
  receiptNo: string;
  paidOn: string;
  student: string;
  centre: string;
  gstin: string;
  status: FeePaymentStatus;
  /** Paise. */
  amount: number;
  taxable: number;
  cgst: number;
  sgst: number;
  exempt: number;
}

export interface FeeGstReport {
  /** "2026-11" */
  month: string;
  centres: FeeGstCentreSummary[];
  rows: FeeGstRow[];
}

/** ₹1,234.50 from paise. */
export function formatPaise(paise: number): string {
  return `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// ------------------------------------------------- online payment (phase 8)

/** OFF, the client's own Razorpay account, or a practice mode (never in production). */
export type FeeOnlineProvider = "OFF" | "RAZORPAY" | "TEST";

export interface FeeOnlineAvailability {
  provider: Exclude<FeeOnlineProvider, "OFF">;
  /** The payer may type their own amount. */
  anyAmount: boolean;
}

export interface FeeOnlineSettingsView {
  provider: FeeOnlineProvider;
  anyAmount: boolean;
  razorpayKeyId: string | null;
  hasKeySecret: boolean;
  hasWebhookSecret: boolean;
  /** Paste this into the Razorpay dashboard's webhooks. */
  webhookUrl: string;
  /** Practice mode is offered outside production only. */
  testAvailable: boolean;
}

export interface FeeOnlineSettingsInput {
  provider?: FeeOnlineProvider;
  anyAmount?: boolean;
  razorpayKeyId?: string | null;
  /** Left out or blank: keep the saved one. */
  razorpayKeySecret?: string;
  razorpayWebhookSecret?: string;
}

/** What the browser needs to open the payment window. */
export interface FeeCheckoutView {
  id: string;
  provider: Exclude<FeeOnlineProvider, "OFF">;
  keyId: string | null;
  gatewayOrderId: string;
  amount: number;
  currency: "INR";
  organisation: string;
  description: string;
  prefill: { name: string; email: string; phone: string | null };
}

export interface FeeOnlineConfirmInput {
  gatewayPaymentId?: string;
  signature?: string;
}

export type FeeOnlineStatus = "CREATED" | "PAID" | "FAILED";

export interface FeeOnlineResult {
  id: string;
  status: FeeOnlineStatus;
  amount: number;
  /** The receipt, once paid. */
  paymentId: string | null;
  receiptNo: string | null;
  /** Paid beyond what was owed: the centre refunds it. */
  excess: number;
  failureReason: string | null;
}

export interface FeeOnlineRow {
  id: string;
  status: FeeOnlineStatus;
  provider: Exclude<FeeOnlineProvider, "OFF">;
  amount: number;
  excess: number;
  gatewayOrderId: string;
  gatewayPaymentId: string | null;
  failureReason: string | null;
  student: { id: string; name: string };
  payer: { id: string; name: string; isParent: boolean } | null;
  accountId: string;
  accountTitle: string;
  instituteName: string;
  receipt: { id: string; receiptNo: string } | null;
  createdAt: string;
  paidAt: string | null;
}

export interface FeeOnlineList {
  rows: FeeOnlineRow[];
  /** Totals over the rows shown. */
  paid: number;
  toRefund: number;
}

// ------------------------------------------------------------------ helpers

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function belowHundred(n: number): string {
  if (n < 20) return ONES[n] ?? "";
  const t = TENS[Math.floor(n / 10)] ?? "";
  return n % 10 ? `${t} ${ONES[n % 10]}` : t;
}

function belowThousand(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  return [h ? `${ONES[h]} Hundred` : "", rest ? belowHundred(rest) : ""].filter(Boolean).join(" ");
}

/** 125000 → "Rupees One Lakh Twenty Five Thousand Only" (Indian numbering). */
export function rupeesInWords(amount: number): string {
  let n = Math.floor(Math.abs(amount));
  if (n === 0) return "Rupees Zero Only";
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000);
  n %= 10_000_000;
  const lakh = Math.floor(n / 100_000);
  n %= 100_000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  if (crore) parts.push(`${crore >= 100 ? belowThousand(crore) : belowHundred(crore)} Crore`);
  if (lakh) parts.push(`${belowHundred(lakh)} Lakh`);
  if (thousand) parts.push(`${belowHundred(thousand)} Thousand`);
  if (n) parts.push(belowThousand(n));
  return `Rupees ${parts.join(" ")} Only`;
}

/** 125000 → "₹1,25,000". */
export const formatRupees = (amount: number) =>
  `₹${Math.round(amount).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

/** The Indian financial year a date falls in: 2026-11-29 → "26-27". */
export function financialYear(iso: string): string {
  const [y, m] = iso.split("-").map(Number) as [number, number];
  const start = m >= 4 ? y : y - 1;
  return `${String(start % 100).padStart(2, "0")}-${String((start + 1) % 100).padStart(2, "0")}`;
}
