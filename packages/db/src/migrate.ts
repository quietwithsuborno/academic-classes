import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

/** A folder of migrations and the table that records which of them have run. */
export type MigrationSet = {
  folder: string;
  table: string;
};

export const baseMigrations: MigrationSet = {
  folder: fileURLToPath(new URL("../migrations", import.meta.url)),
  table: "base",
};

// Any fixed number works, as long as every migration run uses the same one.
const MIGRATION_LOCK = 7_262_026;

/**
 * Applies the given sets in order. A database lock makes a second run wait for the first,
 * so two deploys at the same moment cannot apply the same migration twice.
 */
export async function runMigrations(url: string, sets: MigrationSet[]) {
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 5_000 });
  await client.connect();
  try {
    await client.query("select pg_advisory_lock($1)", [MIGRATION_LOCK]);
    const db = drizzle({ client });
    for (const { folder, table } of sets) {
      await migrate(db, {
        migrationsFolder: folder,
        migrationsSchema: "migrations",
        migrationsTable: table,
      });
    }
  } finally {
    // Closing the connection also releases the lock.
    await client.end();
  }
}
