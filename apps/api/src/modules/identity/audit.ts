import type { AuditAction } from "@academic-classes/contracts/staff";
import { auditLog } from "@academic-classes/db";
import type { Transaction } from "./transaction.js";

type Entry = {
  /** Empty when a server command did it. */
  actorId: string | null;
  action: AuditAction;
  target: { type: "user" | "invitation"; id: string };
  reason?: string;
  /** The values before and after. */
  details: Record<string, unknown>;
};

/** Takes the transaction of the action itself, so neither is ever saved without the other. */
export async function writeAudit(tx: Transaction, { target, ...entry }: Entry) {
  await tx.insert(auditLog).values({ ...entry, targetType: target.type, targetId: target.id });
}
