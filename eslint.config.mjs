import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

// Used by apps/api and packages/*. apps/web has its own config.
export default defineConfig([
  globalIgnores(["apps/web/**", "**/dist/**", "**/migrations/**"]),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ["apps/api/**/*.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "TemplateElement[value.raw=/\\bquestion_bank\\b/]",
          message: "Only packages/question-bank may query its tables. Call it through its contract.",
        },
        {
          selector: "Literal[value=/\\bquestion_bank\\./]",
          message: "Only packages/question-bank may query its tables. Call it through its contract.",
        },
      ],
    },
  },
]);
