import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from "@nestjs/common";
import { Type } from "class-transformer";
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import { LICENCE_MODULE_KEYS, type BrandColor, type LicenceModuleKey } from "@examora/types";
import type { RequestUser } from "../auth/types/request-user";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { RequirePermissions } from "../common/decorators/require-permissions.decorator";
import { Roles } from "../common/decorators/roles.decorator";
import { LogoDto } from "./organisation.controller";
// NOTE: PlatformService is constructor-injected — must stay a VALUE import, see TD-011.
import { PlatformService } from "./platform.service";

/** A limit: a whole number, or null for "no limit". */
const Limit = (max: number) => (target: object, key: string) => {
  IsOptional()(target, key);
  ValidateIf((_o, v) => v !== null)(target, key);
  IsInt()(target, key);
  Min(0)(target, key);
  Max(max)(target, key);
};

class PlanDto {
  @IsString() @Length(2, 40) code!: string;
  @IsString() @Length(2, 80) name!: string;
  @IsOptional() @IsString() @MaxLength(300) description?: string | null;
  @Limit(10_000_000) priceMonthly?: number | null;
  @Limit(10_000) maxInstitutes?: number | null;
  @Limit(100_000) maxStaffPerInstitute?: number | null;
  @Limit(1_000_000) maxStudentsPerInstitute?: number | null;
  @Limit(10_000_000) maxMessagesPerMonth?: number | null;
  @IsArray() @ArrayUnique() @IsIn(LICENCE_MODULE_KEYS, { each: true }) modules!: LicenceModuleKey[];
  @IsOptional() @IsBoolean() isActive?: boolean;
}

class PlanUpdateDto {
  @IsOptional() @IsString() @Length(2, 40) code?: string;
  @IsOptional() @IsString() @Length(2, 80) name?: string;
  @IsOptional() @IsString() @MaxLength(300) description?: string | null;
  @Limit(10_000_000) priceMonthly?: number | null;
  @Limit(10_000) maxInstitutes?: number | null;
  @Limit(100_000) maxStaffPerInstitute?: number | null;
  @Limit(1_000_000) maxStudentsPerInstitute?: number | null;
  @Limit(10_000_000) maxMessagesPerMonth?: number | null;
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(LICENCE_MODULE_KEYS, { each: true })
  modules?: LicenceModuleKey[];
  @IsOptional() @IsBoolean() isActive?: boolean;
}

class InstituteDto {
  @IsString() @Length(2, 120) name!: string;
  @IsString() @Length(2, 40) code!: string;
  @IsOptional() @IsString() @MaxLength(80) city?: string | null;
}

class InstituteUpdateDto {
  @IsOptional() @IsString() @Length(2, 120) name?: string;
  @IsOptional() @IsString() @Length(2, 40) code?: string;
  @IsOptional() @IsString() @MaxLength(80) city?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

class AdminDto {
  @IsEmail() email!: string;
  @IsString() @Length(1, 80) firstName!: string;
  @IsOptional() @IsString() @MaxLength(80) lastName?: string | null;
  @IsString() @MinLength(12) @MaxLength(128) password!: string;
}

class ClientDetailsDto {
  @IsOptional() @IsString() @Length(2, 120) name?: string;
  @IsOptional() @IsString() @MaxLength(120) contactName?: string | null;
  @IsOptional() @ValidateIf((_o, v) => !!v) @IsEmail() contactEmail?: string | null;
  @IsOptional() @IsString() @MaxLength(30) contactPhone?: string | null;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string | null;
  @IsOptional() @IsString() @MaxLength(8) shortName?: string | null;
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(7)
  // A preset key or "#rrggbb"; checked in brandingData (ADR-0037).
  brandColor?: BrandColor | null;
  @IsOptional() @ValidateIf((_o, v) => !!v) @IsString() @MaxLength(500) logoUrl?: string | null;
  @IsOptional() @ValidateIf((_o, v) => !!v) @IsString() @MaxLength(253) domain?: string | null;
}

class ClientCreateDto extends ClientDetailsDto {
  @IsString() @Length(2, 120) declare name: string;
  @IsString() @Length(2, 40) slug!: string;
  @IsUUID("4") planId!: string;
  @IsOptional() @ValidateIf((_o, v) => !!v) @IsDateString() startsAt?: string | null;
  @IsOptional() @ValidateIf((_o, v) => !!v) @IsDateString() endsAt?: string | null;
  @ValidateNested() @Type(() => InstituteDto) headOffice!: InstituteDto;
  @ValidateNested() @Type(() => AdminDto) admin!: AdminDto;
}

class LicenceDto {
  @IsOptional() @IsUUID("4") planId?: string;
  @IsOptional() @ValidateIf((_o, v) => !!v) @IsDateString() startsAt?: string | null;
  @IsOptional() @ValidateIf((_o, v) => !!v) @IsDateString() endsAt?: string | null;
  @Limit(10_000) maxInstitutes?: number | null;
  @Limit(100_000) maxStaffPerInstitute?: number | null;
  @Limit(1_000_000) maxStudentsPerInstitute?: number | null;
  @Limit(10_000_000) maxMessagesPerMonth?: number | null;
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(LICENCE_MODULE_KEYS, { each: true })
  extraModules?: LicenceModuleKey[];
}

class SuspendDto {
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
}

/**
 * The Examora owner's console (ADR-0024 §5, ADR-0025): plans, clients,
 * licences, franchisees and each client's first admins. Platform owner only.
 */
@Controller("platform")
@Roles("PLATFORM_OWNER")
@RequirePermissions("platform:manage")
export class PlatformController {
  constructor(private readonly platform: PlatformService) {}

  @Get("plans")
  plans() {
    return this.platform.plans();
  }

  @Post("plans")
  createPlan(@CurrentUser() user: RequestUser, @Body() dto: PlanDto) {
    return this.platform.createPlan(user.id, dto);
  }

  @Patch("plans/:id")
  updatePlan(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: PlanUpdateDto,
  ) {
    return this.platform.updatePlan(user.id, id, dto);
  }

  @Get("clients")
  clients() {
    return this.platform.clients();
  }

  @Post("clients")
  createClient(@CurrentUser() user: RequestUser, @Body() dto: ClientCreateDto) {
    return this.platform.createClient(user.id, dto);
  }

  @Get("clients/:id")
  client(@Param("id", ParseUUIDPipe) id: string) {
    return this.platform.client(id);
  }

  @Patch("clients/:id")
  updateClient(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ClientDetailsDto,
  ) {
    return this.platform.updateClient(user.id, id, dto);
  }

  @Put("clients/:id/logo")
  uploadLogo(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: LogoDto,
  ) {
    return this.platform.uploadLogo(user.id, id, dto);
  }

  @Delete("clients/:id/logo")
  removeLogo(@CurrentUser() user: RequestUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.platform.removeLogo(user.id, id);
  }

  @Put("clients/:id/licence")
  updateLicence(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: LicenceDto,
  ) {
    return this.platform.updateLicence(user.id, id, dto);
  }

  @Post("clients/:id/suspend")
  suspend(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: SuspendDto,
  ) {
    return this.platform.setStatus(user.id, id, "SUSPENDED", dto.reason);
  }

  @Post("clients/:id/reactivate")
  reactivate(@CurrentUser() user: RequestUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.platform.setStatus(user.id, id, "ACTIVE");
  }

  @Post("clients/:id/institutes")
  addInstitute(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: InstituteDto,
  ) {
    return this.platform.addInstitute(user.id, id, dto);
  }

  @Patch("clients/:id/institutes/:instituteId")
  updateInstitute(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("instituteId", ParseUUIDPipe) instituteId: string,
    @Body() dto: InstituteUpdateDto,
  ) {
    return this.platform.updateInstitute(user.id, id, instituteId, dto);
  }

  @Post("clients/:id/admins")
  addAdmin(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: AdminDto,
  ) {
    return this.platform.addAdmin(user.id, id, dto);
  }
}
