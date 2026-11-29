import { Injectable, Logger, type OnApplicationBootstrap } from "@nestjs/common";
import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import type { Queue } from "bullmq";
import { runAsSystem, runWithTenant } from "@examora/tenancy";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { PrismaService } from "../prisma/prisma.service";
import { LicenceService } from "../tenancy/licence.service";
import { PtmBookingsService } from "./ptm-bookings.service";

export const PTM_REMINDER_QUEUE = "ptm-reminders";
const SCHEDULER_ID = "ptm-reminders-evening";

/** Every evening at 6 in India: families and hosts booked for tomorrow are reminded. */
@Processor(PTM_REMINDER_QUEUE)
export class PtmRemindersProcessor extends WorkerHost {
  private readonly logger = new Logger(PtmRemindersProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly licences: LicenceService,
    private readonly bookings: PtmBookingsService,
  ) {
    super();
  }

  async process(): Promise<void> {
    const clients = await runAsSystem(() =>
      this.prisma.client.findMany({ where: { status: "ACTIVE" }, select: { id: true } }),
    );
    for (const c of clients) {
      try {
        const licence = await this.licences.forClient(c.id);
        if (licence.block || !licence.modules.includes("ptm")) continue;
        const sent = await runWithTenant(c.id, null, () => this.bookings.remindTomorrow());
        if (sent) this.logger.log(`Sent ${sent} PTM reminder(s) for client ${c.id}`);
      } catch (err) {
        this.logger.error(`PTM reminders failed for client ${c.id}: ${String(err)}`);
      }
    }
  }
}

@Injectable()
export class PtmRemindersScheduler implements OnApplicationBootstrap {
  private readonly logger = new Logger(PtmRemindersScheduler.name);

  constructor(@InjectQueue(PTM_REMINDER_QUEUE) private readonly queue: Queue) {}

  async onApplicationBootstrap(): Promise<void> {
    if (process.env.NODE_ENV === "test") return;
    try {
      await this.queue.upsertJobScheduler(
        SCHEDULER_ID,
        { pattern: "0 18 * * *", tz: "Asia/Kolkata" },
        { name: "send-ptm-reminders", opts: { attempts: 2, removeOnComplete: 50 } },
      );
    } catch (err) {
      this.logger.warn(`Couldn't schedule PTM reminders: ${String(err)}`);
    }
  }
}
