import { Module } from "@nestjs/common";
import { CentreModule } from "../centre/centre.module";
import { FeesModule } from "../fees/fees.module";
import { TenancyModule } from "../tenancy/tenancy.module";
import { HomeController } from "./home.controller";
import { HomeService } from "./home.service";

/** Home-page summaries across modules (1.1 dashboards, ADR-0036). */
@Module({
  imports: [CentreModule, FeesModule, TenancyModule],
  controllers: [HomeController],
  providers: [HomeService],
})
export class HomeModule {}
