import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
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
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import {
  ENQUIRY_SOURCES,
  ENQUIRY_STATUSES,
  LEAVE_TYPES,
  type EnquirySource,
  type EnquiryStatus,
  type LeaveType,
  type NoticeAudienceKind,
} from "@examora/types";
import type { RequestUser } from "../auth/types/request-user";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { Public } from "../common/decorators/public.decorator";
import { RequirePermissions } from "../common/decorators/require-permissions.decorator";
import { AttendanceService } from "../mentor-desk/attendance.service";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { AdmissionsService } from "./admissions.service";
import { LeaveService } from "./leave.service";
import { NoticesService } from "./notices.service";
import { TimetableService } from "./timetable.service";

const SOURCES = ENQUIRY_SOURCES.map((s) => s.key);
const STATUSES = ENQUIRY_STATUSES.map((s) => s.key);
const PHONE = /^[+0-9 ()-]{7,20}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

class EnquiryDto {
  @IsOptional() @IsUUID("4") instituteId?: string;
  @IsString() @Length(2, 120) name!: string;
  @IsString() @Matches(PHONE, { message: "Enter a phone number" }) phone!: string;
  @IsOptional() @ValidateIf((_o, v) => !!v) @IsEmail() email?: string | null;
  @IsOptional() @IsString() @MaxLength(120) interest?: string | null;
  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsInt() @Min(2024) @Max(2040) examYear?:
    number | null;
  @IsOptional() @IsIn(SOURCES) source?: EnquirySource;
  @IsOptional() @IsIn(STATUSES) status?: EnquiryStatus;
  @IsOptional() @ValidateIf((_o, v) => !!v) @IsDateString() followUpAt?: string | null;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string | null;
  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsUUID("4") assignedToId?: string | null;
}

class EnquiryUpdateDto {
  @IsOptional() @IsUUID("4") instituteId?: string;
  @IsOptional() @IsString() @Length(2, 120) name?: string;
  @IsOptional() @IsString() @Matches(PHONE, { message: "Enter a phone number" }) phone?: string;
  @IsOptional() @ValidateIf((_o, v) => !!v) @IsEmail() email?: string | null;
  @IsOptional() @IsString() @MaxLength(120) interest?: string | null;
  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsInt() @Min(2024) @Max(2040) examYear?:
    number | null;
  @IsOptional() @IsIn(SOURCES) source?: EnquirySource;
  @IsOptional() @IsIn(STATUSES) status?: EnquiryStatus;
  @IsOptional() @ValidateIf((_o, v) => !!v) @IsDateString() followUpAt?: string | null;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string | null;
  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsUUID("4") assignedToId?: string | null;
}

class AdmitDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(12) @MaxLength(128) password!: string;
  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsUUID("4") cohortId?: string | null;
}

class PublicEnquiryDto {
  @IsString() @Length(2, 120) name!: string;
  @IsString() @Matches(PHONE, { message: "Enter a phone number" }) phone!: string;
  @IsOptional() @ValidateIf((_o, v) => !!v) @IsEmail() email?: string | null;
  @IsOptional() @IsString() @MaxLength(120) interest?: string | null;
  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsInt() @Min(2024) @Max(2040) examYear?:
    number | null;
  @IsOptional() @ValidateIf((_o, v) => !!v) @IsUUID("4") instituteId?: string | null;
  @IsOptional() @IsString() @MaxLength(1000) message?: string | null;
}

class RangeDto {
  @IsDateString() from!: string;
  @IsDateString() to!: string;
  @IsOptional() @IsUUID("4") cohortId?: string;
}

class SessionChangeDto {
  @IsOptional() @IsBoolean() cancelled?: boolean;
  @IsOptional() @IsString() @MaxLength(200) topic?: string | null;
  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsUUID("4") coverMentorId?: string | null;
}

class ExtraClassDto {
  @IsUUID("4") cohortId!: string;
  @IsDateString() date!: string;
  @Matches(TIME) start!: string;
  @Matches(TIME) end!: string;
  @IsOptional() @IsString() @MaxLength(200) topic?: string;
  @IsOptional() @IsIn(["OFFLINE", "ONLINE"]) mode?: "OFFLINE" | "ONLINE";
}

class LeaveDto {
  @IsIn(LEAVE_TYPES.map((t) => t.key)) type!: LeaveType;
  @IsDateString() fromDate!: string;
  @IsDateString() toDate!: string;
  @IsString() @Length(3, 500) reason!: string;
}

class DecisionDto {
  @IsOptional() @IsString() @MaxLength(300) note?: string | null;
}

class AudienceDto {
  @IsIn(["centre", "batches", "people"]) kind!: NoticeAudienceKind;
  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsUUID("4", { each: true }) cohortIds?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(500) @IsUUID("4", { each: true }) userIds?: string[];
  @IsOptional() @IsBoolean() includeStaff?: boolean;
  @IsOptional() @IsBoolean() includeParents?: boolean;
  @IsOptional() @IsUUID("4") instituteId?: string;
  @IsOptional() @IsBoolean() allCentres?: boolean;
}

class NoticeDto {
  @IsString() @Length(3, 120) title!: string;
  @IsString() @Length(3, 3000) body!: string;
  @ValidateNested() @Type(() => AudienceDto) audience!: AudienceDto;
  @IsOptional() @IsBoolean() email?: boolean;
}

/** A centre's day-to-day running (phase 4, ADR-0027): coordinators and admins. */
@Controller("centre")
@RequirePermissions("batches:manage")
export class CentreController {
  constructor(
    private readonly timetable: TimetableService,
    private readonly attendance: AttendanceService,
  ) {}

  @Get("today")
  today() {
    return this.timetable.today();
  }

  @Get("timetable")
  week(@Query() q: RangeDto) {
    return this.timetable.timetable(q);
  }

  @Patch("timetable/sessions/:id")
  change(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: SessionChangeDto,
  ) {
    return this.timetable.change(user.id, id, dto);
  }

  @Post("timetable/sessions")
  extra(@CurrentUser() user: RequestUser, @Body() dto: ExtraClassDto) {
    return this.attendance.addSession(user, dto);
  }

  @Get("attendance")
  attendanceView() {
    return this.timetable.attendanceView();
  }
}

@Controller("centre/admissions")
@RequirePermissions("admissions:manage")
export class AdmissionsController {
  constructor(private readonly admissions: AdmissionsService) {}

  @Get()
  list(
    @Query("status") status?: string,
    @Query("q") q?: string,
    @Query("instituteId") instituteId?: string,
  ) {
    return this.admissions.list({ status, q, instituteId });
  }

  @Get("counts")
  counts() {
    return this.admissions.counts();
  }

  @Get("options")
  options() {
    return this.admissions.options();
  }

  @Post()
  create(@CurrentUser() user: RequestUser, @Body() dto: EnquiryDto) {
    return this.admissions.create(user.id, dto);
  }

  @Patch(":id")
  update(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: EnquiryUpdateDto,
  ) {
    return this.admissions.update(user.id, id, dto);
  }

  @Post(":id/admit")
  admit(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: AdmitDto,
  ) {
    return this.admissions.admit(user.id, id, dto);
  }
}

/** The client's website: centres to choose from, and the enquiry form. */
@Controller("public")
export class PublicAdmissionsController {
  constructor(private readonly admissions: AdmissionsService) {}

  @Public()
  @Get("centres")
  centres() {
    return this.admissions.publicCentres();
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post("enquiries")
  enquire(@Body() dto: PublicEnquiryDto) {
    return this.admissions.publicCreate(dto);
  }
}

/** Asking for leave: students and staff alike. */
@Controller("me/leave")
@RequirePermissions("leave:request")
export class MyLeaveController {
  constructor(private readonly leave: LeaveService) {}

  @Get()
  mine(@CurrentUser() user: RequestUser) {
    return this.leave.mine(user.id);
  }

  @Post()
  apply(@CurrentUser() user: RequestUser, @Body() dto: LeaveDto) {
    return this.leave.apply(user.id, dto);
  }

  @Post(":id/cancel")
  cancel(@CurrentUser() user: RequestUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.leave.cancel(user.id, id);
  }
}

@Controller("centre/leave")
@RequirePermissions("leave:review")
export class LeaveReviewController {
  constructor(private readonly leave: LeaveService) {}

  @Get()
  list(@Query("status") status?: string) {
    return this.leave.list({ status });
  }

  @Post(":id/approve")
  approve(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: DecisionDto,
  ) {
    return this.leave.decide(user.id, id, true, dto.note);
  }

  @Post(":id/reject")
  reject(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: DecisionDto,
  ) {
    return this.leave.decide(user.id, id, false, dto.note);
  }
}

@Controller("centre/notices")
@RequirePermissions("notification:manage")
export class NoticesController {
  constructor(private readonly notices: NoticesService) {}

  @Get()
  history() {
    return this.notices.history();
  }

  @Get("people")
  people(@Query("q") q?: string) {
    return this.notices.people(q);
  }

  @Post()
  send(@CurrentUser() user: RequestUser, @Body() dto: NoticeDto) {
    return this.notices.send(user.id, dto);
  }
}
