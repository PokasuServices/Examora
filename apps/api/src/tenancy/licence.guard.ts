import type { CanActivate, ExecutionContext } from "@nestjs/common";
import { Injectable } from "@nestjs/common";
// NOTE: Reflector is constructor-injected — must stay a VALUE import, see TD-011.
import { Reflector } from "@nestjs/core";
import { currentTenant } from "@examora/tenancy";
import type { LicenceModuleKey } from "@examora/types";
import {
  LICENSED_MODULE_KEY,
  SKIP_LICENCE_KEY,
} from "../common/decorators/licensed-module.decorator";
import { licenceBlocked, moduleNotLicensed } from "./licence";
// NOTE: LicenceService is constructor-injected — must stay a VALUE import, see TD-011.
import { LicenceService } from "./licence.service";

/**
 * Runs after JwtAuthGuard, so the request is already bound to the caller's
 * client (or, signed out, to the client the request names). Refuses a client
 * whose licence is suspended, expired or not started, and routes of a module
 * the licence doesn't include. The platform owner and system jobs aren't
 * client requests and pass through.
 */
@Injectable()
export class LicenceGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly licences: LicenceService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(SKIP_LICENCE_KEY, targets)) return true;
    const tenant = currentTenant();
    if (tenant?.kind !== "tenant") return true;

    const licence = await this.licences.forClient(tenant.clientId);
    if (licence.block) throw licenceBlocked(licence);

    const key = this.reflector.getAllAndOverride<LicenceModuleKey>(LICENSED_MODULE_KEY, targets);
    if (key && !licence.modules.includes(key)) throw moduleNotLicensed(key);
    return true;
  }
}
