import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { AuditModule } from "../audit/audit.module";
import { CentreModule } from "../centre/centre.module";
import { GuardiansModule } from "../guardians/guardians.module";
import { NotificationModule } from "../notifications/notification.module";
import { FeeAccountsService } from "./fee-accounts.service";
import { FeeConfigService } from "./fee-config.service";
import { FeePaymentsService } from "./fee-payments.service";
import {
  FEE_REMINDER_QUEUE,
  FeeRemindersProcessor,
  FeeRemindersScheduler,
} from "./fee-reminders.processor";
import { FeeConfigController, FeesController, MyFeesController } from "./fees.controller";

/** Fees & payments (licensing phase 5, ADR-0028). */
@Module({
  imports: [
    AuditModule,
    CentreModule,
    GuardiansModule,
    NotificationModule,
    BullModule.registerQueue({ name: FEE_REMINDER_QUEUE }),
  ],
  controllers: [FeesController, FeeConfigController, MyFeesController],
  providers: [
    FeeConfigService,
    FeeAccountsService,
    FeePaymentsService,
    FeeRemindersProcessor,
    FeeRemindersScheduler,
  ],
  exports: [FeeAccountsService, FeePaymentsService],
})
export class FeesModule {}
