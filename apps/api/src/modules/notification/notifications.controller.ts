import {
  type NotificationList,
  notificationListSchema,
  type ReadRequest,
  readRequestSchema,
} from "@academic-classes/contracts/notification";
import { Body, Controller, Get, HttpCode, Post } from "@nestjs/common";
import { CurrentUser, LoggedIn } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { MyNotifications } from "./my-notifications.js";

@LoggedIn()
@Controller("me/notifications")
export class NotificationsController {
  constructor(private readonly mine: MyNotifications) {}

  @Answers(notificationListSchema)
  @Get()
  list(@CurrentUser() user: SignedInUser): Promise<NotificationList> {
    return this.mine.list(user.id);
  }

  @Post("read")
  @HttpCode(204)
  markRead(
    @CurrentUser() user: SignedInUser,
    @Body({ schema: readRequestSchema }) { id }: ReadRequest,
  ): Promise<void> {
    return this.mine.markRead(user.id, id);
  }
}
