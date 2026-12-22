import type { Database } from "@academic-classes/db";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { sql } from "drizzle-orm";
import type { Redis } from "ioredis";
import { DATABASE } from "../infrastructure/database.module.js";
import { VALKEY } from "../infrastructure/valkey.module.js";

const CHECK_TIMEOUT_MS = 2_000;

type CheckResult = "up" | "down";

export type Readiness = {
  status: "ok" | "unavailable";
  checks: { database: CheckResult; valkey: CheckResult };
};

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(VALKEY) private readonly valkey: Redis,
  ) {}

  async readiness(): Promise<Readiness> {
    const [database, valkey] = await Promise.all([
      this.check("database", () => this.db.execute(sql`select 1`)),
      this.check("valkey", () => this.valkey.ping()),
    ]);
    const ok = database === "up" && valkey === "up";
    return { status: ok ? "ok" : "unavailable", checks: { database, valkey } };
  }

  /** The reason goes to the log only: the response is public and must not describe our servers. */
  private async check(name: string, run: () => Promise<unknown>): Promise<CheckResult> {
    let timer: NodeJS.Timeout | undefined;
    try {
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timed out")), CHECK_TIMEOUT_MS);
      });
      await Promise.race([run(), timeout]);
      return "up";
    } catch (error) {
      this.logger.warn({ err: error, check: name }, "Health check failed");
      return "down";
    } finally {
      clearTimeout(timer);
    }
  }
}
