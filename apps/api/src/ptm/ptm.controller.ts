import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Length,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import type { PtmMode, PtmOutcome } from "@examora/types";
import type { RequestUser } from "../auth/types/request-user";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { LicensedModule } from "../common/decorators/licensed-module.decorator";
import { RequirePermissions } from "../common/decorators/require-permissions.decorator";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { PtmBookingsService } from "./ptm-bookings.service";
import { PtmEventsService } from "./ptm-events.service";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

class HostDto {
  @IsUUID("4") userId!: string;
  @IsOptional() @IsString() @MaxLength(60) room?: string | null;
}

class EventDto {
  @IsString() @Length(2, 120) title!: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string | null;
  @IsDateString() date!: string;
  @Matches(TIME, { message: "Times look like 16:00" }) startTime!: string;
  @Matches(TIME, { message: "Times look like 16:00" }) endTime!: string;
  @IsInt() @IsIn([5, 10, 15, 20, 30, 45, 60]) slotMinutes!: number;
  @IsIn(["OFFLINE", "ONLINE"]) mode!: PtmMode;
  @IsOptional() @IsString() @MaxLength(200) location?: string | null;
  @IsOptional() @ValidateIf((_o, v) => !!v) @IsUrl({ require_protocol: true }) meetingUrl?:
    string | null;
  @IsOptional() @ValidateIf((_o, v) => !!v) @IsDateString() bookingClosesAt?: string | null;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(30) @IsUUID("4", { each: true }) cohortIds!: string[];
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => HostDto)
  hosts!: HostDto[];
  @IsOptional() @ValidateIf((_o, v) => !!v) @IsUUID("4") instituteId?: string | null;
}

class CancelDto {
  @IsString() @Length(3, 300) reason!: string;
}

class BlockDto {
  @IsBoolean() blocked!: boolean;
}

class BookDto {
  @IsOptional() @IsString() @MaxLength(120) attendees?: string | null;
  @IsOptional() @IsString() @MaxLength(500) agenda?: string | null;
}

class StaffBookDto extends BookDto {
  @IsUUID("4") studentId!: string;
}

class RecordDto {
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsIn(["ATTENDED", "NO_SHOW"])
  outcome?: PtmOutcome | null;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string | null;
  @IsOptional() @IsBoolean() notesShared?: boolean;
}

/** Running PTM days at a centre: coordinators and admins. */
@Controller("ptm/events")
@LicensedModule("ptm")
@RequirePermissions("ptm:manage")
export class PtmEventsController {
  constructor(
    private readonly events: PtmEventsService,
    private readonly bookings: PtmBookingsService,
  ) {}

  @Get()
  list(@Query("when") when?: string) {
    return this.events.list(when === "past" ? "past" : "upcoming");
  }

  @Get("options")
  options() {
    return this.events.options();
  }

  @Get(":id")
  get(@Param("id", ParseUUIDPipe) id: string) {
    return this.events.get(id);
  }

  @Post()
  create(@CurrentUser() user: RequestUser, @Body() dto: EventDto) {
    return this.events.create(user.id, dto);
  }

  @Put(":id")
  update(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: EventDto,
  ) {
    return this.events.update(user.id, id, dto);
  }

  @Post(":id/publish")
  publish(@CurrentUser() user: RequestUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.events.publish(user.id, id);
  }

  @Post(":id/cancel")
  cancel(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: CancelDto,
  ) {
    return this.events.cancel(user.id, id, dto.reason);
  }

  @Post(":id/remind")
  remind(@CurrentUser() user: RequestUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.events.remindUnbooked(user.id, id);
  }

  @Patch("slots/:slotId")
  block(
    @CurrentUser() user: RequestUser,
    @Param("slotId", ParseUUIDPipe) slotId: string,
    @Body() dto: BlockDto,
  ) {
    return this.events.setBlocked(user.id, slotId, dto.blocked);
  }

  @Post("slots/:slotId/book")
  book(
    @CurrentUser() user: RequestUser,
    @Param("slotId", ParseUUIDPipe) slotId: string,
    @Body() dto: StaffBookDto,
  ) {
    return this.bookings.bookByStaff(user.id, slotId, dto.studentId, dto);
  }

  @Post("slots/:slotId/cancel")
  cancelBooking(@CurrentUser() user: RequestUser, @Param("slotId", ParseUUIDPipe) slotId: string) {
    return this.bookings.cancelByStaff(user.id, slotId);
  }
}

/** A host's own meetings with families: mentors, coordinators and admins. */
@Controller("ptm/meetings")
@LicensedModule("ptm")
@RequirePermissions("ptm:host")
export class PtmMeetingsController {
  constructor(private readonly bookings: PtmBookingsService) {}

  @Get()
  mine(@CurrentUser() user: RequestUser, @Query("when") when?: string) {
    return this.bookings.meetings(user.id, when === "past" ? "past" : "upcoming");
  }

  @Patch(":slotId")
  record(
    @CurrentUser() user: RequestUser,
    @Param("slotId", ParseUUIDPipe) slotId: string,
    @Body() dto: RecordDto,
  ) {
    // Coordinators and admins (ptm:manage) may record any meeting at their centre.
    const canManage = user.roles.some((r) => r === "COORDINATOR" || r === "ADMINISTRATOR");
    return this.bookings.record(user.id, canManage, slotId, dto);
  }
}

/** A student booking slots for their parents. */
@Controller("me/ptm")
@LicensedModule("ptm")
@RequirePermissions("ptm:book")
export class MyPtmController {
  constructor(private readonly bookings: PtmBookingsService) {}

  @Get()
  mine(@CurrentUser() user: RequestUser) {
    return this.bookings.mine(user.id);
  }

  @Post("slots/:slotId/book")
  book(
    @CurrentUser() user: RequestUser,
    @Param("slotId", ParseUUIDPipe) slotId: string,
    @Body() dto: BookDto,
  ) {
    return this.bookings.bookMine(user.id, slotId, dto);
  }

  @Post("slots/:slotId/cancel")
  cancel(@CurrentUser() user: RequestUser, @Param("slotId", ParseUUIDPipe) slotId: string) {
    return this.bookings.cancelMine(user.id, slotId);
  }
}
