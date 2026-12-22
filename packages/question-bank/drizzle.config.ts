import { defineConfig } from "drizzle-kit";

// Used only to write SQL migration files from the table definitions.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema.ts",
  out: "./migrations",
});
