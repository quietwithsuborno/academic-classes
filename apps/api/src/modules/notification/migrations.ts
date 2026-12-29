import { fileURLToPath } from "node:url";
import type { MigrationSet } from "@academic-classes/db";

/**
 * Written by hand, not generated: Drizzle cannot describe the triggers, functions and rights that
 * keep the news of each person right. A new file here also needs its line in meta/_journal.json.
 */
export const notificationMigrations: MigrationSet = {
  folder: fileURLToPath(new URL("../../../migrations/notification", import.meta.url)),
  table: "notification",
};
