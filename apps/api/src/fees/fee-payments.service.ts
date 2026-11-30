import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { currentClientId, runAsSystem } from "@examora/tenancy";
import type { Prisma } from "@examora/database";
import {
  financialYear,
  formatRupees,
  PAYMENT_MODES,
  rupeesInWords,
  type FeeCollectionView,
  type FeeCustomValues,
  type FeeDueRow,
  type FeeDuesView,
  type FeeOverview,
  type FeePaymentInput,
  type FeePaymentView,
  type FeeReceiptGst,
  type FeeReceiptView,
  type FeeReminderResult,
  type PaymentMode,
} from "@examora/types";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { AuditService } from "../audit/audit.service";
import { CentreContext, nameOf } from "../centre/centre-context";
import { NotificationsService } from "../notifications/notifications.service";
import { GuardiansService } from "../guardians/guardians.service";
import { PrismaService } from "../prisma/prisma.service";
import { FeeConfigService } from "./fee-config.service";
import { customOf, PAYMENT_INCLUDE, paymentView, SUMMARY_INCLUDE, summaryView } from "./fee-views";
import {
  addDays,
  cleanCustomValues,
  dateOnly,
  daysBetween,
  displayValue,
  isoDate,
  receiptNumber,
  standingOf,
  todayIndia,
  defaultReceiptPrefix,
  gstReceiptNumber,
  gstSplit,
  readItems,
} from "./fees.util";

const MODES = new Set<string>(PAYMENT_MODES.map((m) => m.key));

/** What saving a payment against an account needs to know about it. */
export const PAYABLE_SELECT = {
  id: true,
  status: true,
  gross: true,
  discount: true,
  title: true,
  studentId: true,
  instituteId: true,
  items: true,
  institute: { select: { code: true, gstin: true, receiptPrefix: true } },
} as const;
export type PayableAccount = Prisma.StudentFeeGetPayload<{ select: typeof PAYABLE_SELECT }>;
const DAY = 86_400_000;

function byMode(rows: { mode: string; amount: number }[]) {
  const map = new Map<PaymentMode, { amount: number; count: number }>();
  for (const r of rows) {
    const m = map.get(r.mode as PaymentMode) ?? { amount: 0, count: 0 };
    m.amount += r.amount;
    m.count += 1;
    map.set(r.mode as PaymentMode, m);
  }
  return [...map.entries()]
    .map(([mode, v]) => ({ mode, ...v }))
    .sort((a, b) => b.amount - a.amount);
}

/** Money in: payments and receipts, what's due, and reminders (ADR-0028). */
@Injectable()
export class FeePaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: CentreContext,
    private readonly config: FeeConfigService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly guardians: GuardiansService,
  ) {}

  // --------------------------------------------------------------- payments

  async record(
    actorId: string,
    accountId: string,
    input: FeePaymentInput,
  ): Promise<FeePaymentView> {
    const account = await this.prisma.studentFee.findFirst({
      where: { id: accountId },
      select: PAYABLE_SELECT,
    });
    if (!account) throw new NotFoundException("Fee account not found");
    if (account.status !== "ACTIVE") throw new BadRequestException("This fee account is cancelled");
    if (!Number.isInteger(input.amount) || input.amount <= 0)
      throw new BadRequestException("Enter an amount in whole rupees");
    if (!MODES.has(input.mode)) throw new BadRequestException("Pick how it was paid");
    const today = todayIndia();
    const paidOn = input.paidOn.slice(0, 10);
    if (paidOn > today) throw new BadRequestException("The payment date can't be in the future");
    if (daysBetween(paidOn, today) > 366)
      throw new BadRequestException("The payment date is more than a year ago");
    if (input.mode === "CHEQUE" && !input.reference?.trim())
      throw new BadRequestException("Enter the cheque number");

    const fields = await this.config.fields();
    const customFields = cleanCustomValues(fields, "PAYMENT", input.customFields);

    const { id } = await this.prisma.$transaction((tx) =>
      this.insertPayment(tx, account, {
        amount: input.amount,
        mode: input.mode,
        reference: input.reference?.trim() || null,
        paidOn,
        notes: input.notes?.trim() || null,
        customFields,
        recordedById: actorId,
        allowExcess: false,
      }),
    );
    return this.afterRecorded(actorId, id, account);
  }

  /**
   * Numbers and saves a receipt inside the caller's transaction. Staff can't
   * take more than is owed; an online payment (money already taken) records
   * the whole amount and reports what was beyond the balance, to refund.
   */
  async insertPayment(
    tx: Prisma.TransactionClient,
    account: PayableAccount,
    p: {
      amount: number;
      mode: PaymentMode;
      reference: string | null;
      paidOn: string;
      notes: string | null;
      customFields: FeeCustomValues;
      recordedById: string | null;
      allowExcess: boolean;
    },
  ): Promise<{ id: string; receiptNo: string; excess: number }> {
    const year = financialYear(p.paidOn);
    const net = account.gross - account.discount;
    const clientId = currentClientId();
    // A centre with a GSTIN issues tax invoices once head office turns GST on
    // (ADR-0033); their numbers must fit in 16 characters.
    const gst = await this.gstFor(clientId, account);
    const prefix = account.institute.receiptPrefix || defaultReceiptPrefix(account.institute.code);
    // The counter row is locked until this commits, so payments at one
    // centre go one at a time: no duplicate numbers, no overpaying.
    let receiptNo = "";
    for (let tries = 0; tries < 50 && !receiptNo; tries++) {
      const counter = await tx.feeReceiptCounter.upsert({
        where: { instituteId_year: { instituteId: account.instituteId, year } },
        create: { instituteId: account.instituteId, year, last: 1 },
        update: { last: { increment: 1 } },
      });
      const candidate = gst
        ? gstReceiptNumber(prefix, year, counter.last)
        : receiptNumber(account.institute.code, year, counter.last);
      // Another centre may once have had this code: skip numbers it used.
      const clash = await runAsSystem(() =>
        tx.feePayment.count({ where: { clientId, receiptNo: candidate } }),
      );
      if (!clash) receiptNo = candidate;
    }
    if (!receiptNo) throw new BadRequestException("Couldn't number the receipt; try again");
    const paid = await tx.feePayment.aggregate({
      where: { studentFeeId: account.id, status: "PAID" },
      _sum: { amount: true },
    });
    const balance = account.status === "ACTIVE" ? Math.max(0, net - (paid._sum.amount ?? 0)) : 0;
    if (p.amount > balance && !p.allowExcess)
      throw new BadRequestException(
        balance <= 0
          ? "This fee is already paid in full"
          : `That's more than the ${formatRupees(balance)} still owed`,
      );
    const row = await tx.feePayment.create({
      data: {
        instituteId: account.instituteId,
        studentFeeId: account.id,
        studentId: account.studentId,
        receiptNo,
        amount: p.amount,
        mode: p.mode,
        reference: p.reference,
        paidOn: dateOnly(p.paidOn),
        notes: p.notes,
        customFields: p.customFields as Prisma.InputJsonValue,
        recordedById: p.recordedById,
        ...(gst
          ? {
              gst: {
                ...gst,
                ...gstSplit({
                  amount: p.amount,
                  items: readItems(account.items),
                  discount: account.discount,
                  rate: gst.rate,
                }),
              } satisfies FeeReceiptGst as unknown as Prisma.InputJsonValue,
            }
          : {}),
      },
      select: { id: true },
    });
    return { id: row.id, receiptNo, excess: Math.max(0, p.amount - balance) };
  }

  /** The GST details a receipt at this centre carries, or null when it carries none. */
  private async gstFor(
    clientId: string,
    account: PayableAccount,
  ): Promise<Omit<FeeReceiptGst, "taxable" | "cgst" | "sgst" | "exempt"> | null> {
    if (!account.institute.gstin) return null;
    const settings = await this.prisma.feeSettings.findFirst({
      select: { gstEnabled: true, gstRate: true, gstSac: true, gstLegalName: true },
    });
    if (!settings?.gstEnabled) return null;
    const client = settings.gstLegalName
      ? null
      : await this.prisma.client.findUnique({ where: { id: clientId }, select: { name: true } });
    return {
      rate: settings.gstRate,
      sac: settings.gstSac,
      gstin: account.institute.gstin,
      legalName: settings.gstLegalName || client?.name || "",
    };
  }

  /** Audit, then tell the student and their parents. */
  async afterRecorded(
    actorId: string | null,
    id: string,
    account: Pick<PayableAccount, "id" | "title" | "studentId">,
  ): Promise<FeePaymentView> {
    const accountId = account.id;
    const view = await this.payment(id);
    await this.audit.record({
      actorId: actorId ?? undefined,
      action: "fees.payment_recorded",
      entityType: "FeePayment",
      entityId: id,
      after: { receiptNo: view.receiptNo, amount: view.amount, mode: view.mode, accountId },
    });
    await this.notifications.enqueue({
      userId: account.studentId,
      eventType: "fees.payment_received",
      category: "fees",
      title: "Fee payment received",
      body: `We received ${formatRupees(view.amount)} towards ${account.title}. Receipt ${view.receiptNo}.`,
      data: { paymentId: id, accountId, link: "/fees" },
      channels: ["EMAIL"],
      isTransactional: true,
    });
    await this.guardians.tell(account.studentId, {
      eventType: "fees.payment_received",
      category: "fees",
      title: "Fee payment received",
      body: `${formatRupees(view.amount)} received towards ${account.title}. Receipt ${view.receiptNo}.`,
      data: { paymentId: id, accountId },
      channels: ["EMAIL"],
      isTransactional: true,
    });
    return view;
  }

  private async payment(id: string): Promise<FeePaymentView> {
    const row = await this.prisma.feePayment.findFirst({ where: { id }, include: PAYMENT_INCLUDE });
    if (!row) throw new NotFoundException("Payment not found");
    return paymentView(row);
  }

  /** A wrong entry or a bounced cheque. The receipt keeps its number, marked void. */
  async void(actorId: string, id: string, reason: string): Promise<FeePaymentView> {
    const row = await this.prisma.feePayment.findFirst({ where: { id } });
    if (!row) throw new NotFoundException("Payment not found");
    if (row.status === "VOID") throw new BadRequestException("This receipt is already void");
    if (!reason?.trim()) throw new BadRequestException("Say why it is being voided");
    await this.prisma.feePayment.update({
      where: { id },
      data: {
        status: "VOID",
        voidedById: actorId,
        voidedAt: new Date(),
        voidReason: reason.trim(),
      },
    });
    await this.audit.record({
      actorId,
      action: "fees.payment_voided",
      entityType: "FeePayment",
      entityId: id,
      before: { status: "PAID", amount: row.amount, receiptNo: row.receiptNo },
      after: { status: "VOID", reason: reason.trim() },
    });
    await this.notifications.enqueue({
      userId: row.studentId,
      eventType: "fees.payment_voided",
      category: "fees",
      title: "Fee receipt cancelled",
      body: `Receipt ${row.receiptNo} for ${formatRupees(row.amount)} was cancelled: ${reason.trim()}`,
      data: { paymentId: id, link: "/fees" },
      isTransactional: true,
    });
    await this.guardians.tell(row.studentId, {
      eventType: "fees.payment_voided",
      category: "fees",
      title: "Fee receipt cancelled",
      body: `Receipt ${row.receiptNo} for ${formatRupees(row.amount)} was cancelled: ${reason.trim()}`,
      data: { paymentId: id },
      isTransactional: true,
    });
    return this.payment(id);
  }

  /** The printable receipt. Students may only open their own. */
  async receipt(id: string, ownerId?: string): Promise<FeeReceiptView> {
    const row = await this.prisma.feePayment.findFirst({
      where: { id, ...(ownerId ? { studentId: ownerId } : {}) },
      include: {
        ...PAYMENT_INCLUDE,
        student: {
          select: { id: true, firstName: true, lastName: true, email: true, phone: true },
        },
        institute: { select: { name: true, city: true } },
        studentFee: {
          select: {
            title: true,
            gross: true,
            discount: true,
            customFields: true,
            payments: {
              where: { status: "PAID" },
              select: { id: true, amount: true, paidOn: true, createdAt: true },
            },
          },
        },
      },
    });
    if (!row) throw new NotFoundException("Receipt not found");
    const [client, fields, settings] = await Promise.all([
      this.prisma.client.findUnique({
        where: { id: currentClientId() },
        select: { name: true, logoUrl: true },
      }),
      this.config.fields(),
      this.config.settings(),
    ]);
    const net = row.studentFee.gross - row.studentFee.discount;
    // Paid up to and including this receipt (by date, then by entry).
    const key = (p: { paidOn: Date; createdAt: Date }) =>
      `${isoDate(p.paidOn)}|${p.createdAt.toISOString()}`;
    const mine = key(row);
    const paidAfter = row.studentFee.payments
      .filter((p) => key(p) <= mine)
      .reduce((s, p) => s + p.amount, 0);
    const accountValues = customOf(row.studentFee.customFields);
    const paymentValues = customOf(row.customFields);
    const shown = fields
      .filter((f) => f.onReceipt)
      .map((f) => ({
        label: f.label,
        value: displayValue(f, (f.appliesTo === "ACCOUNT" ? accountValues : paymentValues)[f.key]),
      }))
      .filter((f): f is { label: string; value: string } => f.value !== null);
    return {
      payment: paymentView(row),
      organisation: { name: client?.name ?? "", logoUrl: client?.logoUrl ?? null },
      centre: { name: row.institute.name, city: row.institute.city },
      student: { name: nameOf(row.student), email: row.student.email, phone: row.student.phone },
      account: {
        title: row.studentFee.title,
        net,
        paidAfter,
        balanceAfter: Math.max(0, net - paidAfter),
      },
      fields: shown,
      amountInWords: rupeesInWords(row.amount),
      note: settings.receiptNote,
      gst: (row.gst as FeeReceiptGst | null) ?? null,
    };
  }

  /** Payments between two days, e.g. for counting the day's cash. */
  async collection(f: {
    from: string;
    to: string;
    mode?: string;
    instituteId?: string;
    includeVoid?: boolean;
  }): Promise<FeeCollectionView> {
    if (f.to < f.from) throw new BadRequestException("The range ends before it starts");
    if (daysBetween(f.from, f.to) > 366) throw new BadRequestException("At most a year at a time");
    const rows = await this.prisma.feePayment.findMany({
      where: {
        paidOn: { gte: dateOnly(f.from), lte: dateOnly(f.to) },
        ...(f.mode ? { mode: f.mode } : {}),
        ...(f.instituteId ? { instituteId: f.instituteId } : {}),
        ...(f.includeVoid ? {} : { status: "PAID" }),
      },
      include: PAYMENT_INCLUDE,
      orderBy: [{ paidOn: "desc" }, { createdAt: "desc" }],
      take: 2000,
    });
    const paid = rows.filter((r) => r.status === "PAID");
    return {
      rows: rows.map(paymentView),
      total: paid.reduce((s, r) => s + r.amount, 0),
      byMode: byMode(paid),
    };
  }

  // ---------------------------------------------------- overview and dues

  private async activeAccounts(instituteId?: string) {
    return this.prisma.studentFee.findMany({
      where: { status: "ACTIVE", ...(instituteId ? { instituteId } : {}) },
      include: SUMMARY_INCLUDE,
    });
  }

  async overview(instituteId?: string): Promise<FeeOverview> {
    const today = todayIndia();
    const monthStart = `${today.slice(0, 7)}-01`;
    const [accounts, monthPayments, recent] = await Promise.all([
      this.activeAccounts(instituteId),
      this.prisma.feePayment.findMany({
        where: {
          status: "PAID",
          paidOn: { gte: dateOnly(monthStart), lte: dateOnly(today) },
          ...(instituteId ? { instituteId } : {}),
        },
        select: { amount: true, mode: true, paidOn: true, instituteId: true },
      }),
      this.prisma.feePayment.findMany({
        where: instituteId ? { instituteId } : {},
        include: PAYMENT_INCLUDE,
        orderBy: { createdAt: "desc" },
        take: 8,
      }),
    ]);
    const views = accounts.map((a) => summaryView(a, today));
    const weekEnd = addDays(today, 7);
    let dueNext7Days = 0;
    for (const a of accounts) {
      const net = a.gross - a.discount;
      const paid = a.payments.reduce((s, p) => s + p.amount, 0);
      for (const i of standingOf(a.instalments, paid, net, false, today).instalments) {
        if (i.balance > 0 && i.dueDate >= today && i.dueDate <= weekEnd) dueNext7Days += i.balance;
      }
    }

    // Head office sees every centre side by side.
    let byCentre: FeeOverview["byCentre"] = [];
    if (!this.ctx.own() && !instituteId) {
      // Institutes are not filtered by the tenancy layer: name the client.
      const centres = await this.prisma.institute.findMany({
        where: { clientId: currentClientId(), isActive: true },
        select: { id: true, name: true },
        orderBy: [{ isMain: "desc" }, { name: "asc" }],
      });
      byCentre = centres.map((c) => {
        const mine = views.filter((v) => v.instituteId === c.id);
        return {
          id: c.id,
          name: c.name,
          collectedThisMonth: monthPayments
            .filter((p) => p.instituteId === c.id)
            .reduce((s, p) => s + p.amount, 0),
          outstanding: mine.reduce((s, v) => s + v.balance, 0),
          overdue: mine.reduce((s, v) => s + v.overdue, 0),
        };
      });
    }

    return {
      collectedToday: monthPayments
        .filter((p) => isoDate(p.paidOn) === today)
        .reduce((s, p) => s + p.amount, 0),
      collectedThisMonth: monthPayments.reduce((s, p) => s + p.amount, 0),
      outstanding: views.reduce((s, v) => s + v.balance, 0),
      overdue: views.reduce((s, v) => s + v.overdue, 0),
      overdueAccounts: views.filter((v) => v.standing === "OVERDUE").length,
      dueNext7Days,
      accounts: views.length,
      byMode: byMode(monthPayments),
      byCentre,
      recent: recent.map(paymentView),
    };
  }

  async dues(instituteId?: string, cohortId?: string): Promise<FeeDuesView> {
    const today = todayIndia();
    const horizon = addDays(today, 30);
    const accounts = (await this.activeAccounts(instituteId)).filter(
      (a) => !cohortId || a.cohortId === cohortId,
    );
    const overdue: FeeDueRow[] = [];
    const upcoming: FeeDueRow[] = [];
    for (const a of accounts) {
      const net = a.gross - a.discount;
      const paid = a.payments.reduce((s, p) => s + p.amount, 0);
      for (const i of standingOf(a.instalments, paid, net, false, today).instalments) {
        if (i.balance <= 0) continue;
        const row: FeeDueRow = {
          instalmentId: i.id,
          accountId: a.id,
          student: { id: a.student.id, name: nameOf(a.student) },
          instituteName: a.institute.name,
          cohortName: a.cohort?.name ?? null,
          label: `${a.title} — ${i.label}`,
          dueDate: i.dueDate,
          amount: i.amount,
          balance: i.balance,
          daysOverdue: daysBetween(i.dueDate, today),
          lastRemindedAt: i.lastRemindedAt,
        };
        if (i.status === "OVERDUE") overdue.push(row);
        else if (i.dueDate <= horizon) upcoming.push(row);
      }
    }
    overdue.sort((x, y) => y.daysOverdue - x.daysOverdue || y.balance - x.balance);
    upcoming.sort((x, y) => x.dueDate.localeCompare(y.dueDate));
    return { overdue, upcoming };
  }

  // -------------------------------------------------------------- reminders

  /**
   * Reminds each account's student about what is overdue (or else next due).
   * Someone reminded in the last day is skipped, so a double click or the
   * daily job right after a manual reminder doesn't send two.
   */
  async remind(actorId: string | null, accountIds: string[]): Promise<FeeReminderResult> {
    const today = todayIndia();
    const accounts = await this.prisma.studentFee.findMany({
      where: { id: { in: accountIds } },
      include: SUMMARY_INCLUDE,
    });
    let sent = 0;
    for (const a of accounts) {
      const ok = await this.remindAccount(a, today, { minGapDays: 1, upcomingWithinDays: 30 });
      if (ok) sent++;
    }
    if (actorId && sent) {
      await this.audit.record({
        actorId,
        action: "fees.reminders_sent",
        entityType: "StudentFee",
        after: { sent, accounts: accountIds.length },
      });
    }
    return { sent, skipped: accountIds.length - sent };
  }

  /** One reminder for one account, if it is due one. Returns whether it was sent. */
  private async remindAccount(
    a: Prisma.StudentFeeGetPayload<{ include: typeof SUMMARY_INCLUDE }>,
    today: string,
    rule: { minGapDays: number; upcomingWithinDays: number },
  ): Promise<boolean> {
    if (a.status !== "ACTIVE") return false;
    const net = a.gross - a.discount;
    const paid = a.payments.reduce((s, p) => s + p.amount, 0);
    const st = standingOf(a.instalments, paid, net, false, today);
    const late = st.instalments.filter((i) => i.status === "OVERDUE");
    const soon = st.instalments.filter(
      (i) =>
        i.balance > 0 &&
        i.status !== "OVERDUE" &&
        daysBetween(today, i.dueDate) <= rule.upcomingWithinDays,
    );
    const about = late.length ? late : soon.slice(0, 1);
    if (!about.length) return false;
    const recent = about.some(
      (i) =>
        i.lastRemindedAt &&
        Date.now() - new Date(i.lastRemindedAt).getTime() < rule.minGapDays * DAY - 60_000,
    );
    if (recent) return false;

    const amount = about.reduce((s, i) => s + i.balance, 0);
    const first = about[0]!;
    const when = dateOnly(first.dueDate).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
    const reminder = {
      eventType: late.length ? "fees.overdue" : "fees.due_soon",
      category: "fees",
      title: late.length ? "Fee overdue" : "Fee due soon",
      body: late.length
        ? `${formatRupees(amount)} of ${a.title} is overdue (since ${when}). Please pay at the centre office.`
        : `${formatRupees(amount)} of ${a.title} (${first.label}) is due on ${when}.`,
      data: { accountId: a.id },
      channels: ["EMAIL" as const],
    };
    await this.guardians.tell(a.studentId, reminder);
    await this.notifications.enqueue({
      userId: a.studentId,
      eventType: late.length ? "fees.overdue" : "fees.due_soon",
      category: "fees",
      title: late.length ? "Fee overdue" : "Fee due soon",
      body: late.length
        ? `${formatRupees(amount)} of ${a.title} is overdue (since ${when}). Please pay at the centre office.`
        : `${formatRupees(amount)} of ${a.title} (${first.label}) is due on ${when}.`,
      data: { accountId: a.id, link: "/fees" },
      channels: ["EMAIL"],
    });
    await this.prisma.feeInstalment.updateMany({
      where: { id: { in: about.map((i) => i.id) } },
      data: { lastRemindedAt: new Date() },
    });
    return true;
  }

  /**
   * The daily job, run as one client: reminds before an instalment is due
   * (once, `remindDaysBefore` days ahead) and again every
   * `overdueEveryDays` while it is overdue.
   */
  async autoRemind(): Promise<number> {
    const settings = await this.config.settings();
    if (!settings.autoReminders) return 0;
    const today = todayIndia();
    const ahead = addDays(today, settings.remindDaysBefore);
    // Accounts with something unpaid due by the reminder horizon.
    const accounts = await this.prisma.studentFee.findMany({
      where: { status: "ACTIVE", instalments: { some: { dueDate: { lte: dateOnly(ahead) } } } },
      include: SUMMARY_INCLUDE,
    });
    let sent = 0;
    for (const a of accounts) {
      const ok = await this.remindAccount(a, today, {
        minGapDays: Math.max(1, settings.overdueEveryDays),
        upcomingWithinDays: settings.remindDaysBefore,
      });
      if (ok) sent++;
    }
    return sent;
  }
}
