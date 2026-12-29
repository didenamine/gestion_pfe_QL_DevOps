import js from "@eslint/js";
import globals from "globals";
import { defineConfig } from "eslint/config";

export default defineConfig([
  { ignores: ["docs/**", "coverage/**", "reports/**", ".scannerwork/**", "quality-performance/03-improve/before-after-code/**"] },
  { files: ["**/*.{js,mjs,cjs}"], plugins: { js }, extends: ["js/recommended"], languageOptions: { globals: globals.node } },
  { files: ["tests/security/**/*.js"], languageOptions: { globals: { ...globals.node, ...globals.jest } } },
]);