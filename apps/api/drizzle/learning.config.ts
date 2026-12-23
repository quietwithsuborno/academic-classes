import { defineConfig } from "drizzle-kit";

// Used only to write SQL migration files from the table definitions.
// Run with: pnpm --filter api generate:learning
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/modules/learning/schema.ts",
  out: "./migrations/learning",
});
