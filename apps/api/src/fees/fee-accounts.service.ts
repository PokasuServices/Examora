import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { currentClientId } from "@examora/tenancy";
import type { Prisma } from "@examora/database";
import type {
  FeeAccountInput,
  FeeAccountSummary,
  FeeAccountUpdate,
  FeeAccountView,
  FeeOptions,
  FeeScheduleRow,
  FeeStanding,
  MyFeesView,
} from "@examora/types";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { AuditService } from "../audit/audit.service";
import { CentreContext, nameOf } from "../centre/centre-context";
import { PrismaService } from "../prisma/prisma.service";
import { FeeConfigService } from "./fee-config.service";
import { ACCOUNT_INCLUDE, accountView, customOf, SUMMARY_INCLUDE, summaryView } from "./fee-views";
import {
  checkItems,
  checkSchedule,
  cleanCustomValues,
  dateOnly,
  sumOf,
  cleanItem,
} from "./fees.util";

export interface AccountFilter {
  standing?: FeeStanding | "ALL";
  q?: string;
  instituteId?: string;
  cohortId?: string;
}

/** Students' fee accounts: a plan applied to a student, with their own schedule (ADR-0028). */
@Injectable()
export class FeeAccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: CentreContext,
    private readonly config: FeeConfigService,
    private readonly audit: AuditService,
  ) {}

  async list(f: AccountFilter = {}): Promise<FeeAccountSummary[]> {
    const q = f.q?.trim();
    const where: Prisma.StudentFeeWhereInput = {
      ...(f.standing === "CANCELLED"
        ? { status: "CANCELLED" }
        : f.standing === "ALL"
          ? {}
          : { status: "ACTIVE" }),
      ...(f.instituteId ? { instituteId: f.instituteId } : {}),
      ...(f.cohortId ? { cohortId: f.cohortId } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { student: { firstName: { contains: q, mode: "insensitive" } } },
              { student: { lastName: { contains: q, mode: "insensitive" } } },
              { student: { email: { contains: q, mode: "insensitive" } } },
            ],
          }
        : {}),
    };
    const rows = await this.prisma.studentFee.findMany({
      where,
      include: SUMMARY_INCLUDE,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: 1000,
    });
    const views = rows.map((r) => summaryView(r));
    const wanted = f.standing && !["ALL", "CANCELLED"].includes(f.standing) ? f.standing : null;
    const out = wanted ? views.filter((v) => v.standing === wanted) : views;
    // Most urgent first: overdue (largest first), then by next due date.
    return out.sort(
      (a, b) =>
        b.overdue - a.overdue ||
        (a.nextDue?.date ?? "9999").localeCompare(b.nextDue?.date ?? "9999") ||
        a.student.name.localeCompare(b.student.name),
    );
  }

  async get(id: string): Promise<FeeAccountView> {
    const row = await this.prisma.studentFee.findFirst({ where: { id }, include: ACCOUNT_INCLUDE });
    if (!row) throw new NotFoundException("Fee account not found");
    return accountView(row);
  }

  /** Students to pick from when applying a plan, with their batches and existing accounts. */
  async students(q?: string) {
    const term = q?.trim();
    const rows = await this.prisma.user.findMany({
      where: {
        deletedAt: null,
        roles: { some: { role: { name: "STUDENT" } } },
        ...(term
          ? {
              OR: [
                { firstName: { contains: term, mode: "insensitive" } },
                { lastName: { contains: term, mode: "insensitive" } },
                { email: { contains: term, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        instituteId: true,
        institute: { select: { name: true } },
        cohortMemberships: { select: { cohort: { select: { id: true, name: true } } } },
        _count: { select: { feeAccounts: { where: { status: "ACTIVE" } } } },
      },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      take: 30,
    });
    return rows.map((u) => ({
      id: u.id,
      name: nameOf(u),
      email: u.email,
      instituteId: u.instituteId,
      instituteName: u.institute?.name ?? null,
      batches: u.cohortMemberships.map((m) => m.cohort),
      accounts: u._count.feeAccounts,
    }));
  }

  async options(): Promise<FeeOptions> {
    const own = this.ctx.own();
    const [plans, batches, centres, fields] = await Promise.all([
      this.config.plans(),
      this.prisma.cohort.findMany({
        where: { isActive: true },
        select: { id: true, name: true, instituteId: true },
        orderBy: { name: "asc" },
      }),
      this.prisma.institute.findMany({
        // Institutes are not filtered by the tenancy layer: name the client.
        where: { clientId: currentClientId(), isActive: true, ...(own ? { id: own } : {}) },
        select: { id: true, name: true },
        orderBy: [{ isMain: "desc" }, { name: "asc" }],
      }),
      this.config.fields(false),
    ]);
    const gst = await this.prisma.feeSettings.findFirst({ select: { gstEnabled: true } });
    return { plans, batches, centres, fields, gstEnabled: gst?.gstEnabled ?? false };
  }

  private cleanSchedule(rows: FeeScheduleRow[]): FeeScheduleRow[] {
    return rows.map((r) => ({
      label: r.label.trim(),
      amount: r.amount,
      dueDate: r.dueDate.slice(0, 10),
    }));
  }

  async create(actorId: string, input: FeeAccountInput): Promise<FeeAccountView> {
    const student = await this.prisma.user.findFirst({
      where: {
        id: input.studentId,
        deletedAt: null,
        roles: { some: { role: { name: "STUDENT" } } },
      },
      select: { id: true, instituteId: true, firstName: true, lastName: true, email: true },
    });
    if (!student) throw new NotFoundException("Student not found");
    const instituteId = student.instituteId ?? (await this.ctx.target());

    if (input.planId) {
      const plan = await this.prisma.feePlan.findFirst({
        where: { id: input.planId, isActive: true },
        select: { instituteId: true },
      });
      if (!plan) throw new NotFoundException("Fee plan not found");
      if (plan.instituteId && plan.instituteId !== instituteId)
        throw new BadRequestException("That plan is for another centre");
    }
    if (input.cohortId) {
      const cohort = await this.prisma.cohort.findFirst({
        where: { id: input.cohortId },
        select: { instituteId: true },
      });
      if (!cohort || cohort.instituteId !== instituteId)
        throw new BadRequestException("Pick a batch at the student's centre");
    }
    if (!input.title?.trim()) throw new BadRequestException("Give the fee a name");

    checkItems(input.items);
    const gross = sumOf(input.items);
    const discount = input.discount ?? 0;
    if (!Number.isInteger(discount) || discount < 0 || discount >= gross)
      throw new BadRequestException("The discount must be less than the fee");
    const schedule = this.cleanSchedule(input.instalments);
    checkSchedule(schedule, gross - discount);
    const fields = await this.config.fields();
    const customFields = cleanCustomValues(fields, "ACCOUNT", input.customFields);

    const id = await this.prisma.$transaction(async (tx) => {
      const row = await tx.studentFee.create({
        data: {
          instituteId,
          studentId: student.id,
          planId: input.planId ?? null,
          cohortId: input.cohortId ?? null,
          title: input.title.trim(),
          items: input.items.map((i) => cleanItem(i)),
          gross,
          discount,
          discountReason: discount ? input.discountReason?.trim() || null : null,
          startDate: dateOnly(input.startDate),
          customFields: customFields as Prisma.InputJsonValue,
          notes: input.notes?.trim() || null,
          createdById: actorId,
        },
        select: { id: true },
      });
      await tx.feeInstalment.createMany({
        data: schedule.map((s, i) => ({
          studentFeeId: row.id,
          seq: i + 1,
          label: s.label,
          amount: s.amount,
          dueDate: dateOnly(s.dueDate),
        })),
      });
      return row.id;
    });
    await this.audit.record({
      actorId,
      action: "fees.account_created",
      entityType: "StudentFee",
      entityId: id,
      after: { studentId: student.id, title: input.title, gross, discount },
    });
    return this.get(id);
  }

  async update(actorId: string, id: string, input: FeeAccountUpdate): Promise<FeeAccountView> {
    const current = await this.get(id);
    const items = input.items ?? current.items;
    if (input.items) checkItems(items);
    const gross = sumOf(items);
    const discount = input.discount ?? current.discount;
    if (!Number.isInteger(discount) || discount < 0 || discount >= gross)
      throw new BadRequestException("The discount must be less than the fee");
    const net = gross - discount;
    if (net < current.paid)
      throw new BadRequestException(
        `₹${current.paid.toLocaleString("en-IN")} has already been paid; the fee can't be less than that`,
      );
    const moneyChanged = gross !== current.gross || discount !== current.discount;
    if (moneyChanged && !input.instalments)
      throw new BadRequestException("Send the schedule again when the amount changes");
    const schedule = input.instalments ? this.cleanSchedule(input.instalments) : null;
    if (schedule) checkSchedule(schedule, net);
    if (input.cohortId) {
      const cohort = await this.prisma.cohort.findFirst({
        where: { id: input.cohortId },
        select: { instituteId: true },
      });
      if (!cohort || cohort.instituteId !== current.instituteId)
        throw new BadRequestException("Pick a batch at the student's centre");
    }
    const fields = await this.config.fields();
    const customFields =
      input.customFields === undefined
        ? undefined
        : cleanCustomValues(fields, "ACCOUNT", input.customFields, customOf(current.customFields));

    await this.prisma.$transaction(async (tx) => {
      await tx.studentFee.update({
        where: { id },
        data: {
          title: input.title?.trim() || undefined,
          cohortId: input.cohortId === undefined ? undefined : input.cohortId,
          items: input.items ? items.map((i) => cleanItem(i)) : undefined,
          gross,
          discount,
          discountReason:
            input.discountReason === undefined
              ? undefined
              : discount
                ? input.discountReason?.trim() || null
                : null,
          customFields: customFields as Prisma.InputJsonValue | undefined,
          notes: input.notes === undefined ? undefined : input.notes?.trim() || null,
          status: input.status,
        },
      });
      if (schedule) {
        const old = await tx.feeInstalment.findMany({ where: { studentFeeId: id } });
        await tx.feeInstalment.deleteMany({ where: { studentFeeId: id } });
        await tx.feeInstalment.createMany({
          data: schedule.map((s, i) => ({
            studentFeeId: id,
            seq: i + 1,
            label: s.label,
            amount: s.amount,
            dueDate: dateOnly(s.dueDate),
            // Keep "last reminded" for an instalment that kept its date.
            lastRemindedAt:
              old.find((o) => o.dueDate.toISOString().slice(0, 10) === s.dueDate)?.lastRemindedAt ??
              null,
          })),
        });
      }
    });
    await this.audit.record({
      actorId,
      action: input.status === "CANCELLED" ? "fees.account_cancelled" : "fees.account_updated",
      entityType: "StudentFee",
      entityId: id,
      before: { gross: current.gross, discount: current.discount, status: current.status },
      after: { gross, discount, status: input.status ?? current.status, schedule: !!schedule },
    });
    return this.get(id);
  }

  /** A student's own fees: active accounts, then closed ones. */
  async mine(userId: string): Promise<Omit<MyFeesView, "online">> {
    const rows = await this.prisma.studentFee.findMany({
      where: { studentId: userId },
      include: ACCOUNT_INCLUDE,
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    });
    // Staff-only notes stay with staff.
    return { accounts: rows.map((r) => ({ ...accountView(r), notes: null })) };
  }
}
