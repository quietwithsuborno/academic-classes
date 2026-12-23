import { z } from "zod";

/** One customer of the Question Bank. Academic Classes is one workspace. */
export const workspaceIdSchema = z.uuid().brand<"WorkspaceId">();
export type WorkspaceId = z.infer<typeof workspaceIdSchema>;

/** The migration of the Question Bank creates this workspace. */
export const academicClassesWorkspaceId = workspaceIdSchema.parse(
  "019b4a00-0000-7000-8000-000000000001",
);

/** What a person may do in the Question Bank. These names are stored in the database. */
export const qbPermissions = [
  "qb.addQuestion",
  "qb.aiImport",
  "qb.reports",
  "qb.approve",
  "qb.deleteQuestion",
  "qb.papers",
  "qb.topics",
  "qb.aiUsage",
] as const;
export type QbPermission = (typeof qbPermissions)[number];
