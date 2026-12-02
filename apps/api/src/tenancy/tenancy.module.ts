import { Global, Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { BrandLogoService } from "./brand-logo.service";
import { InstitutesController } from "./institutes.controller";
import { LicenceService } from "./licence.service";
import { OrganisationController, PublicBrandingController } from "./organisation.controller";
import { OrganisationService } from "./organisation.service";
import { PlatformController } from "./platform.controller";
import { PlatformService } from "./platform.service";
import { TenancyService } from "./tenancy.service";

@Global()
@Module({
  imports: [AuditModule],
  controllers: [
    PlatformController,
    InstitutesController,
    OrganisationController,
    PublicBrandingController,
  ],
  providers: [
    TenancyService,
    LicenceService,
    PlatformService,
    OrganisationService,
    BrandLogoService,
  ],
  exports: [TenancyService, LicenceService],
})
export class TenancyModule {}
