import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "api",
          include: ["apps/api/test/**/*.test.ts", "packages/*/test/**/*.test.ts"],
          globalSetup: "packages/testing/src/global-setup.ts",
          testTimeout: 20_000,
          hookTimeout: 30_000,
        },
      },
      {
        // Only logic without a page. These need no database.
        resolve: { alias: { "@": fileURLToPath(new URL("apps/web/src", import.meta.url)) } },
        test: { name: "web", include: ["apps/web/test/**/*.test.ts"] },
      },
    ],
  },
});
