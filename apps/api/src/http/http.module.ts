import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, DiscoveryModule } from "@nestjs/core";
import { AccessGuard } from "./access.js";
import { ApiExceptionFilter } from "./api-exception.filter.js";
import { OriginGuard } from "./origin.guard.js";
import { RateLimitGuard } from "./rate-limit.guard.js";

/** Rules for every request. Guards run in this order. */
@Module({
  imports: [DiscoveryModule],
  providers: [
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
    { provide: APP_GUARD, useClass: OriginGuard },
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_GUARD, useClass: AccessGuard },
  ],
})
export class HttpModule {}
