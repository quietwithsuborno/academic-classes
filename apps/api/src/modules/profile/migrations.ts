import { fileURLToPath } from "node:url";
import type { MigrationSet } from "@academic-classes/db";

export const profileMigrations: MigrationSet = {
  folder: fileURLToPath(new URL("../../../migrations/profile", import.meta.url)),
  table: "profile",
};
