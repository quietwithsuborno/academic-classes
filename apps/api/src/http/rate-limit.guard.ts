import {
  applyDecorators,
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  Logger,
  SetMetadata,
  UseGuards,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request, Response } from "express";
import type { Redis } from "ioredis";
import { ENV } from "../config/config.module.js";
import type { Env } from "../config/env.js";
import { VALKEY } from "../infrastructure/valkey.module.js";
import { ApiError } from "./api-error.js";
import type { SignedInUser } from "./authenticator.js";

type Limit = "login";

const RATE_LIMIT = "rateLimit";
const PER_PERSON = "rateLimitPerPerson";
const WINDOW_SECONDS = 60;
const logger = new Logger("RateLimit");

/** Limits how often one IP address may call the route each minute. */
export const RateLimit = (limit: Limit) => SetMetadata(RATE_LIMIT, limit);

@Injectable()
export class RateLimitGuard implements CanActivate {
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
    const key = `${context.getClass().name}.${context.getHandler().name}:${ip}`;
    return allow(context, this.valkey, key, this.perMinute[limit]);
  }
}

/**
 * Limits how often one person may call a route each minute. On a controller: all of its routes
 * together.
 */
export const RateLimitPerPerson = (perMinute: number) =>
  applyDecorators(SetMetadata(PER_PERSON, perMinute), UseGuards(PersonRateLimitGuard));

/** Runs after the guards for every request, so it knows who is calling. */
@Injectable()
export class PersonRateLimitGuard implements CanActivate {
  constructor(
    @Inject(VALKEY) private readonly valkey: Redis,
    private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): Promise<boolean> {
    const onRoute = this.reflector.get<number | undefined>(PER_PERSON, context.getHandler());
    const perMinute = onRoute ?? this.reflector.get<number>(PER_PERSON, context.getClass());
    const what = context.getClass().name + (onRoute ? `.${context.getHandler().name}` : "");
    const { user } = context.switchToHttp().getRequest<{ user: SignedInUser }>();
    return allow(context, this.valkey, `${what}:${user.id}`, perMinute);
  }
}

async function allow(context: ExecutionContext, valkey: Redis, key: string, perMinute: number) {
  if ((await countCall(valkey, `rate:${key}`)) <= perMinute) return true;
  context.switchToHttp().getResponse<Response>().setHeader("Retry-After", WINDOW_SECONDS);
  throw new ApiError("RATE_LIMITED");
}

/** Calls so far in this minute. While Valkey is down nothing is limited, so people can still log in. */
async function countCall(valkey: Redis, key: string): Promise<number> {
  try {
    // NX starts the minute at the first call. Later calls must not make it longer.
    const results = await valkey.multi().incr(key).expire(key, WINDOW_SECONDS, "NX").exec();
    return Number(results?.[0]?.[1] ?? 0);
  } catch (error) {
    logger.warn({ err: error }, "Rate limit skipped");
    return 0;
  }
}
