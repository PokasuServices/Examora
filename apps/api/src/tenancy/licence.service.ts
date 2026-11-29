import { Injectable, NotFoundException } from "@nestjs/common";
import { runAsSystem } from "@examora/tenancy";
import type { EffectiveLicence, InstituteUsage, LicenceModuleKey } from "@examora/types";
// NOTE: PrismaService is constructor-injected — must stay a VALUE import, see TD-011.
import { PrismaService } from "../prisma/prisma.service";
import {
  effectiveLicence,
  licenceBlocked,
  limitReached,
  moduleNotLicensed,
  STAFF_ROLES,
  type SeatKind,
} from "./licence";

const CACHE_MS = 30_000;

/** Seats count every account that isn't deleted or archived. */
const COUNTED = { deletedAt: null, status: { not: "ARCHIVED" } } as const;

/**
 * A client's licence (phase 2, ADR-0025): what it may use and how much of it.
 * Reads cross the tenancy guard on purpose (system mode) but are always
 * filtered by an explicit client id.
 */
@Injectable()
export class LicenceService {
  private readonly cache = new Map<string, { at: number; licence: EffectiveLicence }>();

  constructor(private readonly prisma: PrismaService) {}

  async forClient(clientId: string): Promise<EffectiveLicence> {
    const hit = this.cache.get(clientId);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.licence;
    const row = await this.prisma.client.findUnique({
      where: { id: clientId },
      include: { plan: true },
    });
    if (!row) throw new NotFoundException("Client not found");
    const licence = effectiveLicence(row);
    this.cache.set(clientId, { at: Date.now(), licence });
    return licence;
  }

  /** Call after the owner changes a client or a plan. */
  invalidate(clientId?: string): void {
    if (clientId) this.cache.delete(clientId);
    else this.cache.clear();
  }

  async assertActive(clientId: string): Promise<void> {
    const licence = await this.forClient(clientId);
    if (licence.block) throw licenceBlocked(licence);
  }

  async hasModule(clientId: string, key: LicenceModuleKey): Promise<boolean> {
    return (await this.forClient(clientId)).modules.includes(key);
  }

  async assertModule(clientId: string, key: LicenceModuleKey): Promise<void> {
    if (!(await this.hasModule(clientId, key))) throw moduleNotLicensed(key);
  }

  /** Staff and students per institute. People with no institute count at the head office. */
  async usage(clientId: string): Promise<InstituteUsage[]> {
    return runAsSystem(async () => {
      const institutes = await this.prisma.institute.findMany({
        where: { clientId },
        orderBy: [{ isMain: "desc" }, { name: "asc" }],
        select: { id: true, name: true, code: true, city: true, isMain: true, isActive: true },
      });
      const count = (roles: readonly string[]) =>
        this.prisma.user.groupBy({
          by: ["instituteId"],
          where: {
            clientId,
            ...COUNTED,
            roles: { some: { role: { name: { in: [...roles] as never } } } },
          },
          _count: { _all: true },
        });
      const [staff, students] = await Promise.all([count(STAFF_ROLES), count(["STUDENT"])]);
      const main = institutes.find((i) => i.isMain)?.id ?? institutes[0]?.id;
      const tally = (rows: typeof staff) => {
        const m = new Map<string, number>();
        for (const r of rows) {
          const id = r.instituteId ?? main;
          if (id) m.set(id, (m.get(id) ?? 0) + r._count._all);
        }
        return m;
      };
      const s = tally(staff);
      const st = tally(students);
      return institutes.map((i) => ({
        ...i,
        staff: s.get(i.id) ?? 0,
        students: st.get(i.id) ?? 0,
      }));
    });
  }

  /**
   * Refuses when `instituteId` (null = head office) has no free `kind` seat.
   * `adding` is how many people are about to take one.
   */
  async assertSeat(
    clientId: string,
    instituteId: string | null,
    kind: SeatKind,
    adding = 1,
  ): Promise<void> {
    const { limits } = await this.forClient(clientId);
    const limit = kind === "staff" ? limits.staffPerInstitute : limits.studentsPerInstitute;
    if (limit === null) return;
    const usage = await this.usage(clientId);
    const target = instituteId
      ? usage.find((u) => u.id === instituteId)
      : (usage.find((u) => u.isMain) ?? usage[0]);
    if (!target) return;
    const used = kind === "staff" ? target.staff : target.students;
    if (used + adding > limit) {
      const noun = kind === "staff" ? "staff" : "students";
      throw limitReached(
        adding > 1 && used < limit
          ? `${target.name} has room for ${limit - used} more ${noun} (licence limit ${limit}), not ${adding}.`
          : `${target.name} has reached its licence limit of ${limit} ${noun}.`,
      );
    }
  }

  async assertCanAddInstitute(clientId: string): Promise<void> {
    const { limits } = await this.forClient(clientId);
    if (limits.institutes === null) return;
    const active = await this.prisma.institute.count({ where: { clientId, isActive: true } });
    if (active >= limits.institutes) {
      throw limitReached(
        `The licence allows ${limits.institutes} institute${limits.institutes === 1 ? "" : "s"}.`,
      );
    }
  }
}
