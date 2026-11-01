import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // ── Restored high-risk rules (warn not error, so build still passes while issues are fixed) ──
      "@typescript-eslint/no-explicit-any": "warn",          // RESTORED: masks type safety bugs in payment code
      "react-hooks/exhaustive-deps": "warn",                 // RESTORED: masks stale closures in checkout hooks
      "react-hooks/set-state-in-effect": "warn",             // RESTORED: masks potential infinite render loops
      // ── Lower-risk rules kept off (non-security-critical) ──
      "@typescript-eslint/no-unused-vars": "off",
      "@typescript-eslint/no-require-imports": "off",
      "prefer-const": "off",
      "react/no-unescaped-entities": "off",
      "@next/next/no-img-element": "off",
      "react-hooks/immutability": "off",
      "@typescript-eslint/no-unsafe-function-type": "off",
      "react-hooks/purity": "off"
    }
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "scripts/**",
    "supabase/scripts/**",
    "scratch/**",
  ]),
]);

export default eslintConfig;
