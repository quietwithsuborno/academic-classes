import { z } from "zod";

// News for one person, on the site only.

const common = { id: z.uuid(), createdAt: z.iso.datetime(), isRead: z.boolean() };

/** Only ids: the page knows the names, and nothing personal is kept here. */
export const notificationContents = {
  courseOpened: z.object({ courseId: z.uuid() }),
  courseClosed: z.object({ courseId: z.uuid() }),
  proofRejected: z.object({ orderId: z.uuid() }),
};
export type NotificationKind = keyof typeof notificationContents;
export type NotificationContent<K extends NotificationKind> = z.infer<
  (typeof notificationContents)[K]
>;

const notificationSchema = z.discriminatedUnion("kind", [
  z.object({
    ...common,
    kind: z.literal("courseOpened"),
    ...notificationContents.courseOpened.shape,
  }),
  z.object({
    ...common,
    kind: z.literal("courseClosed"),
    ...notificationContents.courseClosed.shape,
  }),
  z.object({
    ...common,
    kind: z.literal("proofRejected"),
    ...notificationContents.proofRejected.shape,
  }),
]);
export type Notification = z.infer<typeof notificationSchema>;

/** Answer of GET /me/notifications: the latest ones, the newest first. */
export const notificationListSchema = z.object({
  notifications: z.array(notificationSchema),
  unread: z.int(),
});
export type NotificationList = z.infer<typeof notificationListSchema>;

/** Body of POST /me/notifications/read. Without an id: all of them. */
export const readRequestSchema = z.strictObject({ id: z.uuid().optional() });
export type ReadRequest = z.infer<typeof readRequestSchema>;
