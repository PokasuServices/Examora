import { Controller, Get } from "@nestjs/common";
import { currentClientId, currentInstituteId } from "@examora/tenancy";
import type { TenantInstituteSummary } from "@examora/types";
import { PrismaService } from "../prisma/prisma.service";

/**
 * The signed-in person's client's institutes (franchisees), for pickers such
 * as "which franchisee runs this batch". Institutes are a shared table, so
 * the client filter is explicit; staff bound to one institute see only theirs.
 */
@Controller("admin/institutes")
export class InstitutesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(): Promise<TenantInstituteSummary[]> {
    const own = currentInstituteId();
    return this.prisma.institute.findMany({
      where: { clientId: currentClientId(), isActive: true, ...(own ? { id: own } : {}) },
      orderBy: [{ isMain: "desc" }, { name: "asc" }],
      select: { id: true, name: true, code: true, isMain: true },
    });
  }
}
