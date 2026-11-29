import js from "@eslint/js";
import tseslint from "typescript-eslint";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  globalIgnores([
    "dist/**",
    "coverage/**",
    ".cache/**",
    ".local/**",
    ".factory/**",
    ".worktrees/**",
    "artifacts/**",
    "logs/**",
  ]),
  js.configs.recommended,
  tseslint.configs.recommended,
]);
