import { defineConfig } from "drizzle-kit";

// Used only to write SQL migration files from the table definitions.
// Run with: pnpm --filter api generate:catalog
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/modules/catalog/schema.ts",
  out: "./migrations/catalog",
});
