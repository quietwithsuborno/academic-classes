import { fileURLToPath } from "node:url";
import type { MigrationSet } from "@academic-classes/db";

export const identityMigrations: MigrationSet = {
  folder: fileURLToPath(new URL("../../../migrations/identity", import.meta.url)),
  table: "identity",
};
