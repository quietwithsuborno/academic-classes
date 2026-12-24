import { type Database, files } from "@academic-classes/db";
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { and, eq, lt, or, sql } from "drizzle-orm";
import { DATABASE } from "../../infrastructure/database.module.js";
import { Storage } from "../../infrastructure/storage.js";
import { incomingKey } from "./file-store.js";

const HOUR = 60 * 60 * 1000;
const FIRST_RUN = 60 * 1000;
const PER_RUN = 500;
/** Any fixed number. Whoever holds this lock is the only one cleaning. */
const LOCK = 726_354;

/** Deletes images that no page shows. Until there is a worker, the API does this itself. */
@Injectable()
export class FileCleaner implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(FileCleaner.name);
  private timers: NodeJS.Timeout[] = [];

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly storage: Storage,
  ) {}

  onApplicationBootstrap() {
    const run = () =>
      void this.run().catch((error: unknown) =>
        this.logger.error({ err: error }, "Old images were not deleted"),
      );
    // Soon after the start too, or an API that restarts often would never do it.
    this.timers = [setTimeout(run, FIRST_RUN).unref(), setInterval(run, HOUR).unref()];
  }

  onApplicationShutdown() {
    for (const timer of this.timers) clearInterval(timer);
  }

  /** Returns how many were deleted. */
  run(): Promise<number> {
    return this.db.transaction(async (tx) => {
      const lock = await tx.execute<{ free: boolean }>(
        sql`select pg_try_advisory_xact_lock(${LOCK}) as free`,
      );
      if (!lock.rows[0]?.free) return 0;

      // The transaction only holds the lock. The changes below count one by one, so nobody waits
      // for a row while the storage is slow.
      await this.markForgotten();
      const old = await this.db
        .select({ id: files.id, objectKey: files.objectKey })
        .from(files)
        .where(
          and(eq(files.status, "deleting"), lt(files.deletingAt, sql`now() - interval '1 day'`)),
        )
        .orderBy(files.deletingAt)
        .limit(PER_RUN);
      for (const [index, { id, objectKey }] of old.entries()) {
        try {
          // First the image, then the row: a row that is left is tried again next time.
          await this.storage.remove(incomingKey(id));
          await this.storage.remove(objectKey);
        } catch {
          // The storage is down, so the others would fail as well. It has logged why.
          return index;
        }
        await this.db.delete(files).where(eq(files.id, id));
      }
      return old.length;
    });
  }

  /**
   * Uploads that were never finished, and images that were never put anywhere. When someone puts
   * one on a page at this moment, the database looks at the row again and leaves it alone.
   */
  private async markForgotten() {
    await this.db
      .update(files)
      .set({ status: "deleting", deletingAt: sql`now()` })
      .where(
        or(
          and(eq(files.status, "pending"), lt(files.createdAt, sql`now() - interval '1 day'`)),
          and(eq(files.status, "ready"), lt(files.readyAt, sql`now() - interval '7 days'`)),
        ),
      );
  }
}
