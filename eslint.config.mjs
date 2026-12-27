import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

/** Which folders a folder may not use. The rules in src/core run in the browser, on the server and in tests. */
const keepOut = (files, folders, message) => ({
  files,
  ignores: ["**/*.test.ts", "**/*.test.tsx"],
  rules: { "no-restricted-imports": ["error", { patterns: [{ group: folders, message }] }] },
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
    ],
  },
  keepOut(["src/core/**"], ["@/server/**", "@/client/**", "@/components/**", "@/app/**", "@/site/**", "@/testing/**", "react", "next/**"], "The core only knows the data and the texts."),
  keepOut(["src/server/**"], ["@/client/**", "@/components/**", "@/app/**", "@/site/**", "@/testing/**"], "The server doesn't use the screens."),
  keepOut(["src/site/**"], ["@/client/**", "@/components/**", "@/server/**", "@/testing/**"], "The website stays small: no code of the app."),
];

export default eslintConfig;
