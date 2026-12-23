import { baseMigrations, runMigrations } from "@academic-classes/db";
import { questionBankMigrations } from "@academic-classes/question-bank";
import { catalogMigrations } from "../modules/catalog/index.js";
import { identityMigrations } from "../modules/identity/index.js";
import { learningMigrations } from "../modules/learning/index.js";
import { siteContentMigrations } from "../modules/site-content/index.js";

const url = process.env.DATABASE_MIGRATION_URL;
if (!url) {
  console.error("DATABASE_MIGRATION_URL is not set. Copy .env.example to .env in the repo root.");
  process.exit(1);
}

await runMigrations(url, [
  baseMigrations,
  identityMigrations,
  questionBankMigrations,
  catalogMigrations,
  learningMigrations,
  siteContentMigrations,
]);
console.log("Migrations are up to date.");
