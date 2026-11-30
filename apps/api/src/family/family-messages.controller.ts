import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { IsIn, IsOptional, IsString, Length } from "class-validator";
import type { RequestUser } from "../auth/types/request-user";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { LicensedModule } from "../common/decorators/licensed-module.decorator";
import { RequirePermissions } from "../common/decorators/require-permissions.decorator";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { GuardiansService } from "../guardians/guardians.service";
import { FamilyMessagesService } from "./family-messages.service";

class StartDto {
  @IsString() @Length(3, 120) subject!: string;
  @IsString() @Length(1, 4000) body!: string;
}

class ReplyDto {
  @IsString() @Length(1, 4000) body!: string;
}

class InboxQueryDto {
  @IsOptional() @IsIn(["OPEN", "CLOSED", "ALL"]) status?: string;
}

/** A parent's conversations about one child (phase 11, ADR-0034). */
@Controller("parent/children/:id/messages")
@LicensedModule("parents")
@RequirePermissions("parent:access")
export class ParentMessagesController {
  constructor(
    private readonly family: FamilyMessagesService,
    private readonly guardians: GuardiansService,
  ) {}

  @Get()
  async inbox(@CurrentUser() user: RequestUser, @Param("id", ParseUUIDPipe) id: string) {
    await this.guardians.mustBeChild(user.id, id);
    return this.family.parentInbox(user.id, id);
  }

  @Post()
  async start(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: StartDto,
  ) {
    await this.guardians.mustBeChild(user.id, id);
    return this.family.start(user.id, id, dto);
  }

  @Get(":threadId")
  async thread(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("threadId", ParseUUIDPipe) threadId: string,
  ) {
    await this.guardians.mustBeChild(user.id, id);
    return this.family.parentThread(user.id, id, threadId);
  }

  @Post(":threadId/reply")
  async reply(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("threadId", ParseUUIDPipe) threadId: string,
    @Body() dto: ReplyDto,
  ) {
    await this.guardians.mustBeChild(user.id, id);
    return this.family.parentReply(user.id, id, threadId, dto.body);
  }
}

/** Mentors, coordinators and admins answering families (phase 11, ADR-0034). */
@Controller("family-messages")
@LicensedModule("parents")
@RequirePermissions("family:reply")
export class FamilyMessagesController {
  constructor(private readonly family: FamilyMessagesService) {}

  @Get()
  inbox(@CurrentUser() user: RequestUser, @Query() q: InboxQueryDto) {
    return this.family.staffInbox(user, q.status ?? "OPEN");
  }

  @Get(":id")
  thread(@CurrentUser() user: RequestUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.family.staffThread(user, id);
  }

  @Post(":id/reply")
  reply(
    @CurrentUser() user: RequestUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ReplyDto,
  ) {
    return this.family.staffReply(user, id, dto.body);
  }

  @Post(":id/close")
  close(@CurrentUser() user: RequestUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.family.setStatus(user, id, false);
  }

  @Post(":id/reopen")
  reopen(@CurrentUser() user: RequestUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.family.setStatus(user, id, true);
  }
}
