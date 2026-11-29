import { SetMetadata } from "@nestjs/common";
import type { LicenceModuleKey } from "@examora/types";

export const LICENSED_MODULE_KEY = "licensedModule";
export const SKIP_LICENCE_KEY = "skipLicence";

/**
 * The add-on module (LICENCE_MODULES) a controller or route belongs to. A
 * client whose licence doesn't include it gets 403 MODULE_NOT_LICENSED
 * (LicenceGuard). Core features carry no module.
 */
export const LicensedModule = (key: LicenceModuleKey): MethodDecorator & ClassDecorator =>
  SetMetadata(LICENSED_MODULE_KEY, key);

/**
 * Exempt from the licence check: sign-in (which checks the account's own
 * client), health checks and payment-gateway callbacks.
 */
export const SkipLicence = (): MethodDecorator & ClassDecorator =>
  SetMetadata(SKIP_LICENCE_KEY, true);
