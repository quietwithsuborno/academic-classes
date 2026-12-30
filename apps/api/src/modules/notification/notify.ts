import {
  type NotificationContent,
  type NotificationKind,
  notificationContents,
} from "@academic-classes/contracts/notification";
import type { Database } from "@academic-classes/db";
import { notifications } from "./schema.js";

/** Tells someone once, however often it is called for the same source. */
export async function notify<K extends NotificationKind>(
  db: Pick<Database, "insert">,
  userId: string,
  kind: K,
  sourceId: string,
  content: NotificationContent<K>,
) {
  await db
    .insert(notifications)
    .values({ userId, kind, sourceId, data: notificationContents[kind].parse(content) })
    .onConflictDoNothing();
}
