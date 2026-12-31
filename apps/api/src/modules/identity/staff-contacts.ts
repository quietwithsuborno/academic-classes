import type { StaffContact } from "@academic-classes/contracts/staff";
import { eq } from "drizzle-orm";
import { staffContacts } from "./schema.js";
import type { Transaction } from "./transaction.js";

/** Returns which parts changed. */
export async function saveContact(
  tx: Transaction,
  userId: string,
  { phone, address }: StaffContact,
): Promise<string[]> {
  const [now] = await tx.select().from(staffContacts).where(eq(staffContacts.userId, userId));
  const next = { phone, address };
  const changed = (["phone", "address"] as const).filter((part) => now?.[part] !== next[part]);
  if (changed.length === 0) return [];
  await tx
    .insert(staffContacts)
    .values({ userId, ...next })
    .onConflictDoUpdate({ target: staffContacts.userId, set: next });
  return changed;
}
