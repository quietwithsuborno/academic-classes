import { baseMigrations, runMigrations } from "@academic-classes/db";
import { questionBankMigrations } from "@academic-classes/question-bank";
import { identityMigrations } from "../modules/identity/index.js";

const url = process.env.DATABASE_MIGRATION_URL;
if (!url) {
  console.error("DATABASE_MIGRATION_URL is not set. Copy .env.example to .env in the repo root.");
  process.exit(1);
}

await runMigrations(url, [baseMigrations, identityMigrations, questionBankMigrations]);
console.log("Migrations are up to date.");
