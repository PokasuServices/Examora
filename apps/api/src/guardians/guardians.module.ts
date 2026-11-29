import { Module } from "@nestjs/common";
import { NotificationModule } from "../notifications/notification.module";
import { GuardiansService } from "./guardians.service";

/** A student's parents, for telling them news about their child (phase 7, ADR-0030). */
@Module({
  imports: [NotificationModule],
  providers: [GuardiansService],
  exports: [GuardiansService],
})
export class GuardiansModule {}
