import {
  type DevicesResponse,
  devicesResponseSchema,
  type ReplaceDeviceRequest,
  replaceDeviceRequestSchema,
} from "@academic-classes/contracts/identity";
import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { ENV } from "../../config/config.module.js";
import type { Env } from "../../config/env.js";
import { CurrentUser, LoggedIn, Public } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import { ApiError } from "../../http/api-error.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { AccountLogin } from "./account-login.js";
import { readBrowser, writeSession } from "./browser.js";
import { readCookie } from "./cookies.js";
import { PendingLogins } from "./pending-logins.js";
import { RegisteredDevices } from "./registered-devices.js";

@Controller()
export class DevicesController {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly accounts: AccountLogin,
    private readonly pending: PendingLogins,
    private readonly devices: RegisteredDevices,
  ) {}

  @LoggedIn()
  @Answers(devicesResponseSchema)
  @Get("me/devices")
  mine(@CurrentUser() user: SignedInUser): Promise<DevicesResponse> {
    return this.devices.list(user.id, user.deviceId);
  }

  // Public, because nobody is logged in yet. The cookie of a half finished login opens these two.

  @Public()
  @Answers(devicesResponseSchema)
  @Get("auth/pending-device")
  async choices(@Req() request: Request): Promise<DevicesResponse> {
    const { userId } = await this.findPending(request);
    return this.devices.list(userId);
  }

  @Public()
  @Post("auth/pending-device/replace")
  @HttpCode(204)
  async replace(
    @Body({ schema: replaceDeviceRequestSchema }) { deviceId }: ReplaceDeviceRequest,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { userId, loginCookie } = await this.findPending(request);
    const webOrigin = this.env.WEB_ORIGIN;
    const browser = readBrowser(request, response, webOrigin);
    const sessionToken = await this.accounts.replaceDevice(userId, deviceId, browser);
    writeSession(response, sessionToken, webOrigin);
    await this.pending.remove(loginCookie);
  }

  private async findPending(request: Request) {
    const loginCookie = readCookie(request, "login", this.env.WEB_ORIGIN);
    const userId = loginCookie && (await this.pending.find(loginCookie));
    if (!userId) throw new ApiError("LOGIN_EXPIRED");
    return { userId, loginCookie };
  }
}
