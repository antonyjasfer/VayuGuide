import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";
import sonarjs from "eslint-plugin-sonarjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

/** Maintainability budget for application code (tests are exempt from size/complexity limits). */
const QUALITY = "error";

const eslintConfig = [
  {
    ignores: [".next/**", "node_modules/**", "coverage/**", "next-env.d.ts", ".superpowers/**"],
  },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/ban-ts-comment": "error",
      "no-restricted-syntax": [
        "error",
        {
          selector: "TSAsExpression > TSTypeReference[typeName.name='Error']",
          message: "Narrow errors with instanceof instead of casting.",
        },
      ],
      eqeqeq: ["error", "always"],
      "prefer-const": "error",
      "no-console": "error",
      "jsx-a11y/anchor-is-valid": "error",
      "jsx-a11y/label-has-associated-control": "error",
      "jsx-a11y/no-redundant-roles": "error",
    },
  },
];

// The structured logger is the single place allowed to write to the console.
eslintConfig.push({ files: ["src/lib/log.ts"], rules: { "no-console": "off" } });

eslintConfig.push({
  files: ["src/**/*.{ts,tsx}"],
  plugins: { sonarjs },
  rules: {
    complexity: [QUALITY, 10],
    "max-depth": [QUALITY, 3],
    "max-lines-per-function": [QUALITY, { max: 50, skipBlankLines: true, skipComments: true }],
    "sonarjs/cognitive-complexity": [QUALITY, 15],
    "sonarjs/no-nested-conditional": QUALITY,
    "sonarjs/no-identical-functions": QUALITY,
    "sonarjs/no-collapsible-if": QUALITY,
    "sonarjs/prefer-immediate-return": QUALITY,
    "@typescript-eslint/explicit-module-boundary-types": QUALITY,
    "import/order": [
      QUALITY,
      {
        groups: ["builtin", "external", "internal", ["parent", "sibling", "index"], "type"],
        pathGroups: [{ pattern: "@/**", group: "internal" }],
        "newlines-between": "never",
        alphabetize: { order: "asc", caseInsensitive: true },
      },
    ],
  },
});

export default eslintConfig;
