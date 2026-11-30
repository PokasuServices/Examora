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
import { SecretBoxService } from "../common/crypto/secret-box";
import { FeeGatewayService } from "./fee-gateway.service";
import { FeeGstService } from "./fee-gst.service";
import { FeeOnlineService } from "./fee-online.service";
import {
  FeeConfigController,
  FeesController,
  FeeWebhookController,
  MyFeesController,
} from "./fees.controller";

/** Fees & payments (licensing phase 5, ADR-0028); online payment (phase 8, ADR-0031). */
@Module({
  imports: [
    AuditModule,
    CentreModule,
    GuardiansModule,
    NotificationModule,
    BullModule.registerQueue({ name: FEE_REMINDER_QUEUE }),
  ],
  controllers: [FeesController, FeeConfigController, MyFeesController, FeeWebhookController],
  providers: [
    FeeConfigService,
    FeeAccountsService,
    FeePaymentsService,
    FeeOnlineService,
    FeeGatewayService,
    FeeGstService,
    SecretBoxService,
    FeeRemindersProcessor,
    FeeRemindersScheduler,
  ],
  exports: [FeeAccountsService, FeePaymentsService, FeeOnlineService],
})
export class FeesModule {}
