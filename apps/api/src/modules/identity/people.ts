import type { Database } from "@academic-classes/db";
import { and, desc, ilike, inArray, isNull, or } from "drizzle-orm";
import { containing } from "../../infrastructure/search.js";
import { userIdentities } from "./schema.js";

/** Nobody looks through more than this. A longer search word finds the right one. */
const MOST_FOUND = 200;

/** The names and addresses people have now. */
export async function peopleByIds(db: Pick<Database, "select">, ids: string[]) {
  const rows = await db
    .select({
      id: userIdentities.userId,
      name: userIdentities.name,
      email: userIdentities.email,
    })
    .from(userIdentities)
    .where(and(inArray(userIdentities.userId, ids), isNull(userIdentities.retiredAt)));
  return new Map(rows.map((row) => [row.id, row]));
}

/** The ids of everyone with this in their name or email address. */
export async function findPeople(db: Pick<Database, "select">, search: string): Promise<string[]> {
  const pattern = containing(search);
  const rows = await db
    .select({ id: userIdentities.userId })
    .from(userIdentities)
    .where(
      and(
        isNull(userIdentities.retiredAt),
        or(ilike(userIdentities.name, pattern), ilike(userIdentities.email, pattern)),
      ),
    )
    .orderBy(desc(userIdentities.lastLoginAt))
    .limit(MOST_FOUND);
  return rows.map(({ id }) => id);
}
