import { baseMigrations, runMigrations } from "@academic-classes/db";
import { questionBankMigrations } from "@academic-classes/question-bank";
import { catalogMigrations } from "../modules/catalog/setup.js";
import { commerceMigrations } from "../modules/commerce/setup.js";
import { enrollmentMigrations } from "../modules/enrollment/setup.js";
import { identityMigrations } from "../modules/identity/setup.js";
import { learningMigrations } from "../modules/learning/setup.js";
import { notificationMigrations } from "../modules/notification/setup.js";
import { profileMigrations } from "../modules/profile/setup.js";
import { siteContentMigrations } from "../modules/site-content/setup.js";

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
  commerceMigrations,
  enrollmentMigrations,
  notificationMigrations,
  profileMigrations,
]);
console.log("Migrations are up to date.");
