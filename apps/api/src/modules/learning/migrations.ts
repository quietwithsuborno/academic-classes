import { fileURLToPath } from "node:url";
import type { MigrationSet } from "@academic-classes/db";

export const learningMigrations: MigrationSet = {
  folder: fileURLToPath(new URL("../../../migrations/learning", import.meta.url)),
  table: "learning",
};
