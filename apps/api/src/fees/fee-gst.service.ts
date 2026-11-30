import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { currentClientId } from "@examora/tenancy";
import {
  GST_RATES,
  type FeeGstCentreInput,
  type FeeGstCentreSummary,
  type FeeGstReport,
  type FeeGstRow,
  type FeeGstSettingsInput,
  type FeeGstSettingsView,
  type FeePaymentStatus,
  type FeeReceiptGst,
} from "@examora/types";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { AuditService } from "../audit/audit.service";
import { CentreContext, nameOf } from "../centre/centre-context";
import { PrismaService } from "../prisma/prisma.service";
import { dateOnly, gstinOk, isoDate } from "./fees.util";

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** The first and last day of "2026-11". */
export function monthSpan(month: string): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

/**
 * GST on fees (phase 10, ADR-0033): head office turns it on and sets the
 * rate; each centre has its own GSTIN; receipts carry their own GST split
 * (FeePaymentsService), and this adds the monthly report for filing.
 */
@Injectable()
export class FeeGstService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: CentreContext,
    private readonly audit: AuditService,
  ) {}

  private headOffice() {
    if (this.ctx.own())
      throw new ForbiddenException("Only head office can change this for the organisation");
  }

  async enabled(): Promise<boolean> {
    const row = await this.prisma.feeSettings.findFirst({ select: { gstEnabled: true } });
    return row?.gstEnabled ?? false;
  }

  async settings(): Promise<FeeGstSettingsView> {
    const clientId = currentClientId();
    const own = this.ctx.own();
    const [row, client, centres] = await Promise.all([
      this.prisma.feeSettings.findFirst({}),
      this.prisma.client.findUnique({ where: { id: clientId }, select: { name: true } }),
      // Institutes are not filtered by the tenancy layer: name the client.
      this.prisma.institute.findMany({
        where: { clientId, isActive: true, ...(own ? { id: own } : {}) },
        select: { id: true, name: true, gstin: true, receiptPrefix: true },
        orderBy: [{ isMain: "desc" }, { name: "asc" }],
      }),
    ]);
    return {
      enabled: row?.gstEnabled ?? false,
      rate: row?.gstRate ?? 18,
      sac: row?.gstSac ?? "999293",
      legalName: row?.gstLegalName ?? null,
      organisationName: client?.name ?? "",
      centres,
    };
  }

  async updateSettings(actorId: string, input: FeeGstSettingsInput): Promise<FeeGstSettingsView> {
    this.headOffice();
    if (input.rate !== undefined && !(GST_RATES as readonly number[]).includes(input.rate))
      throw new BadRequestException(`GST is ${GST_RATES.join(", ")} per cent`);
    if (input.sac !== undefined && !/^\d{4,8}$/.test(input.sac.trim()))
      throw new BadRequestException("A SAC code is 4 to 8 digits, e.g. 999293");
    const data = {
      ...(input.enabled === undefined ? {} : { gstEnabled: input.enabled }),
      ...(input.rate === undefined ? {} : { gstRate: input.rate }),
      ...(input.sac === undefined ? {} : { gstSac: input.sac.trim() }),
      ...(input.legalName === undefined ? {} : { gstLegalName: input.legalName?.trim() || null }),
    };
    if (data.gstEnabled) {
      const withGstin = await this.prisma.institute.count({
        where: { clientId: currentClientId(), isActive: true, gstin: { not: null } },
      });
      if (!withGstin)
        throw new BadRequestException("Add at least one centre's GSTIN before turning GST on");
    }
    await this.prisma.feeSettings.upsert({
      where: { clientId: currentClientId() },
      create: { clientId: currentClientId(), ...data },
      update: data,
    });
    await this.audit.record({
      actorId,
      action: "fees.gst_settings_updated",
      entityType: "FeeSettings",
      entityId: currentClientId(),
      after: data,
    });
    return this.settings();
  }

  /** A centre's GSTIN and GST receipt prefix. */
  async updateCentre(
    actorId: string,
    instituteId: string,
    input: FeeGstCentreInput,
  ): Promise<FeeGstSettingsView> {
    this.headOffice();
    const centre = await this.prisma.institute.findFirst({
      where: { id: instituteId, clientId: currentClientId() },
      select: { id: true, gstin: true, receiptPrefix: true },
    });
    if (!centre) throw new NotFoundException("Centre not found");
    const gstin = input.gstin === undefined ? undefined : input.gstin?.trim().toUpperCase() || null;
    if (gstin && !gstinOk(gstin))
      throw new BadRequestException("That isn't a valid GSTIN; check it against the certificate");
    const prefix =
      input.receiptPrefix === undefined
        ? undefined
        : input.receiptPrefix?.trim().toUpperCase() || null;
    if (prefix && !/^[A-Z0-9]{1,5}$/.test(prefix))
      throw new BadRequestException("A receipt prefix is up to 5 letters or digits");
    // Two centres in one state may share a registration, so a GSTIN can repeat.
    if (prefix) {
      const clash = await this.prisma.institute.findFirst({
        where: { clientId: currentClientId(), receiptPrefix: prefix, id: { not: instituteId } },
        select: { name: true },
      });
      if (clash) throw new BadRequestException(`${clash.name} already uses ${prefix}`);
    }
    await this.prisma.institute.update({
      where: { id: instituteId },
      data: {
        ...(gstin === undefined ? {} : { gstin }),
        ...(prefix === undefined ? {} : { receiptPrefix: prefix }),
      },
    });
    await this.audit.record({
      actorId,
      action: "fees.gst_centre_updated",
      entityType: "Institute",
      entityId: instituteId,
      before: { gstin: centre.gstin, receiptPrefix: centre.receiptPrefix },
      after: { gstin, receiptPrefix: prefix },
    });
    return this.settings();
  }

  /** Every tax invoice in a month, by centre, for GSTR-1 and GSTR-3B. */
  async report(month: string, instituteId?: string): Promise<FeeGstReport> {
    if (!MONTH.test(month)) throw new BadRequestException("Pick a month");
    const { from, to } = monthSpan(month);
    const rows = await this.prisma.feePayment.findMany({
      where: {
        paidOn: { gte: dateOnly(from), lte: dateOnly(to) },
        ...(instituteId ? { instituteId } : {}),
      },
      include: {
        student: { select: { firstName: true, lastName: true, email: true } },
        institute: { select: { id: true, name: true } },
      },
      orderBy: [{ paidOn: "asc" }, { receiptNo: "asc" }],
    });
    const out: FeeGstRow[] = [];
    const byCentre = new Map<string, FeeGstCentreSummary>();
    for (const r of rows) {
      const g = r.gst as FeeReceiptGst | null;
      if (!g) continue;
      const c = byCentre.get(r.institute.id) ?? {
        id: r.institute.id,
        name: r.institute.name,
        gstin: g.gstin,
        invoices: 0,
        gross: 0,
        taxable: 0,
        cgst: 0,
        sgst: 0,
        exempt: 0,
        cancelled: 0,
      };
      if (r.status === "VOID") c.cancelled++;
      else {
        c.invoices++;
        c.gross += r.amount * 100;
        c.taxable += g.taxable;
        c.cgst += g.cgst;
        c.sgst += g.sgst;
        c.exempt += g.exempt;
      }
      byCentre.set(r.institute.id, c);
      out.push({
        paymentId: r.id,
        receiptNo: r.receiptNo,
        paidOn: isoDate(r.paidOn),
        student: nameOf(r.student),
        centre: r.institute.name,
        gstin: g.gstin,
        status: r.status as FeePaymentStatus,
        amount: r.amount * 100,
        taxable: g.taxable,
        cgst: g.cgst,
        sgst: g.sgst,
        exempt: g.exempt,
      });
    }
    return { month, centres: [...byCentre.values()], rows: out };
  }
}
