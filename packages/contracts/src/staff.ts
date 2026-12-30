import { z } from "zod";
import {
  devicesResponseSchema,
  permissionSchema,
  sessionEndReasons,
  staffRoleSchema,
  userStatuses,
} from "./identity.ts";
import { plainText } from "./text.ts";

// What the admin panel needs to manage users and staff.

const time = z.iso.datetime();
/** Why something was done. Kept in the audit log. */
const reasonSchema = plainText(3, 500);

export const userSummarySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  avatarUrl: z.string().nullable(),
  status: z.enum(userStatuses),
  staffRole: staffRoleSchema.nullable(),
  createdAt: time,
  lastLoginAt: time,
});
export type UserSummary = z.infer<typeof userSummarySchema>;

/** Query of GET /users. At least one of the two. */
export const userSearchSchema = z
  .object({
    /** A part of the name or the email address. */
    search: plainText(2, 100).optional(),
    role: staffRoleSchema.optional(),
  })
  .refine(({ search, role }) => search !== undefined || role !== undefined);
export type UserSearch = z.infer<typeof userSearchSchema>;

/** The people who logged in last come first. `more` means: search more precisely. */
export const userListSchema = z.object({ users: z.array(userSummarySchema), more: z.boolean() });
export type UserList = z.infer<typeof userListSchema>;

/** "default" follows the role. */
export const permissionSettings = ["default", "on", "off"] as const;

/** Answer of GET /users/:id. */
export const userDetailsSchema = userSummarySchema.extend({
  ...devicesResponseSchema.shape,
  /** The latest logins. */
  logins: z.array(
    z.object({
      id: z.uuid(),
      os: z.string(),
      browser: z.string(),
      startedAt: time,
      lastUsedAt: time,
      expiresAt: time,
      endedAt: time.nullable(),
      endReason: z.enum(sessionEndReasons).nullable(),
    }),
  ),
  /** Every permission this role can have. Empty for people who are not staff. */
  permissions: z.array(
    z.object({
      name: permissionSchema,
      setting: z.enum(permissionSettings),
      allowed: z.boolean(),
    }),
  ),
});
export type UserDetails = z.infer<typeof userDetailsSchema>;

export const userParamsSchema = z.object({ id: z.uuid() });
export type UserParams = z.infer<typeof userParamsSchema>;

/** Body of POST /users/:id/suspend and /unsuspend. */
export const suspensionRequestSchema = z.object({ reason: reasonSchema });
export type SuspensionRequest = z.infer<typeof suspensionRequestSchema>;

/** Body of PUT /users/:id/staff-role. Empty: no longer staff. */
export const staffRoleRequestSchema = z.object({ role: staffRoleSchema.nullable() });
export type StaffRoleRequest = z.infer<typeof staffRoleRequestSchema>;

export const permissionParamsSchema = z.object({ id: z.uuid(), permission: permissionSchema });
export type PermissionParams = z.infer<typeof permissionParamsSchema>;

/** Body of PUT /users/:id/permissions/:permission. */
export const permissionRequestSchema = z.object({ setting: z.enum(permissionSettings) });
export type PermissionRequest = z.infer<typeof permissionRequestSchema>;

/** Body of POST /users/:id/device-changes: how many more times this person may replace a device. */
export const deviceChangesRequestSchema = z.object({
  count: z.int().min(1).max(10),
  reason: reasonSchema,
});
export type DeviceChangesRequest = z.infer<typeof deviceChangesRequestSchema>;

/** Body of POST /staff-invitations. */
export const invitationRequestSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  role: staffRoleSchema,
});
export type InvitationRequest = z.infer<typeof invitationRequestSchema>;

/** The invitations nobody has used or cancelled yet. */
export const invitationListSchema = z.object({
  invitations: z.array(
    z.object({
      id: z.uuid(),
      email: z.string(),
      role: staffRoleSchema,
      createdAt: time,
      expiresAt: time,
      expired: z.boolean(),
    }),
  ),
});
export type InvitationList = z.infer<typeof invitationListSchema>;

export const auditActions = [
  "staff.invited",
  "staff.invitationCancelled",
  "staff.invitationAccepted",
  "user.roleChanged",
  "user.permissionChanged",
  "user.suspended",
  "user.unsuspended",
  "user.deviceChangesGranted",
  "device.replaced",
  "course.created",
  "course.contentChanged",
  "course.listingChanged",
  "course.priceChanged",
  "course.applied",
  "course.copied",
  "course.published",
  "course.archived",
  "course.discarded",
  "course.restored",
  "course.classChanged",
  "course.teacherAssigned",
  "course.teacherRemoved",
  "syllabus.changed",
  "syllabus.removed",
  "lecture.freeChanged",
  "lecture.videoChanged",
  "grade.created",
  "grade.changed",
  "mentor.changed",
  "banner.changed",
  "faq.changed",
  "policy.changed",
  "settings.changed",
  "qb.classChanged",
  "qb.subjectChanged",
  "paymentNumber.changed",
  "payment.confirmed",
  "payment.rejected",
  "event.replayed",
] as const;
export type AuditAction = (typeof auditActions)[number];

/** Query of GET /audit-log. */
export const auditLogQuerySchema = z.object({
  /** Only what happened to this user. */
  userId: z.uuid().optional(),
  /** Only what this person did. */
  actorId: z.uuid().optional(),
  /** The id of the last entry already shown, to get the older ones. */
  before: z.uuid().optional(),
});
export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;

/** Newest first. */
export const auditLogSchema = z.object({
  entries: z.array(
    z.object({
      id: z.uuid(),
      occurredAt: time,
      /** Empty when a server command did it. */
      actor: z.object({ id: z.uuid(), name: z.string().nullable() }).nullable(),
      action: z.string(),
      targetType: z.string(),
      targetId: z.string(),
      reason: z.string().nullable(),
      details: z.record(z.string(), z.unknown()),
    }),
  ),
  more: z.boolean(),
});
export type AuditLog = z.infer<typeof auditLogSchema>;
