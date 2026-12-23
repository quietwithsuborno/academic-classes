import { fileURLToPath } from "node:url";
import type { MigrationSet } from "@academic-classes/db";

export const siteContentMigrations: MigrationSet = {
  folder: fileURLToPath(new URL("../../../migrations/site-content", import.meta.url)),
  table: "site_content",
};
