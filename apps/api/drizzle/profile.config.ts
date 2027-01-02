import { defineConfig } from "drizzle-kit";

// Used only to write SQL migration files from the table definitions.
// Run with: pnpm --filter api generate:profile
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/modules/profile/schema.ts",
  out: "./migrations/profile",
});
