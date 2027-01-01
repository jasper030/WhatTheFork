import { defineConfig } from "eslint/config";
import js from "@eslint/js";
import globals from "globals";
import prettierConfig from "eslint-config-prettier";

export default defineConfig([
  // JavaScript 基本規則
  {
    files: ["**/*.{js,mjs,cjs}"],
    plugins: { js },
    extends: ["js/recommended"],
  },

  // Frontend
  {
    files: ["frontend/**/*.{js,mjs,cjs}"],
    languageOptions: {
      globals: {
        ...globals.browser,
        google: "readonly",
      },
    },
  },

  // Backend
  {
    files: ["backend/**/*.{js,mjs,cjs}"],
    languageOptions: {
      globals: globals.node,
    },
  },

  // Vite Config
  {
    files: ["**/vite.config.{js,mjs,cjs}"],
    languageOptions: {
      globals: globals.node,
    },
  },

  // Netlify Functions
  {
    files: ["netlify/functions/**/*.{js,mjs,cjs}"],
    languageOptions: {
      globals: globals.node,
    },
  },

  // 忽略目錄
  {
    ignores: ["node_modules/", "dist/", "build/", "coverage/", ".netlify/"],
  },

  // Disable ESLint rules that conflict with Prettier formatting
  prettierConfig,
]);
