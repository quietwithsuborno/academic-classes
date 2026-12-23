import type { WorkspaceId } from "@academic-classes/contracts/question-bank";
import type { Database, Transaction } from "@academic-classes/db";
import { sql } from "drizzle-orm";

/**
 * Runs queries for one workspace. All Question Bank queries go through here.
 *
 * Row-Level Security policies compare workspace_id with app.workspace_id. The setting lasts only
 * until the transaction ends, so it cannot leak to the next request on the same connection.
 * Without it, the policies return no rows.
 *
 * Inside a larger transaction, pass that one: everything is then saved together or not at all.
 */
export function withWorkspace<T>(
  db: Pick<Database, "transaction">,
  workspaceId: WorkspaceId,
  run: (tx: Transaction) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.workspace_id', ${workspaceId}, true)`);
    return run(tx);
  });
}
