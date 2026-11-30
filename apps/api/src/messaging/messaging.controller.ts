import { Body, Controller, Get, Patch, Query } from "@nestjs/common";
import { ArrayMaxSize, IsArray, IsIn, IsOptional, IsString } from "class-validator";
import { MESSAGE_TOPIC_KEYS, type MessageTopic, type TextChannel } from "@examora/types";
import type { RequestUser } from "../auth/types/request-user";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { RequirePermissions } from "../common/decorators/require-permissions.decorator";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { MessagingService } from "./messaging.service";

class MessagingDto {
  @IsOptional() @IsIn(["SMS", "WHATSAPP"]) channel?: TextChannel;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsIn(MESSAGE_TOPIC_KEYS, { each: true })
  parentTopics?: MessageTopic[];
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsIn(MESSAGE_TOPIC_KEYS, { each: true })
  studentTopics?: MessageTopic[];
}

class LogQueryDto {
  @IsOptional() @IsString() @IsIn(["FAILED", "SKIPPED"]) status?: string;
}

/**
 * Text messages (phase 9, ADR-0032): head-office admins choose which alerts
 * also go by SMS or WhatsApp and see what was sent. Viewing works without the
 * module (the page explains it isn't in the plan); saving needs it.
 */
@Controller("admin/organisation/messages")
@RequirePermissions("organisation:manage")
export class MessagingController {
  constructor(private readonly messaging: MessagingService) {}

  @Get()
  view() {
    return this.messaging.view();
  }

  @Patch()
  update(@CurrentUser() user: RequestUser, @Body() dto: MessagingDto) {
    return this.messaging.update(user.id, dto);
  }

  @Get("log")
  log(@Query() q: LogQueryDto) {
    return this.messaging.log(q.status);
  }
}
