import { z } from "zod";
import { qbPermissions } from "./question-bank.ts";

export const userIdSchema = z.uuid().brand<"UserId">();
export type UserId = z.infer<typeof userIdSchema>;

/** Students have no role here: anyone enrolled in a course is a student. */
export const staffRoles = ["superAdmin", "subAdmin", "teacher", "editor"] as const;
export const staffRoleSchema = z.enum(staffRoles);
export type StaffRole = z.infer<typeof staffRoleSchema>;

export const userStatuses = ["active", "suspended"] as const;

/**
 * Everything a Super Admin can switch on or off for one staff member. The names are stored in the
 * database, so renaming one needs a migration.
 *
 * Giving roles and permissions is not in the list on purpose: only a Super Admin can do that, and
 * it cannot be handed to anyone else.
 */
export const permissions = [
  ...qbPermissions,
  "catalog.manageCourses",
  "catalog.deleteCourses",
  /** Text and syllabus, only of the courses this person is assigned to. */
  "catalog.editOwnCourse",
  "site.edit",
  /** See the payments of students, and decide whether the money came. */
  "commerce.verifyPayments",
  "identity.manageUsers",
] as const;
export const permissionSchema = z.enum(permissions);
export type Permission = z.infer<typeof permissionSchema>;

/** Money is not for a Teacher or an Editor, so nobody can give them this. */
export const canHold = (role: StaffRole, permission: Permission): boolean =>
  permission !== "commerce.verifyPayments" || role === "superAdmin" || role === "subAdmin";

/** Why a login was ended before its time ran out. */
export const sessionEndReasons = [
  "logout",
  "newLogin",
  "deviceRemoved",
  "roleChanged",
  "suspended",
  "identityChanged",
] as const;
export type SessionEndReason = (typeof sessionEndReasons)[number];

/** The character that greets a student. */
export const mascots = ["boy", "girl"] as const;
export const mascotSchema = z.enum(mascots);
export type Mascot = z.infer<typeof mascotSchema>;

/** Body of PUT /me/mascot. */
export const mascotRequestSchema = z.object({ mascot: mascotSchema });
export type MascotRequest = z.infer<typeof mascotRequestSchema>;

/** Answer of GET /auth/session. */
export const sessionResponseSchema = z.object({
  /** Empty when nobody is logged in. */
  user: z
    .object({
      id: z.uuid(),
      name: z.string(),
      email: z.string(),
      avatarUrl: z.string().nullable(),
      /** Empty until the person chooses one. */
      mascot: mascotSchema.nullable(),
      staff: z
        .object({ role: staffRoleSchema, permissions: z.array(permissionSchema) })
        .nullable(),
    })
    .nullable(),
  /** Why this browser is no longer logged in, for example because another device replaced it. */
  endReason: z.enum(sessionEndReasons).nullable(),
});
export type SessionResponse = z.infer<typeof sessionResponseSchema>;

export const deviceKinds = ["phone", "laptop"] as const;

/** Answer of GET /me/devices and GET /auth/pending-device. The last used device comes first. */
export const devicesResponseSchema = z.object({
  devices: z.array(
    z.object({
      id: z.uuid(),
      kind: z.enum(deviceKinds),
      /** For example "Android". */
      os: z.string(),
      browser: z.string(),
      lastUsedAt: z.iso.datetime(),
      /** The browser that asked. */
      current: z.boolean(),
    }),
  ),
  /** How often a device can be replaced, counted over the whole life of the account. */
  changes: z
    .object({ limit: z.int().min(0), left: z.int().min(0) })
    /** Empty for staff, who have no device limit. */
    .nullable(),
});
export type DevicesResponse = z.infer<typeof devicesResponseSchema>;

/** Body of POST /auth/pending-device/replace: the device that loses its place. */
export const replaceDeviceRequestSchema = z.object({ deviceId: z.uuid() });
export type ReplaceDeviceRequest = z.infer<typeof replaceDeviceRequestSchema>;
