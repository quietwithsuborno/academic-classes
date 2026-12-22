import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";

export type DatabaseOptions = {
  url: string;
  /** Most connections this process may hold open at once. */
  maxConnections?: number;
};

export function createDatabase({ url, maxConnections = 10 }: DatabaseOptions) {
  const pool = new pg.Pool({
    connectionString: url,
    max: maxConnections,
    // Fail instead of waiting forever when the database cannot be reached.
    connectionTimeoutMillis: 5_000,
  });

  return {
    db: drizzle({ client: pool }),
    pool,
    close: () => pool.end(),
  };
}

export type Database = ReturnType<typeof createDatabase>["db"];
