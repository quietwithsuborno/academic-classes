import {
  type Notification,
  notificationContents,
  type NotificationList,
} from "@academic-classes/contracts/notification";
import type { Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { DATABASE } from "../../infrastructure/database.module.js";
import { notifications } from "./schema.js";

const MOST_SHOWN = 50;

@Injectable()
export class MyNotifications {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async list(userId: string): Promise<NotificationList> {
    const rows = await this.db
      .select()
      .from(notifications)
      .where(and(eq(notifications.userId, userId), inArray(notifications.kind, [...kinds])))
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(MOST_SHOWN);
    const [row] = await this.db
      .select({ unread: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
    return { notifications: rows.map(toNews), unread: row?.unread ?? 0 };
  }

  /** Someone else's stays as it is. */
  async markRead(userId: string, id: string | undefined) {
    await this.db
      .update(notifications)
      .set({ readAt: sql`now()` })
      .where(
        and(
          eq(notifications.userId, userId),
          isNull(notifications.readAt),
          id ? eq(notifications.id, id) : undefined,
        ),
      );
  }
}

const kinds = ["courseOpened", "courseClosed", "proofRejected"] as const satisfies (keyof typeof notificationContents)[];

function toNews({ id, kind, data, createdAt, readAt }: typeof notifications.$inferSelect) {
  const common = { id, createdAt: createdAt.toISOString(), isRead: readAt !== null };
  // Each kind has its own content, which TypeScript cannot follow through a variable.
  return { ...common, kind, ...notificationContents[kind].parse(data) } as Notification;
}
