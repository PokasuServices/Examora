import { Module } from "@nestjs/common";
import { GuardiansModule } from "../guardians/guardians.module";
import { FamilyMessagesController, ParentMessagesController } from "./family-messages.controller";
import { FamilyMessagesService } from "./family-messages.service";

/** Family messages: parents and the centre (licensing phase 11, ADR-0034). */
@Module({
  imports: [GuardiansModule],
  controllers: [ParentMessagesController, FamilyMessagesController],
  providers: [FamilyMessagesService],
})
export class FamilyModule {}
