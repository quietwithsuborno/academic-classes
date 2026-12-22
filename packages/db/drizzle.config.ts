import { defineConfig } from "drizzle-kit";

// Used only to write SQL migration files from the table definitions.
// Migrations are applied by src/migrate.ts, not by drizzle-kit.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema.ts",
  out: "./migrations",
});
