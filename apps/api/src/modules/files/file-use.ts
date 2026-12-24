import type { FilePurpose } from "@academic-classes/contracts/files";
import { files, type Transaction } from "@academic-classes/db";
import { and, eq, sql } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";

// Other modules call these inside the transaction of their own change.

/**
 * Takes an uploaded image into use. One image has one place, and only who uploaded it can put it
 * there. `field` is the name of the value in the request, for the error.
 */
export async function useFile(
  tx: Transaction,
  userId: string,
  purpose: FilePurpose,
  id: string,
  field: string,
) {
  const used = await tx
    .update(files)
    .set({ status: "used" })
    .where(
      and(
        eq(files.id, id),
        eq(files.purpose, purpose),
        eq(files.uploadedBy, userId),
        eq(files.status, "ready"),
      ),
    )
    .returning({ id: files.id });
  if (used.length === 0) throw ApiError.invalid(field);
}

/** Nothing shows it any more. First save the change that took it away. It is deleted a day later. */
export async function releaseFile(tx: Transaction, id: string) {
  await tx
    .update(files)
    .set({ status: "deleting", deletingAt: sql`now()` })
    .where(and(eq(files.id, id), eq(files.status, "used")));
}

/**
 * For an image that waits next to the one on the site. It counts as used at once, or it would be
 * cleaned up while it waits. The one it replaces goes, unless the site still shows that one.
 */
export async function useWaitingFile(
  tx: Transaction,
  userId: string,
  purpose: FilePurpose,
  field: string,
  { live, waiting, next }: { live: string | null; waiting: string | null; next: string | null },
) {
  if (next && next !== live && next !== waiting) await useFile(tx, userId, purpose, next, field);
  if (waiting && waiting !== live && waiting !== next) await releaseFile(tx, waiting);
}
