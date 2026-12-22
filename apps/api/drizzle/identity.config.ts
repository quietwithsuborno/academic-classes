import { defineConfig } from "drizzle-kit";

// Used only to write SQL migration files from the table definitions.
// Run with: pnpm --filter api generate:identity
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/modules/identity/schema.ts",
  out: "./migrations/identity",
});
