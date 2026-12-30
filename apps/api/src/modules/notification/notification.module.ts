import { Module } from "@nestjs/common";
import { MyNotifications } from "./my-notifications.js";
import { NotificationsController } from "./notifications.controller.js";

@Module({ controllers: [NotificationsController], providers: [MyNotifications] })
export class NotificationModule {}
