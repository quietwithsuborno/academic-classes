import { defineConfig } from "drizzle-kit";

// Used only to write SQL migration files from the table definitions.
// Run with: pnpm --filter api generate:site-content
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/modules/site-content/schema.ts",
  out: "./migrations/site-content",
});
