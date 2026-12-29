import { fileURLToPath } from "node:url";
import type { MigrationSet } from "@academic-classes/db";

/**
 * Written by hand, not generated: Drizzle cannot describe the triggers, functions and rights that
 * keep the access to courses right. A new file here also needs its line in meta/_journal.json.
 */
export const enrollmentMigrations: MigrationSet = {
  folder: fileURLToPath(new URL("../../../migrations/enrollment", import.meta.url)),
  table: "enrollment",
};
