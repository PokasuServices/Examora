import { Injectable, Logger, type OnApplicationBootstrap } from "@nestjs/common";
import { InjectQueue, Processor, WorkerHost } from "@nestjs/bullmq";
import type { Queue } from "bullmq";
import { runAsSystem, runWithTenant } from "@examora/tenancy";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { PrismaService } from "../prisma/prisma.service";
import { LicenceService } from "../tenancy/licence.service";
import { FeePaymentsService } from "./fee-payments.service";

export const FEE_REMINDER_QUEUE = "fee-reminders";
const SCHEDULER_ID = "fee-reminders-daily";

/** Every morning at 9 in India: each client with the fees module sends its reminders. */
@Processor(FEE_REMINDER_QUEUE)
export class FeeRemindersProcessor extends WorkerHost {
  private readonly logger = new Logger(FeeRemindersProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly licences: LicenceService,
    private readonly payments: FeePaymentsService,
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
        if (licence.block || !licence.modules.includes("fees")) continue;
        const sent = await runWithTenant(c.id, null, () => this.payments.autoRemind());
        if (sent) this.logger.log(`Sent ${sent} fee reminder(s) for client ${c.id}`);
      } catch (err) {
        this.logger.error(`Fee reminders failed for client ${c.id}: ${String(err)}`);
      }
    }
  }
}

/** Keeps the daily repeat in place (not under tests, which run the job directly). */
@Injectable()
export class FeeRemindersScheduler implements OnApplicationBootstrap {
  private readonly logger = new Logger(FeeRemindersScheduler.name);

  constructor(@InjectQueue(FEE_REMINDER_QUEUE) private readonly queue: Queue) {}

  async onApplicationBootstrap(): Promise<void> {
    if (process.env.NODE_ENV === "test") return;
    try {
      await this.queue.upsertJobScheduler(
        SCHEDULER_ID,
        { pattern: "0 9 * * *", tz: "Asia/Kolkata" },
        { name: "send-fee-reminders", opts: { attempts: 2, removeOnComplete: 50 } },
      );
    } catch (err) {
      this.logger.warn(`Couldn't schedule fee reminders: ${String(err)}`);
    }
  }
}
