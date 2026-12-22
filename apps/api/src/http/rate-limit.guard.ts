import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  Logger,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request, Response } from "express";
import type { Redis } from "ioredis";
import { ENV } from "../config/config.module.js";
import type { Env } from "../config/env.js";
import { VALKEY } from "../infrastructure/valkey.module.js";
import { ApiError } from "./api-error.js";

type Limit = "login";

const RATE_LIMIT = "rateLimit";
const WINDOW_SECONDS = 60;

/** Limits how often one IP address may call the route each minute. */
export const RateLimit = (limit: Limit) => SetMetadata(RATE_LIMIT, limit);

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly logger = new Logger(RateLimitGuard.name);
  private readonly perMinute: Record<Limit, number>;

  constructor(
    @Inject(ENV) env: Env,
    @Inject(VALKEY) private readonly valkey: Redis,
    private readonly reflector: Reflector,
  ) {
    this.perMinute = { login: env.LOGIN_RATE_LIMIT_PER_MINUTE };
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const limit = this.reflector.get<Limit | undefined>(RATE_LIMIT, context.getHandler());
    if (!limit) return true;

    const { ip } = context.switchToHttp().getRequest<Request>();
    if ((await this.count(`rate:${context.getClass().name}.${context.getHandler().name}:${ip}`)) <= this.perMinute[limit]) return true;

    context.switchToHttp().getResponse<Response>().setHeader("Retry-After", WINDOW_SECONDS);
    throw new ApiError("RATE_LIMITED");
  }

  /** Calls so far in this minute. While Valkey is down nothing is limited, so people can still log in. */
  private async count(key: string): Promise<number> {
    try {
      // NX starts the minute at the first call. Later calls must not make it longer.
      const results = await this.valkey.multi().incr(key).expire(key, WINDOW_SECONDS, "NX").exec();
      return Number(results?.[0]?.[1] ?? 0);
    } catch (error) {
      this.logger.warn({ err: error }, "Rate limit skipped");
      return 0;
    }
  }
}
