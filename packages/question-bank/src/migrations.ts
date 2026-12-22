import { fileURLToPath } from "node:url";
import type { MigrationSet } from "@academic-classes/db";

export const questionBankMigrations: MigrationSet = {
  folder: fileURLToPath(new URL("../migrations", import.meta.url)),
  table: "question_bank",
};
