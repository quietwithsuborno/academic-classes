import type { Database } from "@academic-classes/db";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { sql } from "drizzle-orm";
import type { Redis } from "ioredis";
import { DATABASE } from "../infrastructure/database.module.js";
import { stuckIn } from "../infrastructure/outbox.js";
import { VALKEY } from "../infrastructure/valkey.module.js";
import { outboxes } from "../worker/outboxes.js";

const CHECK_TIMEOUT_MS = 2_000;

type CheckResult = "up" | "down";

type Status = "ok" | "unavailable";

export type Readiness = {
  status: Status;
  checks: { database: CheckResult; valkey: CheckResult };
};

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  private looking: Promise<CheckResult> | undefined;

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

  /** Anyone can ask, and this reads more than the others, so all who ask at once share one look. */
  async work(): Promise<{ status: Status }> {
    this.looking ??= this.check("work", () => this.findStuck()).finally(() => {
      this.looking = undefined;
    });
    return { status: (await this.looking) === "up" ? "ok" : "unavailable" };
  }

  private async findStuck() {
    const found: string[] = [];
    for (const { module, table } of outboxes) {
      const { putAside, late } = stuckIn(table);
      const aside = await this.db.$count(table, putAside);
      const waiting = await this.db.$count(table, late);
      if (aside + waiting > 0) found.push(`${module}: ${aside} put aside, ${waiting} waiting too long`);
    }
    if (found.length > 0)
      throw new Error(`Events are stuck (${found.join("; ")}). See the command stuck-events`);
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
