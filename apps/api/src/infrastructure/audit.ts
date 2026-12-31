import type { AuditAction } from "@academic-classes/contracts/staff";
import { auditLog, type Transaction } from "@academic-classes/db";
import { and, eq, gt, sql } from "drizzle-orm";

export type AuditTarget =
  | "user"
  | "invitation"
  | "course"
  | "grade"
  | "mentor"
  | "site"
  | "paymentNumber"
  | "order"
  | "event";

type Entry = {
  /** Empty when a server command did it. */
  actorId: string | null;
  action: AuditAction;
  target: { type: AuditTarget; id: string };
  reason?: string;
  /** The values before and after. */
  details: Record<string, unknown>;
};

/** Takes the transaction of the action itself, so neither is ever saved without the other. */
export async function writeAudit(tx: Transaction, { target, ...entry }: Entry) {
  await tx.insert(auditLog).values({ ...entry, targetType: target.type, targetId: target.id });
}

/**
 * For text that saves itself while someone types: writes which fields changed, not the text. A
 * field that this person's entries of the last half hour already name is not written again.
 */
export async function writeAuditOfFields(
  tx: Transaction,
  entry: Omit<Entry, "actorId" | "details"> & { actorId: string },
  fields: string[],
) {
  const recent = await tx
    .select({ details: auditLog.details })
    .from(auditLog)
    .where(
      and(
        eq(auditLog.targetType, entry.target.type),
        eq(auditLog.targetId, entry.target.id),
        eq(auditLog.actorId, entry.actorId),
        eq(auditLog.action, entry.action),
        gt(auditLog.occurredAt, sql`now() - interval '30 minutes'`),
      ),
    );
  const known = new Set(recent.flatMap(({ details }) => details.fields));
  const added = fields.filter((field) => !known.has(field));
  if (added.length > 0) await writeAudit(tx, { ...entry, details: { fields: added } });
}
