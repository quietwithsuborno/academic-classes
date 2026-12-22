import { z } from "zod";
import { qbPermissions } from "./question-bank.ts";

export const userIdSchema = z.uuid().brand<"UserId">();
export type UserId = z.infer<typeof userIdSchema>;

/** Students have no role here: anyone enrolled in a course is a student. */
export const staffRoles = ["superAdmin", "subAdmin", "teacher", "editor"] as const;
export const staffRoleSchema = z.enum(staffRoles);
export type StaffRole = z.infer<typeof staffRoleSchema>;

/**
 * Everything a Super Admin can switch on or off for one staff member. The names are stored in the
 * database, so renaming one needs a migration.
 *
 * Giving roles and permissions is not in the list on purpose: only a Super Admin can do that, and
 * it cannot be handed to anyone else.
 */
export const permissions = [...qbPermissions, "identity.manageUsers"] as const;
export const permissionSchema = z.enum(permissions);
export type Permission = z.infer<typeof permissionSchema>;
