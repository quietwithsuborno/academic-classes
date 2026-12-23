import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";

export type DatabaseOptions = {
  url: string;
  /** Most connections this process may hold open at once. */
  maxConnections?: number;
  /** Called when an unused connection breaks, for example when the database restarts. */
  onIdleError: (error: Error) => void;
};

export function createDatabase({ url, maxConnections = 10, onIdleError }: DatabaseOptions) {
  const pool = new pg.Pool({
    connectionString: url,
    max: maxConnections,
    // Fail instead of waiting forever when the database cannot be reached.
    connectionTimeoutMillis: 5_000,
  });

  // Without a listener, one broken idle connection would stop the whole process.
  pool.on("error", onIdleError);

  return {
    db: drizzle({ client: pool }),
    pool,
    close: () => pool.end(),
  };
}

export type Database = ReturnType<typeof createDatabase>["db"];
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
