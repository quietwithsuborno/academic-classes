import { type CanActivate, type ExecutionContext, Inject, Injectable } from "@nestjs/common";
import type { Request } from "express";
import { ENV } from "../config/config.module.js";
import type { Env } from "../config/env.js";
import { ApiError } from "./api-error.js";

const readOnlyMethods = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Accepts changes only from our own web app. Browsers send the login cookie along with requests
 * made by other sites, and always say which site made them.
 */
@Injectable()
export class OriginGuard implements CanActivate {
  constructor(@Inject(ENV) private readonly env: Env) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (readOnlyMethods.has(request.method)) return true;
    if (request.headers.origin === this.env.WEB_ORIGIN) return true;
    throw new ApiError("FORBIDDEN");
  }
}
