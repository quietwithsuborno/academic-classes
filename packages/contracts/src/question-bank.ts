import { z } from "zod";

/** One customer of the Question Bank. Academic Classes is one workspace. */
export const workspaceIdSchema = z.uuid().brand<"WorkspaceId">();
export type WorkspaceId = z.infer<typeof workspaceIdSchema>;
