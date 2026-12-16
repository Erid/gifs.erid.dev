import js from "@eslint/js"
import { defineConfig } from "eslint/config"
import prettier from "eslint-config-prettier/flat"
import reactHooks from "eslint-plugin-react-hooks"
import unusedImports from "eslint-plugin-unused-imports"
import globals from "globals"
import tseslint from "typescript-eslint"

export default defineConfig(
  {
    ignores: ["**/dist/", "**/.wrangler/", "**/worker-configuration.d.ts"],
  },
  {
    extends: [js.configs.recommended, tseslint.configs.recommended],
    plugins: { "unused-imports": unusedImports },
    rules: {
      // `eslint --fix` deletes unused imports. Unused variables are reported but kept,
      // because removing them could drop side effects.
      "@typescript-eslint/no-unused-vars": "off",
      "unused-imports/no-unused-imports": "error",
      "unused-imports/no-unused-vars": [
        "error",
        { args: "after-used", argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
  {
    files: ["apps/web/**/*.{ts,tsx}"],
    languageOptions: { globals: globals.browser },
    extends: [reactHooks.configs.flat.recommended],
  },
  {
    files: ["apps/api/**/*.ts", "*.js"],
    languageOptions: { globals: globals.node },
  },
  // Last: turn off rules that conflict with Prettier's formatting.
  prettier,
)
