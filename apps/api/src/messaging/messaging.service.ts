import { BadRequestException, ForbiddenException, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { currentClientId, currentInstituteId } from "@examora/tenancy";
import {
  MESSAGE_TOPICS,
  type MessageAudience,
  type MessageTopic,
  type MessagingSettingsInput,
  type MessagingSettingsView,
  type TextChannel,
  type TextMessageLog,
  type TextMessageRow,
  type TextMessageStatus,
} from "@examora/types";
import type { Prisma } from "@examora/database";
import type { AppConfig } from "../config/configuration";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { AuditService } from "../audit/audit.service";
import { monthStartIndia } from "../notifications/text-message-policy.service";
import { PrismaService } from "../prisma/prisma.service";
import { LicenceService } from "../tenancy/licence.service";

const TEXT_CHANNELS = ["SMS", "WHATSAPP"] as const;

/** Keeps the topics a client may send to an audience, in catalogue order. */
export function cleanTopics(audience: MessageAudience, topics: readonly string[]): MessageTopic[] {
  return MESSAGE_TOPICS.filter(
    (t) => (t.audiences as readonly string[]).includes(audience) && topics.includes(t.key),
  ).map((t) => t.key);
}

/** How a delivery row reads to staff. */
export function textStatusOf(d: {
  status: string;
  providerMessageId: string | null;
}): TextMessageStatus {
  if (d.status === "SUPPRESSED") return "SKIPPED";
  if (d.status === "FAILED") return "FAILED";
  if (d.status === "QUEUED" || d.status === "RETRIED") return "QUEUED";
  return d.providerMessageId?.startsWith("stub-") ? "LOGGED" : "SENT";
}

const nameOf = (u: { firstName: string | null; lastName: string | null; email: string }) =>
  [u.firstName, u.lastName].filter(Boolean).join(" ") || u.email;

/**
 * A client's text-message settings and usage (phase 9, ADR-0032): which
 * alerts also go to parents' and students' phones, and how many texts were
 * sent this month against the licence's allowance. Head office only.
 */
@Injectable()
export class MessagingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly licences: LicenceService,
    private readonly audit: AuditService,
    private readonly configService: ConfigService,
  ) {}

  private headOffice(): string {
    if (currentInstituteId())
      throw new ForbiddenException(
        "Only a head-office admin can change text messages for the organisation.",
      );
    return currentClientId();
  }

  async view(): Promise<MessagingSettingsView> {
    const clientId = this.headOffice();
    const [licence, row] = await Promise.all([
      this.licences.forClient(clientId),
      this.prisma.messagingSettings.findFirst({}),
    ]);
    const since = monthStartIndia();
    const byStatus = await this.prisma.notificationDelivery.groupBy({
      by: ["status"],
      where: { channel: { in: [...TEXT_CHANNELS] }, createdAt: { gte: since } },
      _count: { _all: true },
    });
    const count = (pred: (s: string) => boolean) =>
      byStatus.filter((g) => pred(g.status)).reduce((n, g) => n + g._count._all, 0);
    const phoneMissing = (role: string): Prisma.UserWhereInput => ({
      status: "ACTIVE",
      roles: { some: { role: { name: role as never } } },
      OR: [{ phone: null }, { phone: "" }],
    });
    const [parents, students] = await Promise.all([
      this.prisma.user.count({ where: phoneMissing("GUARDIAN") }),
      this.prisma.user.count({ where: phoneMissing("STUDENT") }),
    ]);
    const { twilio } = this.configService.getOrThrow<AppConfig>("app").notifications;
    const ist = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 7);
    return {
      licensed: !licence.block && licence.modules.includes("messaging"),
      channel: (row?.channel === "WHATSAPP" ? "WHATSAPP" : "SMS") as TextChannel,
      parentTopics: cleanTopics("parent", row?.parentTopics ?? []),
      studentTopics: cleanTopics("student", row?.studentTopics ?? []),
      providerReady: {
        sms: twilio.configured && !!twilio.smsFrom,
        whatsapp: twilio.configured && !!twilio.whatsappFrom,
      },
      usage: {
        month: ist,
        sent: count((s) => s !== "SUPPRESSED" && s !== "FAILED"),
        failed: count((s) => s === "FAILED"),
        skipped: count((s) => s === "SUPPRESSED"),
        limit: licence.limits.messagesPerMonth,
      },
      withoutPhone: { parents, students },
    };
  }

  async update(actorId: string, input: MessagingSettingsInput): Promise<MessagingSettingsView> {
    const clientId = this.headOffice();
    await this.licences.assertModule(clientId, "messaging");
    if (input.channel && !TEXT_CHANNELS.includes(input.channel))
      throw new BadRequestException("Choose SMS or WhatsApp");
    const data = {
      ...(input.channel ? { channel: input.channel } : {}),
      ...(input.parentTopics ? { parentTopics: cleanTopics("parent", input.parentTopics) } : {}),
      ...(input.studentTopics
        ? { studentTopics: cleanTopics("student", input.studentTopics) }
        : {}),
    };
    await this.prisma.messagingSettings.upsert({
      where: { clientId },
      create: { clientId, ...data },
      update: data,
    });
    await this.audit.record({
      actorId,
      action: "messaging.settings_updated",
      entityType: "MessagingSettings",
      entityId: clientId,
      after: data,
    });
    return this.view();
  }

  /** The latest texts, newest first. */
  async log(status?: string): Promise<TextMessageLog> {
    this.headOffice();
    const statusWhere: Prisma.NotificationDeliveryWhereInput =
      status === "FAILED"
        ? { status: "FAILED" }
        : status === "SKIPPED"
          ? { status: "SUPPRESSED" }
          : {};
    const rows = await this.prisma.notificationDelivery.findMany({
      where: { channel: { in: [...TEXT_CHANNELS] }, ...statusWhere },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        notification: {
          select: {
            title: true,
            data: true,
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                phone: true,
                roles: { select: { role: { select: { name: true } } } },
              },
            },
          },
        },
      },
    });
    return {
      rows: rows.map((d): TextMessageRow => {
        const u = d.notification.user;
        const data = (d.notification.data ?? {}) as Record<string, unknown>;
        return {
          id: d.id,
          at: d.createdAt.toISOString(),
          channel: d.channel as TextChannel,
          status: textStatusOf(d),
          recipient: {
            id: u.id,
            name: nameOf(u),
            isParent:
              typeof data.childId === "string" || u.roles.some((r) => r.role.name === "GUARDIAN"),
            phone: u.phone || null,
          },
          title: d.notification.title,
          reason: d.suppressedReason ?? d.lastError ?? null,
        };
      }),
    };
  }
}
