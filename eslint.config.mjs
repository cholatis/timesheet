import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Project-wide: intentional unused params are prefixed with _. The React
  // Compiler flags react-hook-form / TanStack as "incompatible" (it just skips
  // optimizing those components) - that is expected, not a defect.
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
      "react-hooks/incompatible-library": "off",
    },
  },
  // CLI-owned primitives (shadcn/ReUI). We do not hand-edit these; they ship
  // their own patterns (media-query mount, TanStack generics, drag-drop any).
  {
    files: ["components/ui/**/*.{ts,tsx}", "hooks/use-mobile.ts"],
    rules: {
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/exhaustive-deps": "off",
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": "off",
      "@typescript-eslint/no-unused-expressions": "off",
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Deno Edge Functions: checked with `deno check` / `deno lint`.
    "supabase/functions/**",
    // CLI-owned ReUI component internals (data-grid, kanban, filters, ...).
    // Installed and maintained by the shadcn CLI; not hand-edited here.
    "components/reui/**",
    // Staging: installed blocks pending relocation; emptied before ship.
    "components/blocks/**",
  ]),
]);

export default eslintConfig;
