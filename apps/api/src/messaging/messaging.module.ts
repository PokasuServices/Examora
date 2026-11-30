import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { TenancyModule } from "../tenancy/tenancy.module";
import { MessagingController } from "./messaging.controller";
import { MessagingService } from "./messaging.service";

/** SMS & WhatsApp settings and usage (licensing phase 9, ADR-0032). */
@Module({
  imports: [AuditModule, TenancyModule],
  controllers: [MessagingController],
  providers: [MessagingService],
})
export class MessagingModule {}
