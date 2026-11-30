import { Injectable, Logger } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { currentTenant } from "@examora/tenancy";
import {
  messageTopicOf,
  type EffectiveLicence,
  type LicenceModuleKey,
  type MessageAudience,
  type TextChannel,
} from "@examora/types";
import { PrismaService } from "../prisma/prisma.service";
// Resolved lazily through ModuleRef: NotificationModule is global and imports
// no feature module, so it can't import TenancyModule without a cycle.
import { LicenceService } from "../tenancy/licence.service";

export type TextDecision =
  { channel: TextChannel; suppressed?: undefined } | { channel: TextChannel; suppressed: string };

interface LicenceLookup {
  forClient(clientId: string): Promise<EffectiveLicence>;
}

/** The first moment of this month, India time. */
export function monthStartIndia(now = new Date()): Date {
  const ist = new Date(now.getTime() + 330 * 60_000);
  const month = ist.toISOString().slice(0, 7);
  return new Date(`${month}-01T00:00:00+05:30`);
}

/**
 * Whether a notification also goes by SMS or WhatsApp (phase 9, ADR-0032).
 * Yes when: it's one of the topics in MESSAGE_TOPICS, the client's licence
 * includes `messaging`, head office turned that topic on for this audience
 * (a parent's copy, or a student's own), and the monthly allowance isn't
 * used up. Someone with no mobile number gets a skipped row instead, so
 * staff can see who is missing one.
 */
@Injectable()
export class TextMessagePolicy {
  private readonly logger = new Logger(TextMessagePolicy.name);
  private licences: LicenceLookup | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly moduleRef: ModuleRef,
  ) {}

  private licence(): LicenceLookup | null {
    if (!this.licences) {
      try {
        this.licences = this.moduleRef.get(LicenceService, { strict: false });
      } catch {
        return null;
      }
    }
    return this.licences;
  }

  async decide(
    userId: string,
    eventType: string,
    data: Record<string, unknown> | undefined,
  ): Promise<TextDecision | null> {
    const topic = messageTopicOf(eventType);
    if (!topic) return null;
    const ctx = currentTenant();
    if (ctx?.kind !== "tenant") return null;
    const licences = this.licence();
    if (!licences) return null;
    const licence = await licences.forClient(ctx.clientId);
    if (licence.block || !licence.modules.includes("messaging" as LicenceModuleKey)) return null;

    const settings = await this.prisma.messagingSettings.findFirst({});
    if (!settings) return null;

    const user = await this.prisma.user.findFirst({
      where: { id: userId },
      select: { phone: true, roles: { select: { role: { select: { name: true } } } } },
    });
    if (!user) return null;
    const audience: MessageAudience | null =
      typeof data?.childId === "string"
        ? "parent"
        : user.roles.some((r) => r.role.name === "STUDENT")
          ? "student"
          : null;
    if (!audience) return null;
    const topics = audience === "parent" ? settings.parentTopics : settings.studentTopics;
    if (!topics.includes(topic)) return null;

    const channel = (settings.channel === "WHATSAPP" ? "WHATSAPP" : "SMS") as TextChannel;
    if (!user.phone?.replace(/\D/g, "")) return { channel, suppressed: "no_mobile_number" };

    const limit = licence.limits.messagesPerMonth;
    if (limit !== null) {
      const used = await this.usedThisMonth();
      if (used >= limit) {
        this.logger.warn(`Client ${ctx.clientId} has used its ${limit} texts this month`);
        return { channel, suppressed: "monthly_limit_reached" };
      }
    }
    return { channel };
  }

  /** Texts sent or on their way this month (skipped ones don't count). */
  usedThisMonth(): Promise<number> {
    return this.prisma.notificationDelivery.count({
      where: {
        channel: { in: ["SMS", "WHATSAPP"] },
        status: { notIn: ["SUPPRESSED"] },
        createdAt: { gte: monthStartIndia() },
      },
    });
  }
}
