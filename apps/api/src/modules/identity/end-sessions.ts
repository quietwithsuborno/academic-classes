import type { SessionEndReason } from "@academic-classes/contracts/identity";
import { and, isNull, type SQL, sql } from "drizzle-orm";
import { sessions } from "./schema.js";
import type { Transaction } from "./transaction.js";

export const sessionKey = (tokenHash: Buffer) => `session:${tokenHash.toString("base64url")}`;

/** Returns the cache keys to forget once the transaction is done. */
export async function endSessions(
  tx: Transaction,
  which: SQL | undefined,
  reason: SessionEndReason,
): Promise<string[]> {
  if (!which) throw new Error("Say which sessions to end");
  const ended = await tx
    .update(sessions)
    .set({ revokedAt: sql`now()`, revokedReason: reason })
    .where(and(isNull(sessions.revokedAt), which))
    .returning({ tokenHash: sessions.tokenHash });
  return ended.map(({ tokenHash }) => sessionKey(tokenHash));
}
