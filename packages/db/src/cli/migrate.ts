import { baseMigrations, runMigrations } from "../migrate.ts";

const url = process.env.DATABASE_MIGRATION_URL;
if (!url) {
  console.error("DATABASE_MIGRATION_URL is not set. Copy .env.example to .env in the repo root.");
  process.exit(1);
}

await runMigrations(url, [baseMigrations]);
console.log("Migrations are up to date.");
