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
  Query,
  Res,
} from "@nestjs/common";
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  MinLength,
  ValidateIf,
} from "class-validator";
import { currentClientId } from "@examora/tenancy";
import type { BrandColor } from "@examora/types";
import type { Response } from "express";
import type { RequestUser } from "../auth/types/request-user";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { Public } from "../common/decorators/public.decorator";
import { RequirePermissions } from "../common/decorators/require-permissions.decorator";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { BrandLogoService } from "./brand-logo.service";
import { OrganisationService } from "./organisation.service";
import { TenancyService } from "./tenancy.service";

export class LogoDto {
  /** Base64 image, up to 512 KB decoded (about 700 KB of text). */
  @IsString() @MaxLength(720_000) data!: string;
}

export class BrandingDto {
  @IsOptional() @IsString() @MaxLength(8) shortName?: string | null;
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(7)
  // A preset key or "#rrggbb"; checked in brandingData (ADR-0037).
  brandColor?: BrandColor | null;
  @IsOptional() @ValidateIf((_o, v) => !!v) @IsString() @MaxLength(500) logoUrl?: string | null;
}

class CentreDto {
  @IsString() @Length(2, 120) name!: string;
  @IsString() @Length(2, 40) code!: string;
  @IsOptional() @IsString() @MaxLength(80) city?: string | null;
}

class CentreUpdateDto {
  @IsOptional() @IsString() @Length(2, 120) name?: string;
  @IsOptional() @IsString() @Length(2, 40) code?: string;
  @IsOptional() @IsString() @MaxLength(80) city?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

class StaffDto {
  @IsIn(["ADMINISTRATOR", "COORDINATOR", "MENTOR"]) role!:
    "ADMINISTRATOR" | "COORDINATOR" | "MENTOR";
  @IsEmail() email!: string;
  @IsString() @Length(1, 80) firstName!: string;
  @IsOptional() @IsString() @MaxLength(80) lastName?: string | null;
  @IsString() @MinLength(12) @MaxLength(128) password!: string;
}

class MovePersonDto {
  /** The centre to move to; null = all centres (admins only). */
  @ValidateIf((_o, v) => v !== null) @IsUUID("4") instituteId!: string | null;
}

class MoveBatchDto {
  @IsUUID("4") instituteId!: string;
  @IsOptional() @IsBoolean() moveStudents?: boolean;
}

/**
 * A client's own organisation (ADR-0026): licence and usage, centres, moving
 * people and batches between them, centre staff, branding. Head-office
 * administrators only (OrganisationService refuses centre-bound admins).
 */
@Controller("admin/organisation")
@RequirePermissions("organisation:manage")
export class OrganisationController {
  constructor(private readonly organisation: OrganisationService) {}

  @Get()
  view() {
    return this.organisation.view();
  }

  @Patch("branding")
  branding(@CurrentUser() user: RequestUser, @Body() dto: BrandingDto) {
    return this.organisation.updateBranding(user.id, dto);
  }

  @Put("branding/logo")
  uploadLogo(@CurrentUser() user: RequestUser, @Body() dto: LogoDto) {
    return this.organisation.uploadLogo(user.id, dto);
  }

  @Delete("branding/logo")
  removeLogo(@CurrentUser() user: RequestUser) {
    return this.organisation.removeLogo(user.id);
  }

  @Post("centres")
  addCentre(@CurrentUser() user: RequestUser, @Body() dto: CentreDto) {
    return this.organisation.addCentre(user.id, dto);
  }

  @Get("centres/:id")
  centre(@Param("id", ParseUUIDPipe) id: string, @Query("q") q?: string) {
    return this.organisation.centreDetail(id, q);
  }

  @Patch("centres/:id")
  updateCentre(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: CentreUpdateDto,
  ) {
    return this.organisation.updateCentre(user.id, id, dto);
  }

  @Post("centres/:id/staff")
  addStaff(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: StaffDto,
  ) {
    return this.organisation.addStaff(user.id, id, dto);
  }

  @Patch("people/:id/centre")
  movePerson(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: MovePersonDto,
  ) {
    return this.organisation.movePerson(user.id, id, dto.instituteId);
  }

  @Patch("batches/:id/centre")
  moveBatch(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: MoveBatchDto,
  ) {
    return this.organisation.moveBatch(user.id, id, dto.instituteId, dto.moveStudents ?? false);
  }
}

/**
 * How the client a request belongs to looks (its website, sign-in page): by
 * X-Examora-Client, the client's own web address, or the default client.
 */
@Controller("public/branding")
export class PublicBrandingController {
  constructor(
    private readonly tenancy: TenancyService,
    private readonly logos: BrandLogoService,
  ) {}

  @Public()
  @Get()
  branding() {
    return this.tenancy.branding(currentClientId());
  }

  /**
   * An uploaded logo (ADR-0037). Its address carries a version, so it is
   * cached for good; it is shown on the website and apps (other origins), so
   * cross-origin use is allowed, and it can never run as a page.
   */
  @Public()
  @Get("logo/:clientId")
  async logo(@Param("clientId", ParseUUIDPipe) clientId: string, @Res() res: Response) {
    const logo = await this.logos.get(clientId);
    res.set({
      "Content-Type": logo.mimeType,
      "Content-Length": String(logo.data.length),
      "Cache-Control": "public, max-age=31536000, immutable",
      "Cross-Origin-Resource-Policy": "cross-origin",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(logo.data);
  }
}
