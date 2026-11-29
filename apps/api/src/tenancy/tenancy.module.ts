import { Global, Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { InstitutesController } from "./institutes.controller";
import { LicenceService } from "./licence.service";
import { PlatformController } from "./platform.controller";
import { PlatformService } from "./platform.service";
import { TenancyService } from "./tenancy.service";

@Global()
@Module({
  imports: [AuditModule],
  controllers: [PlatformController, InstitutesController],
  providers: [TenancyService, LicenceService, PlatformService],
  exports: [TenancyService, LicenceService],
})
export class TenancyModule {}
