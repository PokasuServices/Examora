import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import {
  IsDateString,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  IsInt,
  MinLength,
  ValidateIf,
} from "class-validator";
import { currentClientId } from "@examora/tenancy";
import {
  GUARDIAN_RELATIONS,
  LEAVE_TYPES,
  type GuardianRelation,
  type LeaveType,
} from "@examora/types";
import type { RequestUser } from "../auth/types/request-user";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { LicensedModule } from "../common/decorators/licensed-module.decorator";
import { RequirePermissions } from "../common/decorators/require-permissions.decorator";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { LeaveService } from "../centre/leave.service";
import { FeeAccountsService } from "../fees/fee-accounts.service";
import { FeeOnlineService } from "../fees/fee-online.service";
import { FeePaymentsService } from "../fees/fee-payments.service";
import { ConfirmOnlineDto } from "../fees/fees.controller";
import { GuardiansService } from "../guardians/guardians.service";
import { PtmBookingsService } from "../ptm/ptm-bookings.service";
import { LicenceService } from "../tenancy/licence.service";
import { ParentLinksService } from "./parent-links.service";
import { ParentPortalService } from "./parent-portal.service";

const RELATIONS = GUARDIAN_RELATIONS.map((r) => r.key);
const PHONE = /^[+0-9 ()-]{7,20}$/;

class ParentAddDto {
  @IsUUID("4") studentId!: string;
  @IsEmail() email!: string;
  @IsString() @Length(1, 60) firstName!: string;
  @IsOptional() @IsString() @MaxLength(60) lastName?: string | null;
  @IsOptional()
  @ValidateIf((_o, v) => !!v)
  @Matches(PHONE, { message: "Enter a phone number" })
  phone?: string | null;
  @IsIn(RELATIONS) relation!: GuardianRelation;
  @IsOptional() @ValidateIf((_o, v) => !!v) @IsString() @MinLength(12) @MaxLength(128) password?:
    string | null;
}

class PayOnlineDto {
  @IsInt() @Min(1) @Max(10_000_000) amount!: number;
}

class BookDto {
  @IsOptional() @IsString() @MaxLength(120) attendees?: string | null;
  @IsOptional() @IsString() @MaxLength(500) agenda?: string | null;
}

class LeaveDto {
  @IsIn(LEAVE_TYPES.map((t) => t.key)) type!: LeaveType;
  @IsDateString() fromDate!: string;
  @IsDateString() toDate!: string;
  @IsString() @Length(3, 500) reason!: string;
}

/** Parent logins and links, for coordinators and admins. */
@Controller("centre/parents")
@LicensedModule("parents")
@RequirePermissions("parents:manage")
export class ParentLinksController {
  constructor(private readonly links: ParentLinksService) {}

  @Get()
  list(@Query("q") q?: string) {
    return this.links.list(q);
  }

  @Post()
  add(@CurrentUser() user: RequestUser, @Body() dto: ParentAddDto) {
    return this.links.add(user.id, dto);
  }

  @Post(":linkId/remove")
  remove(@CurrentUser() user: RequestUser, @Param("linkId", ParseUUIDPipe) linkId: string) {
    return this.links.remove(user.id, linkId);
  }
}

/** A parent's own children. Every route checks the child is theirs. */
@Controller("parent")
@LicensedModule("parents")
@RequirePermissions("parent:access")
export class ParentPortalController {
  constructor(
    private readonly portal: ParentPortalService,
    private readonly guardians: GuardiansService,
    private readonly licences: LicenceService,
    private readonly fees: FeeAccountsService,
    private readonly payments: FeePaymentsService,
    private readonly online: FeeOnlineService,
    private readonly ptm: PtmBookingsService,
    private readonly leave: LeaveService,
  ) {}

  private async child(user: RequestUser, childId: string, module?: "fees" | "ptm") {
    await this.guardians.mustBeChild(user.id, childId);
    if (module) await this.licences.assertModule(currentClientId(), module);
  }

  @Get()
  home(@CurrentUser() user: RequestUser) {
    return this.portal.home(user.id);
  }

  @Get("children/:id")
  childView(@CurrentUser() user: RequestUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.portal.child(user.id, id);
  }

  @Get("children/:id/fees")
  async childFees(@CurrentUser() user: RequestUser, @Param("id", ParseUUIDPipe) id: string) {
    await this.child(user, id, "fees");
    const [mine, online] = await Promise.all([this.fees.mine(id), this.online.availability()]);
    return { ...mine, online };
  }

  @Post("children/:id/fees/accounts/:accountId/pay-online")
  async payOnline(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("accountId", ParseUUIDPipe) accountId: string,
    @Body() dto: PayOnlineDto,
  ) {
    await this.child(user, id, "fees");
    return this.online.start(user.id, id, accountId, dto.amount);
  }

  @Get("children/:id/fees/online/:onlineId")
  async onlineResult(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("onlineId", ParseUUIDPipe) onlineId: string,
  ) {
    await this.child(user, id, "fees");
    return this.online.result(id, onlineId);
  }

  @Post("children/:id/fees/online/:onlineId/confirm")
  async confirmOnline(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("onlineId", ParseUUIDPipe) onlineId: string,
    @Body() dto: ConfirmOnlineDto,
  ) {
    await this.child(user, id, "fees");
    return this.online.confirm(id, onlineId, dto);
  }

  @Post("children/:id/fees/online/:onlineId/decline")
  async declineOnline(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("onlineId", ParseUUIDPipe) onlineId: string,
  ) {
    await this.child(user, id, "fees");
    return this.online.decline(id, onlineId);
  }

  @Get("children/:id/receipts/:paymentId")
  async receipt(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("paymentId", ParseUUIDPipe) paymentId: string,
  ) {
    await this.child(user, id, "fees");
    return this.payments.receipt(paymentId, id);
  }

  @Get("children/:id/ptm")
  async childPtm(@CurrentUser() user: RequestUser, @Param("id", ParseUUIDPipe) id: string) {
    await this.child(user, id, "ptm");
    return this.ptm.mine(id);
  }

  @Post("children/:id/ptm/slots/:slotId/book")
  async book(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("slotId", ParseUUIDPipe) slotId: string,
    @Body() dto: BookDto,
  ) {
    await this.child(user, id, "ptm");
    return this.ptm.bookForChild(user.id, id, slotId, dto);
  }

  @Post("children/:id/ptm/slots/:slotId/cancel")
  async cancelBooking(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("slotId", ParseUUIDPipe) slotId: string,
  ) {
    await this.child(user, id, "ptm");
    return this.ptm.cancelForChild(user.id, id, slotId);
  }

  @Get("children/:id/leave")
  async childLeave(@CurrentUser() user: RequestUser, @Param("id", ParseUUIDPipe) id: string) {
    await this.child(user, id);
    return this.leave.mine(id);
  }

  @Post("children/:id/leave")
  async askLeave(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: LeaveDto,
  ) {
    await this.child(user, id);
    return this.leave.apply(id, dto, user.id);
  }

  @Post("children/:id/leave/:leaveId/cancel")
  async cancelLeave(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("leaveId", ParseUUIDPipe) leaveId: string,
  ) {
    await this.child(user, id);
    return this.leave.cancel(id, leaveId);
  }
}
