import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { AuditModule } from "../audit/audit.module";
import { CentreModule } from "../centre/centre.module";
import { GuardiansModule } from "../guardians/guardians.module";
import { NotificationModule } from "../notifications/notification.module";
import { PtmBookingsService } from "./ptm-bookings.service";
import { PtmEventsService } from "./ptm-events.service";
import {
  PTM_REMINDER_QUEUE,
  PtmRemindersProcessor,
  PtmRemindersScheduler,
} from "./ptm-reminders.processor";
import { MyPtmController, PtmEventsController, PtmMeetingsController } from "./ptm.controller";

/** Parent–teacher meetings (licensing phase 6, ADR-0029). */
@Module({
  imports: [
    AuditModule,
    CentreModule,
    GuardiansModule,
    NotificationModule,
    BullModule.registerQueue({ name: PTM_REMINDER_QUEUE }),
  ],
  controllers: [PtmEventsController, PtmMeetingsController, MyPtmController],
  providers: [PtmEventsService, PtmBookingsService, PtmRemindersProcessor, PtmRemindersScheduler],
  exports: [PtmBookingsService],
})
export class PtmModule {}
