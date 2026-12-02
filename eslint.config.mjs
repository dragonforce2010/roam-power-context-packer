import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["extension.js", "node_modules/", "coverage/"] },
  js.configs.recommended,
  {
    files: ["**/*.ts", "**/*.tsx"],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      globals: globals.browser,
      parserOptions: {
        projectService: { allowDefaultProject: ["vitest.config.ts"] },
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ["test/**/*.ts", "test/**/*.tsx"],
    rules: { "@typescript-eslint/require-await": "off", "@typescript-eslint/unbound-method": "off" },
  },
  {
    files: ["scripts/**/*.mjs"],
    languageOptions: { globals: globals.node },
  },
  {
    // Runs inside ego-browser, which provides the task-space API as globals.
    files: ["scripts/e2e/**/*.mjs"],
    languageOptions: { globals: { ...globals.node, ...globals.browser, taskSpace: "readonly", listTaskSpaces: "readonly" } },
  },
  {
    files: ["webpack.config.js"],
    languageOptions: { sourceType: "commonjs", globals: globals.node },
  },
);
