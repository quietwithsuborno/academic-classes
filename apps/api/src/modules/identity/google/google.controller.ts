import { Controller, Get, Inject, Query, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { ENV } from "../../../config/config.module.js";
import type { Env } from "../../../config/env.js";
import { Public } from "../../../http/access.js";
import { RateLimit } from "../../../http/rate-limit.guard.js";
import { newToken, readCookie, writeCookie } from "../cookies.js";
import { LOGIN_ATTEMPT_SECONDS } from "../login-attempts.js";
import { safeReturnTo } from "../return-to.js";
import { GoogleLogin } from "./google-login.js";

type LoginResult = "cancelled" | "failed";

/** Browsers open these addresses themselves, so every answer is a redirect, never JSON. */
@Public()
@Controller("auth/google")
export class GoogleController {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly login: GoogleLogin,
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
    const googleUrl = await this.login.start(returnTo, cookie);
    if (!googleUrl) return this.goBack(response, returnTo, "failed");

    writeCookie(response, "login", cookie, { webOrigin, seconds: LOGIN_ATTEMPT_SECONDS });
    response.redirect(303, googleUrl.href);
  }

  @RateLimit("login")
  @Get("callback")
  async callback(@Req() request: Request, @Res() response: Response) {
    const answer = new URL(request.originalUrl, this.env.WEB_ORIGIN).searchParams;
    const cookie = readCookie(request, "login", this.env.WEB_ORIGIN);
    const finished = await this.login.finish(answer, cookie);
    // Accounts and sessions come in the next step. Until then nobody is logged in.
    const result = finished.result === "verified" ? "failed" : finished.result;
    this.goBack(response, finished.returnTo, result);
  }

  private goBack(response: Response, returnTo: URL, result: LoginResult) {
    const url = new URL(returnTo);
    url.searchParams.set("login", result);
    response.redirect(303, url.href);
  }
}
