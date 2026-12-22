import { Controller, Get, Inject, Logger, Query, Req, Res } from "@nestjs/common";
import { ApiExcludeController } from "@nestjs/swagger";
import type { Request, Response } from "express";
import { ENV } from "../../../config/config.module.js";
import type { Env } from "../../../config/env.js";
import { Public } from "../../../http/access.js";
import { RateLimit } from "../../../http/rate-limit.guard.js";
import { AccountLogin, type LoginResult } from "../account-login.js";
import { keepDeviceToken, readBrowser, writeSession } from "../browser.js";
import { newToken, readCookie, writeCookie } from "../cookies.js";
import { LOGIN_ATTEMPT_SECONDS } from "../login-attempts.js";
import { PendingLogins } from "../pending-logins.js";
import { safeReturnTo } from "../return-to.js";
import type { GoogleIdentity } from "./google-client.js";
import { GoogleLogin } from "./google-login.js";

type Outcome = LoginResult["result"] | "cancelled" | "failed";

/** Browsers open these addresses themselves, so every answer is a redirect, never JSON. */
@Public()
@ApiExcludeController()
@Controller("auth/google")
export class GoogleController {
  private readonly logger = new Logger(GoogleController.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly google: GoogleLogin,
    private readonly accounts: AccountLogin,
    private readonly pending: PendingLogins,
  ) {}

  @RateLimit("login")
  @Get("start")
  async start(
    @Query("returnTo") wanted: unknown,
    @Req() request: Request,
    @Res() response: Response,
  ) {
    const webOrigin = this.env.WEB_ORIGIN;
    const returnTo = safeReturnTo(wanted, webOrigin);
    // Tabs share the cookie. A new value would break the login another tab has started.
    const cookie = readCookie(request, "login", webOrigin) ?? newToken();
    const googleUrl = await this.google.start(returnTo, cookie);
    if (!googleUrl) return this.goBack(response, returnTo, "failed");

    writeCookie(response, "login", cookie, { webOrigin, seconds: LOGIN_ATTEMPT_SECONDS });
    // Already here and not only at the end: two tabs that log in together are one device.
    keepDeviceToken(request, response, webOrigin);
    response.redirect(303, googleUrl.href);
  }

  @RateLimit("login")
  @Get("callback")
  async callback(@Req() request: Request, @Res() response: Response) {
    const answer = new URL(request.originalUrl, this.env.WEB_ORIGIN).searchParams;
    const cookie = readCookie(request, "login", this.env.WEB_ORIGIN);
    const finished = await this.google.finish(answer, cookie);
    const outcome =
      finished.result === "verified" && cookie
        ? await this.logIn(finished.identity, cookie, request, response)
        : finished.result === "cancelled"
          ? "cancelled"
          : "failed";
    this.goBack(response, finished.returnTo, outcome);
  }

  private async logIn(
    identity: GoogleIdentity,
    loginCookie: string,
    request: Request,
    response: Response,
  ): Promise<Outcome> {
    const webOrigin = this.env.WEB_ORIGIN;
    try {
      const browser = readBrowser(request, response, webOrigin);
      const login = await this.accounts.login(identity, browser);
      if (login.result === "ok") writeSession(response, login.sessionToken, webOrigin);
      if (login.result === "device-limit") {
        await this.pending.save(loginCookie, login.userId);
        // The ten minutes to choose a device start now, not when the person left for Google.
        writeCookie(response, "login", loginCookie, { webOrigin, seconds: LOGIN_ATTEMPT_SECONDS });
      }
      return login.result;
    } catch (error) {
      this.logger.error({ err: error }, "Login failed");
      return "failed";
    }
  }

  private goBack(response: Response, returnTo: URL, outcome: Outcome) {
    const url = new URL(returnTo);
    url.searchParams.set("login", outcome);
    response.redirect(303, url.href);
  }
}
