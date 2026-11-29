import { Injectable, NotFoundException } from "@nestjs/common";
import { currentClientId } from "@examora/tenancy";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { LicenceService } from "../tenancy/licence.service";

type Notice = Omit<Parameters<NotificationsService["enqueue"]>[0], "userId">;

/**
 * Who a student's parents are, and telling them (phase 7, ADR-0030). Used by
 * attendance, fees, meetings, leave and notices so the important news about a
 * child reaches their parents too, when the client has the parents module.
 */
@Injectable()
export class GuardiansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly licences: LicenceService,
  ) {}

  /** student id → their parents' account ids (active accounts only). */
  async of(studentIds: string[]): Promise<Map<string, string[]>> {
    const out = new Map<string, string[]>();
    if (!studentIds.length) return out;
    const links = await this.prisma.guardianLink.findMany({
      where: {
        studentId: { in: [...new Set(studentIds)] },
        guardian: { deletedAt: null, status: "ACTIVE" },
      },
      select: { studentId: true, guardianId: true },
    });
    for (const l of links) out.set(l.studentId, [...(out.get(l.studentId) ?? []), l.guardianId]);
    return out;
  }

  /** The children a parent may see. */
  async childIds(guardianId: string): Promise<string[]> {
    const links = await this.prisma.guardianLink.findMany({
      where: { guardianId, student: { deletedAt: null } },
      select: { studentId: true },
    });
    return links.map((l) => l.studentId);
  }

  async mustBeChild(guardianId: string, childId: string): Promise<void> {
    const link = await this.prisma.guardianLink.findFirst({
      where: { guardianId, studentId: childId, student: { deletedAt: null } },
      select: { id: true },
    });
    if (!link) throw new NotFoundException("Child not found");
  }

  private async enabled(): Promise<boolean> {
    try {
      return await this.licences.hasModule(currentClientId(), "parents");
    } catch {
      return false;
    }
  }

  /**
   * Sends each student's parents a copy of a notification about them, the
   * title starting with the child's first name ("Arjun: Fee overdue").
   */
  async tell(studentIds: string | string[], notice: Notice): Promise<number> {
    const ids = Array.isArray(studentIds) ? studentIds : [studentIds];
    if (!ids.length || !(await this.enabled())) return 0;
    const parents = await this.of(ids);
    if (!parents.size) return 0;
    const names = new Map(
      (
        await this.prisma.user.findMany({
          where: { id: { in: [...parents.keys()] } },
          select: { id: true, firstName: true, email: true },
        })
      ).map((u) => [u.id, u.firstName || u.email]),
    );
    let sent = 0;
    for (const [studentId, guardianIds] of parents) {
      for (const userId of guardianIds) {
        await this.notifications.enqueue({
          ...notice,
          userId,
          title: `${names.get(studentId) ?? "Your child"}: ${notice.title}`,
          data: {
            ...(notice.data ?? {}),
            childId: studentId,
            link: `/parent/${studentId}`,
          },
        });
        sent++;
      }
    }
    return sent;
  }
}
