import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import type { RawBodyRequest } from "@nestjs/common";
import { ApiExcludeController } from "@nestjs/swagger";
import type { Request } from "express";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import {
  FEE_FIELD_TYPES,
  GST_RATES,
  PAYMENT_MODES,
  type FeeCustomValues,
  type FeeFieldTarget,
  type FeeFieldType,
  type FeeOnlineProvider,
  type FeeStanding,
  type PaymentMode,
} from "@examora/types";
import type { RequestUser } from "../auth/types/request-user";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { LicensedModule, SkipLicence } from "../common/decorators/licensed-module.decorator";
import { Public } from "../common/decorators/public.decorator";
import { RequirePermissions } from "../common/decorators/require-permissions.decorator";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { FeeAccountsService } from "./fee-accounts.service";
import { FeeConfigService } from "./fee-config.service";
import { FeeGstService } from "./fee-gst.service";
import { FeeOnlineService } from "./fee-online.service";
import { FeePaymentsService } from "./fee-payments.service";
import { todayIndia } from "./fees.util";

const MODES = PAYMENT_MODES.map((m) => m.key);
const FIELD_TYPES = FEE_FIELD_TYPES.map((t) => t.key);
const STANDINGS = ["ALL", "PAID_UP", "OVERDUE", "ON_TRACK", "CANCELLED"];

class ItemDto {
  @IsString() @Length(1, 80) label!: string;
  @IsInt() @Min(0) @Max(10_000_000) amount!: number;
  @IsOptional() @IsBoolean() exempt?: boolean;
}

class PlanInstalmentDto {
  @IsString() @Length(1, 80) label!: string;
  @IsInt() @Min(1) @Max(10_000_000) amount!: number;
  @IsInt() @Min(0) @Max(1500) dueAfterDays!: number;
}

class ScheduleRowDto {
  @IsString() @Length(1, 80) label!: string;
  @IsInt() @Min(1) @Max(10_000_000) amount!: number;
  @IsDateString() dueDate!: string;
}

class PlanDto {
  @IsString() @Length(2, 120) name!: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string | null;
  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsUUID("4") instituteId?: string | null;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ItemDto)
  items!: ItemDto[];
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(24)
  @ValidateNested({ each: true })
  @Type(() => PlanInstalmentDto)
  instalments!: PlanInstalmentDto[];
  @IsOptional() @IsBoolean() isActive?: boolean;
}

class AccountDto {
  @IsUUID("4") studentId!: string;
  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsUUID("4") planId?: string | null;
  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsUUID("4") cohortId?: string | null;
  @IsString() @Length(2, 120) title!: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ItemDto)
  items!: ItemDto[];
  @IsOptional() @IsInt() @Min(0) discount?: number;
  @IsOptional() @IsString() @MaxLength(200) discountReason?: string | null;
  @IsDateString() startDate!: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(24)
  @ValidateNested({ each: true })
  @Type(() => ScheduleRowDto)
  instalments!: ScheduleRowDto[];
  @IsOptional() @IsObject() customFields?: FeeCustomValues;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string | null;
}

class AccountUpdateDto {
  @IsOptional() @IsString() @Length(2, 120) title?: string;
  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsUUID("4") cohortId?: string | null;
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ItemDto)
  items?: ItemDto[];
  @IsOptional() @IsInt() @Min(0) discount?: number;
  @IsOptional() @IsString() @MaxLength(200) discountReason?: string | null;
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(24)
  @ValidateNested({ each: true })
  @Type(() => ScheduleRowDto)
  instalments?: ScheduleRowDto[];
  @IsOptional() @IsObject() customFields?: FeeCustomValues;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string | null;
  @IsOptional() @IsIn(["ACTIVE", "CANCELLED"]) status?: "ACTIVE" | "CANCELLED";
}

class PaymentDto {
  @IsInt() @Min(1) @Max(10_000_000) amount!: number;
  @IsIn(MODES) mode!: PaymentMode;
  @IsOptional() @IsString() @MaxLength(80) reference?: string | null;
  @IsDateString() paidOn!: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string | null;
  @IsOptional() @IsObject() customFields?: FeeCustomValues;
}

class VoidDto {
  @IsString() @Length(3, 300) reason!: string;
}

class RemindDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @IsUUID("4", { each: true }) accountIds!: string[];
}

class FieldDto {
  @IsIn(["ACCOUNT", "PAYMENT"]) appliesTo!: FeeFieldTarget;
  @IsString() @Length(2, 60) label!: string;
  @IsIn(FIELD_TYPES) type!: FeeFieldType;
  @IsOptional() @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) options?: string[];
  @IsOptional() @IsBoolean() required?: boolean;
  @IsOptional() @IsBoolean() onReceipt?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(999) sortOrder?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

class FieldUpdateDto {
  @IsOptional() @IsString() @Length(2, 60) label?: string;
  @IsOptional() @IsIn(FIELD_TYPES) type?: FeeFieldType;
  @IsOptional() @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) options?: string[];
  @IsOptional() @IsBoolean() required?: boolean;
  @IsOptional() @IsBoolean() onReceipt?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(999) sortOrder?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

class SettingsDto {
  @IsOptional() @IsBoolean() autoReminders?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(30) remindDaysBefore?: number;
  @IsOptional() @IsInt() @Min(1) @Max(60) overdueEveryDays?: number;
  @IsOptional() @IsString() @MaxLength(500) receiptNote?: string | null;
}

class GstSettingsDto {
  @IsOptional() @IsBoolean() enabled?: boolean;
  @IsOptional() @IsIn([...GST_RATES]) rate?: number;
  @IsOptional() @IsString() @MaxLength(8) sac?: string;
  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(160) legalName?:
    string | null;
}

class GstCentreDto {
  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(15) gstin?: string | null;
  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(5) receiptPrefix?:
    string | null;
}

class GstQueryDto {
  @IsString() @Length(7, 7) month!: string;
  @IsOptional() @IsUUID("4") instituteId?: string;
}

class OnlineSettingsDto {
  @IsOptional() @IsIn(["OFF", "RAZORPAY", "TEST"]) provider?: FeeOnlineProvider;
  @IsOptional() @IsBoolean() anyAmount?: boolean;
  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(60) razorpayKeyId?:
    string | null;
  @IsOptional() @IsString() @MaxLength(200) razorpayKeySecret?: string;
  @IsOptional() @IsString() @MaxLength(200) razorpayWebhookSecret?: string;
}

class PayOnlineDto {
  @IsInt() @Min(1) @Max(10_000_000) amount!: number;
}

export class ConfirmOnlineDto {
  @IsOptional() @IsString() @MaxLength(80) gatewayPaymentId?: string;
  @IsOptional() @IsString() @MaxLength(200) signature?: string;
}

class OnlineQueryDto {
  @IsOptional() @IsIn(["ALL", "PAID", "CREATED", "FAILED", "REFUND"]) status?: string;
  @IsOptional() @IsUUID("4") instituteId?: string;
}

class AccountQueryDto {
  @IsOptional() @IsIn(STANDINGS) standing?: FeeStanding | "ALL";
  @IsOptional() @IsString() @MaxLength(80) q?: string;
  @IsOptional() @IsUUID("4") instituteId?: string;
  @IsOptional() @IsUUID("4") cohortId?: string;
}

class CollectionQueryDto {
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
  @IsOptional() @IsIn(MODES) mode?: PaymentMode;
  @IsOptional() @IsUUID("4") instituteId?: string;
  @IsOptional() @IsIn(["true", "false"]) includeVoid?: string;
}

/** Collecting fees at a centre: coordinators and admins. */
@Controller("fees")
@LicensedModule("fees")
@RequirePermissions("fees:collect")
export class FeesController {
  constructor(
    private readonly accounts: FeeAccountsService,
    private readonly payments: FeePaymentsService,
    private readonly online: FeeOnlineService,
    private readonly gst: FeeGstService,
  ) {}

  @Get("gst")
  gstReport(@Query() q: GstQueryDto) {
    return this.gst.report(q.month, q.instituteId);
  }

  @Get("online")
  onlineList(@Query() q: OnlineQueryDto) {
    return this.online.list(q);
  }

  @Post("online/:id/check")
  onlineCheck(@CurrentUser() user: RequestUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.online.check(user.id, id);
  }

  @Get("overview")
  overview(@Query("instituteId") instituteId?: string) {
    return this.payments.overview(instituteId || undefined);
  }

  @Get("options")
  options() {
    return this.accounts.options();
  }

  @Get("students")
  students(@Query("q") q?: string) {
    return this.accounts.students(q);
  }

  @Get("accounts")
  list(@Query() q: AccountQueryDto) {
    return this.accounts.list(q);
  }

  @Get("accounts/:id")
  get(@Param("id", ParseUUIDPipe) id: string) {
    return this.accounts.get(id);
  }

  @Post("accounts")
  create(@CurrentUser() user: RequestUser, @Body() dto: AccountDto) {
    return this.accounts.create(user.id, dto);
  }

  @Patch("accounts/:id")
  update(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: AccountUpdateDto,
  ) {
    return this.accounts.update(user.id, id, dto);
  }

  @Post("accounts/:id/payments")
  pay(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: PaymentDto,
  ) {
    return this.payments.record(user.id, id, dto);
  }

  @Get("payments")
  collection(@Query() q: CollectionQueryDto) {
    const today = todayIndia();
    return this.payments.collection({
      from: (q.from ?? today).slice(0, 10),
      to: (q.to ?? today).slice(0, 10),
      mode: q.mode,
      instituteId: q.instituteId,
      includeVoid: q.includeVoid === "true",
    });
  }

  @Get("receipts/:id")
  receipt(@Param("id", ParseUUIDPipe) id: string) {
    return this.payments.receipt(id);
  }

  @Get("dues")
  dues(@Query("instituteId") instituteId?: string, @Query("cohortId") cohortId?: string) {
    return this.payments.dues(instituteId || undefined, cohortId || undefined);
  }

  @Post("reminders")
  remind(@CurrentUser() user: RequestUser, @Body() dto: RemindDto) {
    return this.payments.remind(user.id, dto.accountIds);
  }
}

/** Setting fees up, and voiding receipts: admins only. */
@Controller("fees")
@LicensedModule("fees")
@RequirePermissions("fees:configure")
export class FeeConfigController {
  constructor(
    private readonly config: FeeConfigService,
    private readonly payments: FeePaymentsService,
    private readonly online: FeeOnlineService,
    private readonly gst: FeeGstService,
  ) {}

  @Get("settings/gst")
  gstSettings() {
    return this.gst.settings();
  }

  @Patch("settings/gst")
  updateGstSettings(@CurrentUser() user: RequestUser, @Body() dto: GstSettingsDto) {
    return this.gst.updateSettings(user.id, dto);
  }

  @Patch("settings/gst/centres/:id")
  updateGstCentre(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: GstCentreDto,
  ) {
    return this.gst.updateCentre(user.id, id, dto);
  }

  @Get("settings/online")
  onlineSettings() {
    return this.online.settings();
  }

  @Patch("settings/online")
  updateOnlineSettings(@CurrentUser() user: RequestUser, @Body() dto: OnlineSettingsDto) {
    return this.online.updateSettings(user.id, dto);
  }

  @Get("plans")
  plans(@Query("all") all?: string) {
    return this.config.plans(all === "true");
  }

  @Post("plans")
  createPlan(@CurrentUser() user: RequestUser, @Body() dto: PlanDto) {
    return this.config.createPlan(user.id, dto);
  }

  @Patch("plans/:id")
  updatePlan(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: PlanDto,
  ) {
    return this.config.updatePlan(user.id, id, dto);
  }

  @Get("fields")
  fields() {
    return this.config.fields();
  }

  @Post("fields")
  createField(@CurrentUser() user: RequestUser, @Body() dto: FieldDto) {
    return this.config.createField(user.id, dto);
  }

  @Patch("fields/:id")
  updateField(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: FieldUpdateDto,
  ) {
    return this.config.updateField(user.id, id, dto);
  }

  @Get("settings")
  settings() {
    return this.config.settings();
  }

  @Patch("settings")
  updateSettings(@CurrentUser() user: RequestUser, @Body() dto: SettingsDto) {
    return this.config.updateSettings(user.id, dto);
  }

  @Post("payments/:id/void")
  void(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: VoidDto,
  ) {
    return this.payments.void(user.id, id, dto.reason);
  }
}

/** A student's own fees and receipts. */
@Controller("me/fees")
@LicensedModule("fees")
@RequirePermissions("fees:read:own")
export class MyFeesController {
  constructor(
    private readonly accounts: FeeAccountsService,
    private readonly payments: FeePaymentsService,
    private readonly online: FeeOnlineService,
  ) {}

  @Get()
  async mine(@CurrentUser() user: RequestUser) {
    const [mine, online] = await Promise.all([
      this.accounts.mine(user.id),
      this.online.availability(),
    ]);
    return { ...mine, online };
  }

  @Post("accounts/:id/pay-online")
  payOnline(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: PayOnlineDto,
  ) {
    return this.online.start(user.id, user.id, id, dto.amount);
  }

  @Get("online/:id")
  onlineResult(@CurrentUser() user: RequestUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.online.result(user.id, id);
  }

  @Post("online/:id/confirm")
  confirm(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ConfirmOnlineDto,
  ) {
    return this.online.confirm(user.id, id, dto);
  }

  @Post("online/:id/decline")
  decline(@CurrentUser() user: RequestUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.online.decline(user.id, id);
  }

  @Get("receipts/:id")
  receipt(@CurrentUser() user: RequestUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.payments.receipt(id, user.id);
  }
}

/**
 * Razorpay calls this for a client's own account (ADR-0031). No session: the
 * signature under that client's webhook secret is the only authorisation.
 * It works even if the client's licence has since lost fees, since the money
 * was already taken.
 */
@ApiExcludeController()
@SkipLicence()
@Controller("fees/online")
export class FeeWebhookController {
  constructor(private readonly online: FeeOnlineService) {}

  @Post("webhook/:clientId")
  @Public()
  @HttpCode(HttpStatus.OK)
  async webhook(
    @Param("clientId") clientId: string,
    @Req() req: RawBodyRequest<Request>,
    @Headers("x-razorpay-signature") signature?: string,
  ): Promise<{ received: boolean }> {
    await this.online.webhook(clientId, req.rawBody ?? Buffer.from(""), signature);
    return { received: true };
  }
}
