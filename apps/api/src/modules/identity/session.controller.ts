import { type SessionResponse, sessionResponseSchema } from "@academic-classes/contracts/identity";
import { Controller, Get, HttpCode, Inject, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { ENV } from "../../config/config.module.js";
import type { Env } from "../../config/env.js";
import { Public } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import { clearCookie } from "./cookies.js";
import { Sessions } from "./sessions.js";

@Public()
@Controller("auth")
export class SessionController {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly sessions: Sessions,
  ) {}

  /** Who is logged in. Not an error when nobody is, because every page asks this. */
  @Answers(sessionResponseSchema)
  @Get("session")
  async session(@Req() request: Request): Promise<SessionResponse> {
    const { account, endReason } = await this.sessions.find(request);
    if (!account) return { user: null, endReason: endReason ?? null };
    const { id, name, email, avatarUrl, mascot, staffRole, permissions } = account;
    const staff = staffRole ? { role: staffRole, permissions } : null;
    return { user: { id, name, email, avatarUrl, mascot, staff }, endReason: null };
  }

  /** Open to everyone, so that leaving twice or after the login has ended still works. */
  @Post("logout")
  @HttpCode(204)
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    await this.sessions.logout(request);
    // The device cookie stays: this browser keeps its place.
    clearCookie(response, "session", this.env.WEB_ORIGIN);
  }
}
