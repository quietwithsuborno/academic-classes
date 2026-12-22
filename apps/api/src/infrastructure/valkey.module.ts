import { Global, Inject, Logger, Module, type OnApplicationShutdown } from "@nestjs/common";
import { Redis } from "ioredis";
import { ENV } from "../config/config.module.js";
import type { Env } from "../config/env.js";

export const VALKEY = Symbol("VALKEY");

@Global()
@Module({
  providers: [
    {
      provide: VALKEY,
      inject: [ENV],
      useFactory: (env: Env) => {
        const logger = new Logger("Valkey");
        // Fail quickly while Valkey is down instead of holding requests. It reconnects on its own.
        const client = new Redis(env.VALKEY_URL, {
          connectTimeout: 5_000,
          commandTimeout: 2_000,
          maxRetriesPerRequest: 1,
        });
        client.on("error", (error: Error) => logger.error(error.message || String(error)));
        client.on("ready", () => logger.log("Connected"));
        return client;
      },
    },
  ],
  exports: [VALKEY],
})
export class ValkeyModule implements OnApplicationShutdown {
  constructor(@Inject(VALKEY) private readonly client: Redis) {}

  onApplicationShutdown() {
    this.client.disconnect();
  }
}
