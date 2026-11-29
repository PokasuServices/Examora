import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { currentClientId } from "@examora/tenancy";
import type { Prisma } from "@examora/database";
import type {
  FeeCustomFieldInput,
  FeeCustomFieldView,
  FeeFieldTarget,
  FeeFieldType,
  FeePlanInput,
  FeePlanInstalment,
  FeePlanView,
  FeeSettingsView,
} from "@examora/types";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { AuditService } from "../audit/audit.service";
import { CentreContext } from "../centre/centre-context";
import { PrismaService } from "../prisma/prisma.service";
import { checkItems, fieldKey, readItems, sumOf } from "./fees.util";

const PLAN_INCLUDE = {
  institute: { select: { name: true } },
  _count: { select: { accounts: { where: { status: "ACTIVE" } } } },
} as const;
type PlanRow = Prisma.FeePlanGetPayload<{ include: typeof PLAN_INCLUDE }>;

export function readPlanInstalments(json: unknown): FeePlanInstalment[] {
  if (!Array.isArray(json)) return [];
  return json.map((r) => ({
    label: String(r?.label ?? ""),
    amount: Number(r?.amount ?? 0),
    dueAfterDays: Number(r?.dueAfterDays ?? 0),
  }));
}

function planView(r: PlanRow): FeePlanView {
  const items = readItems(r.items);
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    instituteId: r.instituteId,
    instituteName: r.institute?.name ?? null,
    items,
    instalments: readPlanInstalments(r.instalments),
    total: sumOf(items),
    isActive: r.isActive,
    accounts: r._count.accounts,
  };
}

type FieldRow = Prisma.FeeCustomFieldGetPayload<object>;
export const fieldView = (f: FieldRow): FeeCustomFieldView => ({
  id: f.id,
  appliesTo: f.appliesTo as FeeFieldTarget,
  key: f.key,
  label: f.label,
  type: f.type as FeeFieldType,
  options: f.options,
  required: f.required,
  onReceipt: f.onReceipt,
  sortOrder: f.sortOrder,
  isActive: f.isActive,
});

const DEFAULT_SETTINGS: FeeSettingsView = {
  autoReminders: true,
  remindDaysBefore: 3,
  overdueEveryDays: 7,
  receiptNote: null,
};

/**
 * What a client sets up once: fee plans (head office for every centre, or a
 * centre for itself), its own fields on accounts and payments, and reminder
 * and receipt settings (ADR-0028).
 */
@Injectable()
export class FeeConfigService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: CentreContext,
    private readonly audit: AuditService,
  ) {}

  private headOfficeOnly() {
    if (this.ctx.own())
      throw new ForbiddenException("Only head office can change this for the organisation");
  }

  // ------------------------------------------------------------------ plans

  async plans(includeInactive = false): Promise<FeePlanView[]> {
    const rows = await this.prisma.feePlan.findMany({
      where: includeInactive ? {} : { isActive: true },
      include: PLAN_INCLUDE,
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    });
    return rows.map(planView);
  }

  private checkPlan(input: FeePlanInput) {
    if (!input.name?.trim()) throw new BadRequestException("Name the plan");
    checkItems(input.items);
    if (!input.instalments.length) throw new BadRequestException("Add at least one instalment");
    let last = -1;
    for (const i of input.instalments) {
      if (!i.label.trim()) throw new BadRequestException("Every instalment needs a name");
      if (!Number.isInteger(i.amount) || i.amount <= 0)
        throw new BadRequestException(`"${i.label}" needs an amount above zero`);
      if (!Number.isInteger(i.dueAfterDays) || i.dueAfterDays < 0 || i.dueAfterDays > 1500)
        throw new BadRequestException(`"${i.label}": due after 0 to 1,500 days`);
      if (i.dueAfterDays < last) throw new BadRequestException("Put the instalments in date order");
      last = i.dueAfterDays;
    }
    const total = sumOf(input.items);
    const parts = sumOf(input.instalments);
    if (total !== parts)
      throw new BadRequestException(
        `The instalments add up to ₹${parts.toLocaleString("en-IN")}, but the fee heads to ₹${total.toLocaleString("en-IN")}`,
      );
  }

  /** A centre-bound admin's plans are their centre's; head office picks (null = every centre). */
  private async planCentre(wanted: string | null | undefined): Promise<string | null> {
    const own = this.ctx.own();
    if (own) return own;
    if (wanted) await this.ctx.mustBeCentre(wanted);
    return wanted ?? null;
  }

  async createPlan(actorId: string, input: FeePlanInput): Promise<FeePlanView> {
    this.checkPlan(input);
    const row = await this.prisma.feePlan.create({
      data: {
        name: input.name.trim(),
        description: input.description?.trim() || null,
        instituteId: await this.planCentre(input.instituteId),
        items: input.items.map((i) => ({ label: i.label.trim(), amount: i.amount })),
        instalments: input.instalments.map((i) => ({
          label: i.label.trim(),
          amount: i.amount,
          dueAfterDays: i.dueAfterDays,
        })),
        isActive: input.isActive ?? true,
      },
      include: PLAN_INCLUDE,
    });
    await this.audit.record({
      actorId,
      action: "fees.plan_created",
      entityType: "FeePlan",
      entityId: row.id,
      after: { name: row.name, total: sumOf(input.items) },
    });
    return planView(row);
  }

  async updatePlan(actorId: string, id: string, input: FeePlanInput): Promise<FeePlanView> {
    const existing = await this.prisma.feePlan.findFirst({ where: { id } });
    if (!existing) throw new NotFoundException("Fee plan not found");
    if (this.ctx.own() && !existing.instituteId)
      throw new ForbiddenException("This plan belongs to head office");
    this.checkPlan(input);
    const row = await this.prisma.feePlan.update({
      where: { id },
      data: {
        name: input.name.trim(),
        description: input.description?.trim() || null,
        instituteId: await this.planCentre(input.instituteId),
        items: input.items.map((i) => ({ label: i.label.trim(), amount: i.amount })),
        instalments: input.instalments.map((i) => ({
          label: i.label.trim(),
          amount: i.amount,
          dueAfterDays: i.dueAfterDays,
        })),
        isActive: input.isActive ?? existing.isActive,
      },
      include: PLAN_INCLUDE,
    });
    await this.audit.record({
      actorId,
      action: "fees.plan_updated",
      entityType: "FeePlan",
      entityId: id,
      after: { name: row.name, isActive: row.isActive },
    });
    return planView(row);
  }

  // ---------------------------------------------------------- custom fields

  async fields(includeInactive = true): Promise<FeeCustomFieldView[]> {
    const rows = await this.prisma.feeCustomField.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: [{ appliesTo: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
    });
    return rows.map(fieldView);
  }

  private checkField(input: Pick<FeeCustomFieldInput, "label" | "type" | "options">) {
    if (!input.label?.trim()) throw new BadRequestException("Name the field");
    if (input.type === "SELECT") {
      const opts = (input.options ?? []).map((o) => o.trim()).filter(Boolean);
      if (opts.length < 2) throw new BadRequestException("A choice needs at least two options");
    }
  }

  async createField(actorId: string, input: FeeCustomFieldInput): Promise<FeeCustomFieldView> {
    this.headOfficeOnly();
    this.checkField(input);
    const base = fieldKey(input.label);
    const taken = new Set(
      (
        await this.prisma.feeCustomField.findMany({
          where: { appliesTo: input.appliesTo },
          select: { key: true },
        })
      ).map((f) => f.key),
    );
    let key = base;
    for (let n = 2; taken.has(key); n++) key = `${base}_${n}`;
    const count = await this.prisma.feeCustomField.count({
      where: { appliesTo: input.appliesTo },
    });
    const row = await this.prisma.feeCustomField.create({
      data: {
        appliesTo: input.appliesTo,
        key,
        label: input.label.trim(),
        type: input.type,
        options:
          input.type === "SELECT" ? (input.options ?? []).map((o) => o.trim()).filter(Boolean) : [],
        required: input.required ?? false,
        onReceipt: input.onReceipt ?? false,
        sortOrder: input.sortOrder ?? count,
        isActive: input.isActive ?? true,
      },
    });
    await this.audit.record({
      actorId,
      action: "fees.field_created",
      entityType: "FeeCustomField",
      entityId: row.id,
      after: { label: row.label, appliesTo: row.appliesTo, type: row.type },
    });
    return fieldView(row);
  }

  /** Where a field applies and its key never change, so stored values keep their meaning. */
  async updateField(
    actorId: string,
    id: string,
    input: Partial<FeeCustomFieldInput>,
  ): Promise<FeeCustomFieldView> {
    this.headOfficeOnly();
    const existing = await this.prisma.feeCustomField.findFirst({ where: { id } });
    if (!existing) throw new NotFoundException("Field not found");
    const type = (input.type ?? existing.type) as FeeFieldType;
    const options = input.options ?? existing.options;
    this.checkField({ label: input.label ?? existing.label, type, options });
    const row = await this.prisma.feeCustomField.update({
      where: { id },
      data: {
        label: input.label?.trim(),
        type,
        options: type === "SELECT" ? options.map((o) => o.trim()).filter(Boolean) : [],
        required: input.required,
        onReceipt: input.onReceipt,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
      },
    });
    await this.audit.record({
      actorId,
      action: "fees.field_updated",
      entityType: "FeeCustomField",
      entityId: id,
      after: { label: row.label, isActive: row.isActive },
    });
    return fieldView(row);
  }

  // --------------------------------------------------------------- settings

  async settings(): Promise<FeeSettingsView> {
    const row = await this.prisma.feeSettings.findFirst({});
    if (!row) return { ...DEFAULT_SETTINGS };
    return {
      autoReminders: row.autoReminders,
      remindDaysBefore: row.remindDaysBefore,
      overdueEveryDays: row.overdueEveryDays,
      receiptNote: row.receiptNote,
    };
  }

  async updateSettings(actorId: string, input: Partial<FeeSettingsView>): Promise<FeeSettingsView> {
    this.headOfficeOnly();
    const data = {
      autoReminders: input.autoReminders,
      remindDaysBefore: input.remindDaysBefore,
      overdueEveryDays: input.overdueEveryDays,
      receiptNote: input.receiptNote === undefined ? undefined : input.receiptNote?.trim() || null,
    };
    await this.prisma.feeSettings.upsert({
      where: { clientId: currentClientId() },
      create: { clientId: currentClientId(), ...DEFAULT_SETTINGS, ...stripUndefined(data) },
      update: data,
    });
    await this.audit.record({
      actorId,
      action: "fees.settings_updated",
      entityType: "FeeSettings",
      entityId: currentClientId(),
      after: stripUndefined(data),
    });
    return this.settings();
  }
}

function stripUndefined<T extends Record<string, unknown>>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}
