import { auditLog, type Database } from "@academic-classes/db";
import { and, desc, eq } from "drizzle-orm";
import { peopleByIds } from "./people.js";

/** Who closed this account, and why. The audit log is the only place that knows. */
export async function suspensionOf(
  db: Pick<Database, "select">,
  { id, status }: { id: string; status: string },
) {
  if (status !== "suspended") return null;
  const [entry] = await db
    .select()
    .from(auditLog)
    .where(
      and(
        eq(auditLog.targetType, "user"),
        eq(auditLog.targetId, id),
        eq(auditLog.action, "user.suspended"),
      ),
    )
    .orderBy(desc(auditLog.occurredAt), desc(auditLog.id))
    .limit(1);
  if (!entry) return null;
  const { actorId, reason } = entry;
  const people = await peopleByIds(db, actorId ? [actorId] : []);
  return {
    at: entry.occurredAt.toISOString(),
    by: actorId ? { id: actorId, name: people.get(actorId)?.name ?? null } : null,
    reason,
  };
}
