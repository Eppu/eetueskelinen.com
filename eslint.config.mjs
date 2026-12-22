import { defineConfig, globalIgnores } from "eslint/config";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    files: ["**/*.{jsx,tsx}"],
    rules: {
      // Quotes and apostrophes are fine in page text. A stray > or } is already a parsing error.
      "react/no-unescaped-entities": "off",
    },
  },
  // On top of what eslint-config-next already ignores (.next, out, build, next-env.d.ts).
  // Both are local only: .claude holds full copies of this repo, wip holds unpublished drafts.
  globalIgnores([".claude/**", "wip/**"]),
]);
