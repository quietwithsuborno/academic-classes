import { fileURLToPath } from "node:url";
import type { MigrationSet } from "@academic-classes/db";

export const catalogMigrations: MigrationSet = {
  folder: fileURLToPath(new URL("../../../migrations/catalog", import.meta.url)),
  table: "catalog",
};
