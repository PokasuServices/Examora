import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { currentClientId, currentInstituteId } from "@examora/tenancy";
import type { RoleName } from "@examora/types";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { TenancyService } from "../tenancy/tenancy.service";

/**
 * Which centre a coordinator-tools request is about (phase 4, ADR-0027).
 * Someone bound to a centre always works in it; a head-office admin works in
 * the centre they name, else the head office.
 */
@Injectable()
export class CentreContext {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenancy: TenancyService,
    private readonly notifications: NotificationsService,
  ) {}

  /** The caller's own centre, or null for a head-office admin. */
  own(): string | null {
    return currentInstituteId();
  }

  /** The centre to create something in. */
  async target(wanted?: string | null): Promise<string> {
    const own = this.own();
    if (own) return own;
    if (wanted) {
      await this.mustBeCentre(wanted);
      return wanted;
    }
    const main = await this.tenancy.mainInstituteId(currentClientId());
    if (!main) throw new BadRequestException("Your organisation has no open centre");
    return main;
  }

  async mustBeCentre(id: string) {
    const row = await this.prisma.institute.findFirst({
      where: { id, clientId: currentClientId(), isActive: true },
      select: { id: true, name: true },
    });
    if (!row) throw new NotFoundException("Centre not found");
    return row;
  }

  async centreName(id: string | null): Promise<string | null> {
    if (!id) return null;
    const row = await this.prisma.institute.findUnique({ where: { id }, select: { name: true } });
    return row?.name ?? null;
  }

  /** In-app notices to the centre's coordinators (and, optionally, its admins). */
  async tellCoordinators(
    instituteId: string,
    n: { eventType: string; title: string; body: string; data?: Record<string, unknown> },
    alsoRoles: RoleName[] = ["ADMINISTRATOR"],
  ): Promise<void> {
    const people = await this.prisma.user.findMany({
      where: {
        deletedAt: null,
        status: "ACTIVE",
        // Coordinators of this centre; admins of this centre or of every centre.
        OR: [
          { instituteId, roles: { some: { role: { name: "COORDINATOR" } } } },
          ...(alsoRoles.length
            ? [
                {
                  OR: [{ instituteId }, { instituteId: null }],
                  roles: { some: { role: { name: { in: alsoRoles } } } },
                },
              ]
            : []),
        ],
      },
      select: { id: true },
    });
    for (const p of people) {
      await this.notifications.enqueue({ userId: p.id, category: "centre", ...n });
    }
  }
}

export const nameOf = (u: { firstName: string | null; lastName: string | null; email: string }) =>
  `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() || u.email;
