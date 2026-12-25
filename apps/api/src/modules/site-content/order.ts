import type { Transaction } from "@academic-classes/db";
import { eq } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import type { mentors, mentorSubjects } from "./schema.js";

/** The ids have to be all there are. If not, the page did not know about one: nothing is saved. */
export async function saveOrder(
  tx: Transaction,
  table: typeof mentors | typeof mentorSubjects,
  ids: string[],
) {
  // Always locked in the same order, so two people never wait for each other.
  const rows = await tx.select({ id: table.id }).from(table).orderBy(table.id).for("update");
  const known = new Set(rows.map(({ id }) => id));
  if (known.size !== ids.length || !ids.every((id) => known.has(id))) {
    throw new ApiError("VERSION_CONFLICT");
  }
  for (const [position, id] of ids.entries()) {
    await tx.update(table).set({ position }).where(eq(table.id, id));
  }
}
