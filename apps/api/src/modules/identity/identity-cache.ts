import { Inject, Injectable, Logger } from "@nestjs/common";
import type { Redis } from "ioredis";
import type { z } from "zod";
import { VALKEY } from "../../infrastructure/valkey.module.js";

/** Also the longest time an ended login can go on when Valkey fails at the wrong moment. */
const CACHE_SECONDS = 60;
const CHANGED = "changed";

/** Keeps answers from PostgreSQL for a short time. Everything still works while Valkey is down. */
@Injectable()
export class IdentityCache {
  private readonly logger = new Logger(IdentityCache.name);

  constructor(@Inject(VALKEY) private readonly valkey: Redis) {}

  /** `load` reads PostgreSQL. A missing answer is not kept. */
  async read<T>(key: string, schema: z.ZodType<T>, load: () => Promise<T | undefined>) {
    const cached = await this.attempt(() => this.valkey.get(key));
    if (cached && cached !== CHANGED) {
      const kept = schema.safeParse(JSON.parse(cached));
      if (kept.success) return kept.data;
      // Another version of the API wrote it, during a deployment. Read PostgreSQL instead.
    }

    const value = await load();
    if (value !== undefined && cached !== CHANGED) {
      // NX: when forget() ran since we read PostgreSQL, this value is old and must not be kept.
      await this.attempt(() =>
        this.valkey.set(key, JSON.stringify(value), "EX", CACHE_SECONDS, "NX"),
      );
    }
    return value;
  }

  /**
   * Call this after the transaction that changed the data. It leaves a mark instead of deleting:
   * a request that read the old data just before could otherwise store it right after.
   */
  async forget(...keys: string[]) {
    if (keys.length === 0) return;
    await this.attempt(() => {
      const commands = this.valkey.multi();
      for (const key of keys) commands.set(key, CHANGED, "EX", CACHE_SECONDS);
      return commands.exec();
    });
  }

  private async attempt<T>(run: () => Promise<T>): Promise<T | undefined> {
    // Do not make every request wait for a server we already know is gone.
    if (this.valkey.status !== "ready") return undefined;
    try {
      return await run();
    } catch (error) {
      this.logger.warn({ err: error }, "Cache skipped");
      return undefined;
    }
  }
}
