import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { CentreModule } from "../centre/centre.module";
import { FeesModule } from "../fees/fees.module";
import { GuardiansModule } from "../guardians/guardians.module";
import { PtmModule } from "../ptm/ptm.module";
import { UsersModule } from "../users/users.module";
import { ParentLinksService } from "./parent-links.service";
import { ParentPortalService } from "./parent-portal.service";
import { ParentInvitesService } from "./parent-invites.service";
import {
  ParentJoinController,
  ParentLinksController,
  ParentPortalController,
} from "./parents.controller";

/** Parents (licensing phase 7, ADR-0030). */
@Module({
  imports: [AuditModule, CentreModule, FeesModule, GuardiansModule, PtmModule, UsersModule],
  controllers: [ParentLinksController, ParentPortalController, ParentJoinController],
  providers: [ParentLinksService, ParentPortalService, ParentInvitesService],
})
export class ParentsModule {}
