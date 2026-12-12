import { defineConfig, globalIgnores } from "eslint/config";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import eslintConfigPrettier from "eslint-config-prettier";
import unusedImports from "eslint-plugin-unused-imports";
import reactHooks from "eslint-plugin-react-hooks";
import reactYouMightNotNeedAnEffect from "eslint-plugin-react-you-might-not-need-an-effect";
import tseslint from "typescript-eslint";
import importPlugin from "eslint-plugin-import";
import sonarjs from "eslint-plugin-sonarjs";
import security from "eslint-plugin-security";
import promise from "eslint-plugin-promise";
import tailwindcss from "eslint-plugin-tailwindcss";
import path from "node:path";
import { fileURLToPath } from "node:url";

// React Compiler plugin is optional; keep linting resilient if dependency is missing.
let reactCompilerPlugin;
try {
  ({ default: reactCompilerPlugin } =
    await import("eslint-plugin-react-compiler"));
} catch (error) {
  if (!error || typeof error !== "object") {
    throw error;
  }

  const moduleNotFound =
    "code" in error && error.code === "ERR_MODULE_NOT_FOUND";
  if (!moduleNotFound) {
    throw error;
  }
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const nextCoreWebVitalsPlugins =
  nextCoreWebVitals.find((config) => config.plugins)?.plugins ?? {};
const nextReactPlugin = nextCoreWebVitalsPlugins.react;

if (!nextReactPlugin) {
  throw new Error(
    "eslint-config-next/core-web-vitals did not expose the react plugin; react rule overrides would be inert."
  );
}

const deepFreezeRuleConfig = (value, seen = new WeakSet()) => {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) {
    return value;
  }

  if (seen.has(value)) {
    return value;
  }
  seen.add(value);

  if (Array.isArray(value)) {
    for (const nestedValue of value) {
      deepFreezeRuleConfig(nestedValue, seen);
    }
    return Object.freeze(value);
  }

  if (Object.getPrototypeOf(value) === Object.prototype) {
    for (const nestedValue of Object.values(value)) {
      deepFreezeRuleConfig(nestedValue, seen);
    }
  }

  return Object.freeze(value);
};

// =============================================================================
// PLUGINS
// =============================================================================
// React is included via eslint-config-next, but flat config rule overrides need
// the plugin registered in the same config object.
export const basePlugins = Object.freeze({
  "unused-imports": unusedImports,
  "react-hooks": reactHooks,
  "react-you-might-not-need-an-effect": reactYouMightNotNeedAnEffect,
  "@typescript-eslint": tseslint.plugin,
  react: nextReactPlugin,
  import: importPlugin,
  sonarjs: sonarjs,
  security: security,
  promise: promise,
  tailwindcss: tailwindcss,
});

// =============================================================================
// RULES
// =============================================================================
export const baseRules = deepFreezeRuleConfig({
  // -------------------------------------------------------------------------
  // Next.js Rules - Production Grade
  // -------------------------------------------------------------------------
  // Performance & Core Web Vitals
  "@next/next/no-img-element": "off",
  "@next/next/no-html-link-for-pages": "off",
  "@next/next/no-css-tags": "off",
  "@next/next/no-sync-scripts": "error",

  // Google Fonts
  "@next/next/google-font-display": "error",
  "@next/next/google-font-preconnect": "error",
  "@next/next/no-page-custom-font": "error",

  // Scripts & Head
  "@next/next/no-head-element": "error",
  "@next/next/next-script-for-ga": "error",
  "@next/next/inline-script-id": "error",
  "@next/next/no-before-interactive-script-outside-document": "error",
  "@next/next/no-script-component-in-head": "error",

  // Document & Structure
  "@next/next/no-document-import-in-page": "error",
  "@next/next/no-head-import-in-document": "error",
  "@next/next/no-duplicate-head": "error",
  "@next/next/no-title-in-document-head": "error",
  "@next/next/no-styled-jsx-in-document": "error",

  // Code Quality
  "@next/next/no-typos": "error",
  "@next/next/no-assign-module-variable": "error",
  "@next/next/no-unwanted-polyfillio": "error",
  "@next/next/no-async-client-component": "error",

  // -------------------------------------------------------------------------
  // React Rules - handled by eslint-config-next
  // Next.js includes react plugin with sensible defaults
  // Custom overrides not possible due to ESLint flat config plugin scoping
  // -------------------------------------------------------------------------

  "react/no-unescaped-entities": "off",

  // -------------------------------------------------------------------------
  // TypeScript - Production Grade
  // -------------------------------------------------------------------------
  // Safety - Prevent unsafe operations
  "@typescript-eslint/no-explicit-any": "off",
  "@typescript-eslint/no-unsafe-assignment": "off",
  "@typescript-eslint/no-unsafe-call": "off",
  "@typescript-eslint/no-unsafe-member-access": "off",
  "@typescript-eslint/no-unsafe-return": "off",
  "@typescript-eslint/no-unsafe-argument": "off",

  // Async - Catch promise mistakes
  "@typescript-eslint/no-floating-promises": "off",
  "@typescript-eslint/no-misused-promises": [
    "off",
    {
      checksVoidReturn: { attributes: false }, // Allow async onClick handlers
    },
  ],
  "@typescript-eslint/await-thenable": "off",
  "@typescript-eslint/require-await": "off",
  "@typescript-eslint/no-redundant-type-constituents": "off",

  // Type safety
  "@typescript-eslint/strict-boolean-expressions": [
    "off",
    {
      allowString: true,
      allowNumber: true,
      allowNullableObject: true,
      allowNullableBoolean: true,
      allowNullableString: true,
      allowNullableNumber: false,
      allowAny: false,
    },
  ],
  "@typescript-eslint/no-unnecessary-condition": "off",
  "@typescript-eslint/no-unnecessary-type-assertion": "off",

  // Best practices
  "@typescript-eslint/prefer-nullish-coalescing": "off",
  "@typescript-eslint/prefer-optional-chain": "off",
  "@typescript-eslint/no-unused-vars": "off", // Handled by unused-imports
  "@typescript-eslint/prefer-as-const": "error",
  "@typescript-eslint/no-unnecessary-type-parameters": "off",

  // Consistency
  "@typescript-eslint/consistent-type-imports": [
    "off",
    {
      prefer: "type-imports",
      fixStyle: "separate-type-imports",
    },
  ],
  "@typescript-eslint/consistent-type-exports": [
    "error",
    {
      fixMixedExportsWithInlineTypeSpecifier: true,
    },
  ],
  "@typescript-eslint/no-import-type-side-effects": "off",

  // Prevent common mistakes
  "@typescript-eslint/no-array-delete": "error",
  "@typescript-eslint/no-duplicate-enum-values": "error",
  "@typescript-eslint/no-duplicate-type-constituents": "off",
  "@typescript-eslint/no-for-in-array": "error",
  "@typescript-eslint/no-mixed-enums": "error",
  "@typescript-eslint/restrict-plus-operands": "error",
  "@typescript-eslint/restrict-template-expressions": [
    "off",
    {
      allowNumber: true,
      allowBoolean: true,
      allowNullish: false,
    },
  ],
  "@typescript-eslint/use-unknown-in-catch-callback-variable": "off",
  "@typescript-eslint/no-shadow": "off",
  "@typescript-eslint/only-throw-error": "error",
  "@typescript-eslint/switch-exhaustiveness-check": "off",
  "@typescript-eslint/unbound-method": "off",
  "@typescript-eslint/no-base-to-string": "error",
  "@typescript-eslint/no-confusing-void-expression": "off",
  "@typescript-eslint/no-unsafe-enum-comparison": "off",
  "@typescript-eslint/no-deprecated": "off",

  // Disable base rules that TypeScript handles
  "require-await": "off", // Using @typescript-eslint/require-await instead

  // -------------------------------------------------------------------------
  // React Hooks Rules - Production Grade
  // -------------------------------------------------------------------------
  "react-hooks/rules-of-hooks": "off",
  "react-hooks/exhaustive-deps": "off",
  "react-hooks/preserve-manual-memoization": "off",
  "react-hooks/error-boundaries": "off",
  "react-hooks/set-state-in-effect": "off",
  "react-hooks/use-memo": "off", // Too noisy, React Compiler handles this
  "react-hooks/refs": "off",
  "react-hooks/immutability": "off",
  "react-hooks/purity": "off",
  "react-hooks/set-state-in-render": "error",
  "react-hooks/globals": "error",
  "react-hooks/static-components": "error",
  "react-hooks/incompatible-library": "error",
  "react-hooks/gating": "error",

  // -------------------------------------------------------------------------
  // Unused Imports - Production Grade
  // -------------------------------------------------------------------------
  "unused-imports/no-unused-imports": "error",
  "unused-imports/no-unused-vars": [
    "error",
    {
      vars: "all",
      varsIgnorePattern: "^_",
      args: "after-used",
      argsIgnorePattern: "^_",
      ignoreRestSiblings: true, // Allow const { used, ...rest } = obj
      destructuredArrayIgnorePattern: "^_",
    },
  ],

  // -------------------------------------------------------------------------
  // Import Plugin - Production Grade
  // -------------------------------------------------------------------------
  // Safety
  "import/no-cycle": ["off", { maxDepth: 3 }],
  "import/no-duplicates": "off",
  "import/no-self-import": "error",
  "import/no-relative-packages": "error", // No imports from packages via relative path
  "import/no-mutable-exports": "error",
  "import/no-extraneous-dependencies": [
    "error",
    {
      devDependencies: [
        "**/*.test.{ts,tsx}",
        "**/*.spec.{ts,tsx}",
        "**/tests/**",
        "**/__tests__/**",
        "**/e2e/**",
        "**/*.config.{js,ts,mjs}",
        "**/scripts/**",
      ],
    },
  ],

  // Organization
  "import/first": "off",
  "import/no-useless-path-segments": ["off", { noUselessIndex: true }],

  // Removed styling systems - Bootstrap was fully migrated to Tailwind
  // (2026-07, repo-health campaign). The debt-ratchet bootstrap_imports
  // metric is the CI backstop; this rule is the fast in-editor feedback.
  // See ops/standards/frontend-design-ui-ux.md.
  "no-restricted-imports": [
    "error",
    {
      paths: [
        {
          name: "bootstrap",
          message:
            "Bootstrap was removed from this repo (2026-07). Style with Tailwind (tw-*) per ops/standards/frontend-design-ui-ux.md.",
        },
        {
          name: "react-bootstrap",
          message:
            "react-bootstrap was removed from this repo (2026-07). Use @headlessui/react, native <dialog>, and Tailwind (tw-*) patterns instead.",
        },
      ],
      patterns: [
        {
          group: ["bootstrap/*", "react-bootstrap/*"],
          message:
            "Bootstrap is banned; style with Tailwind (tw-*). See ops/standards/frontend-design-ui-ux.md.",
        },
        // The wallet opens only for a draft checkedDraft.ts checked and
        // marked (lib/chain-transactions/checkedRegistry.ts).
        {
          regex: "(^|/)checkedRegistry$",
          importNames: ["markChecked"],
          message:
            "Only lib/chain-transactions/checkedDraft.ts marks a draft checked.",
        },
      ],
    },
  ],

  // -------------------------------------------------------------------------
  // Accessibility (jsx-a11y) - handled by eslint-config-next
  // Next.js includes jsx-a11y with sensible defaults
  // -------------------------------------------------------------------------

  // -------------------------------------------------------------------------
  // SonarJS - Production Grade
  // -------------------------------------------------------------------------
  // Complexity
  "sonarjs/cognitive-complexity": ["off", 15],
  "sonarjs/no-nested-switch": "error",
  "sonarjs/no-nested-template-literals": "error",
  "sonarjs/no-nested-conditional": "off",

  // Code Smells
  "sonarjs/no-duplicate-string": ["off", { threshold: 4 }],
  "sonarjs/no-identical-functions": "error",
  "sonarjs/no-identical-expressions": "error",
  "sonarjs/no-collapsible-if": "off",
  "sonarjs/no-redundant-boolean": "error",
  "sonarjs/no-redundant-jump": "off",
  "sonarjs/no-inverted-boolean-check": "error",
  "sonarjs/no-gratuitous-expressions": "error",

  // Bug Detection
  "sonarjs/no-collection-size-mischeck": "error",
  "sonarjs/no-unused-collection": "error",
  "sonarjs/no-use-of-empty-return-value": "error",
  "sonarjs/no-element-overwrite": "error",
  "sonarjs/no-empty-collection": "error",
  "sonarjs/no-extra-arguments": "error",
  "sonarjs/no-all-duplicated-branches": "error",
  "sonarjs/no-duplicated-branches": "error",
  "sonarjs/no-same-line-conditional": "error",
  "sonarjs/no-ignored-return": "off",
  "sonarjs/no-identical-conditions": "error",

  // Maintainability
  "sonarjs/prefer-immediate-return": "off",
  "sonarjs/prefer-single-boolean-return": "off",
  "sonarjs/prefer-object-literal": "error",
  "sonarjs/prefer-while": "error",

  // -------------------------------------------------------------------------
  // Security - Production Grade
  // -------------------------------------------------------------------------
  // Critical - These can lead to RCE or major vulnerabilities
  "security/detect-eval-with-expression": "error",
  "security/detect-child-process": "error",
  "security/detect-non-literal-fs-filename": "error",
  "security/detect-non-literal-require": "error",

  // Injection vulnerabilities
  "security/detect-non-literal-regexp": "off",
  "security/detect-unsafe-regex": "off",

  // Buffer & crypto
  "security/detect-buffer-noassert": "error",
  "security/detect-pseudoRandomBytes": "error",
  "security/detect-possible-timing-attacks": "error",

  // Web security
  "security/detect-no-csrf-before-method-override": "error",
  "security/detect-bidi-characters": "error",

  // -------------------------------------------------------------------------
  // Promise - Production Grade
  // -------------------------------------------------------------------------
  // Error handling
  "promise/catch-or-return": ["off", { allowFinally: true }],
  "promise/always-return": ["error", { ignoreLastCallback: true }],
  "promise/no-return-in-finally": "error",

  // Anti-patterns
  "promise/no-return-wrap": "error",
  "promise/no-nesting": "off",
  "promise/no-promise-in-callback": "error",
  "promise/no-callback-in-promise": "error",
  "promise/no-new-statics": "error",
  "promise/no-multiple-resolved": "error",

  // Best practices
  "promise/param-names": "error",
  "promise/valid-params": "error",
  "promise/prefer-await-to-callbacks": "off",

  // -------------------------------------------------------------------------
  // Tailwind CSS - Production Grade
  // -------------------------------------------------------------------------
  "tailwindcss/classnames-order": "off", // Handled by prettier-plugin-tailwindcss
  "tailwindcss/enforces-negative-arbitrary-values": "error", // Use -top-[5px] not top-[-5px]
  "tailwindcss/enforces-shorthand": "off",
  "tailwindcss/no-arbitrary-value": "off", // Allow arbitrary values like w-[123px]
  "tailwindcss/no-custom-classname": "off", // enabling tracked in issue #3053
  "tailwindcss/no-contradicting-classname": "off",
  "tailwindcss/no-unnecessary-arbitrary-value": "off",

  // -------------------------------------------------------------------------
  // General Code Quality - Production Grade
  // -------------------------------------------------------------------------
  // Console & debugging
  "no-console": ["error", { allow: ["warn", "error"] }],
  "no-debugger": "error",
  "no-alert": "off",

  // Best practices
  eqeqeq: ["off", "always"],
  "no-else-return": ["off", { allowElseIf: false }],
  "no-lonely-if": "error",
  "no-param-reassign": ["off", { props: false }],
  "no-return-assign": "error",
  "no-sequences": "error",
  "no-useless-return": "off",
  // "require-await" is off - using @typescript-eslint/require-await instead

  // Variables
  "prefer-const": "off",
  "no-var": "error",
  "no-unused-expressions": [
    "error",
    { allowShortCircuit: true, allowTernary: true },
  ],
  "no-shadow": "off", // Handled by @typescript-eslint

  // Ternary & conditionals
  "no-nested-ternary": "off",
  "no-unneeded-ternary": "error",

  // Modern JS
  "prefer-arrow-callback": "off",
  "prefer-rest-params": "error",
  "prefer-spread": "error",

  // Complexity limits
  "max-depth": ["off", 4],
  "max-lines": ["off", { max: 750, skipBlankLines: true, skipComments: true }],
  "max-lines-per-function": [
    "off",
    { max: 150, skipBlankLines: true, skipComments: true },
  ],
  "max-params": ["off", 5],

  // Arrays
  "array-callback-return": ["off", { allowImplicit: true }],
  "no-array-constructor": "error",
});

export const baseGlobalIgnores = Object.freeze([
  "**/node_modules",
  "**/.next",
  "**/.next-playwright-*",
  "**/.deployment-artifact/**",
  "**/dist",
  "**/out",
  "**/public",
  "**/coverage",
  "**/generated",
  // A copy of @6529-collections/provenance-core, linted in its own repository and
  // replaced by the npm package once published (see lib/provenance-core/README.md).
  "lib/provenance-core/**",
  // Rust crate for the MLS WebAssembly module (cargo target dir, bench tool).
  "native/**",
  // Bundled from config/env.schema.ts by scripts/build-env-schema.cjs.
  "config/env.schema.runtime.cjs",
  // Expand test lint coverage one subtree at a time; keep directory traversal
  // enabled so the selected runtime tests can be reached.
  "**/__tests__/**/*",
  "!**/__tests__/**/",
  "!**/__tests__/lib/profile-cms/runtime/**",
  "**/tests/**",
  "**/__mocks__/**",
  "**/e2e/**",
  "**/test-results/**",
  "*.js",
  "*.mjs",
  "*.ts",
  "*.tsx",
  "scripts/**",
  "stubs/**",
  "standalone/standalone-memes-mint/src/next.config.ts",
  "standalone/standalone-memes-mint/src/postcss.config.js",
  "standalone/standalone-memes-mint/src/tailwind.config.cjs",
  "standalone/standalone-memes-mint/src/.next-static-export/**",
  "**/.next-static-export/**",
  ".claude/**",
  ".codex/**",
  ".deepsec/**",
  "standalone/api-docs/**",
]);

export const typeCheckedFileIgnores = Object.freeze([
  "scripts/**",
  "**/next.config.*",
  "**/.next-static-export/**",
  "__tests__/config/env.base-endpoint.test.ts",
  "**/playwright.config.ts",
  "tests/**",
]);

// =============================================================================
// EXPORT CONFIG
// =============================================================================
export const createEslintConfig = ({
  rulesOverride = {},
  extraPlugins = {},
  additionalConfigs = [],
  globalIgnorePatterns = baseGlobalIgnores,
  reactCompilerRule = "off",
} = {}) => {
  const plugins = { ...basePlugins, ...extraPlugins };
  if (reactCompilerPlugin) {
    plugins["react-compiler"] = reactCompilerPlugin;
  }

  const rules = { ...baseRules, ...rulesOverride };
  if (reactCompilerPlugin) {
    rules["react-compiler/react-compiler"] = reactCompilerRule;
  }

  return defineConfig([
    // Global ignores
    globalIgnores([...globalIgnorePatterns]),

    // Base config with Next.js rules
    {
      extends: [...nextCoreWebVitals],
      plugins,
      rules,
      settings: {
        "import/resolver": {
          typescript: {
            alwaysTryTypes: true,
            project: `${__dirname}/tsconfig.json`,
          },
          node: true,
        },
        tailwindcss: {
          config: `${__dirname}/tailwind.config.js`,
          callees: ["classnames", "clsx", "cn", "cva"],
        },
      },
    },

    // Build/export/publish scripts legitimately use computed paths and stdout logging.
    {
      files: [
        "ops/scripts/publish-delegation-docs-content.mjs",
        "ops/scripts/sync-provenance-core.mjs",
        "ops/workstreams/**/scripts/**/*.{js,cjs,mjs}",
        "standalone/standalone-memes-mint/scripts/**/*.{js,cjs,mjs}",
      ],
      rules: {
        "security/detect-non-literal-fs-filename": "off",
        "no-console": "off",
      },
    },

    // Non-TypeScript files should not run type-aware @typescript-eslint rules.
    {
      files: ["**/*.{js,cjs,mjs}"],
      extends: [tseslint.configs.disableTypeChecked],
      rules: {
        // This rule requests parser services when eslint-config-next owns the
        // JavaScript parser, so keep it scoped to the typed-file config.
        "@typescript-eslint/consistent-type-imports": "off",
      },
    },

    // TypeScript-specific rules with type-checking
    {
      files: ["**/*.{ts,tsx}"],
      ignores: [...typeCheckedFileIgnores],
      languageOptions: {
        parser: tseslint.parser,
        parserOptions: {
          project: `${__dirname}/tsconfig.json`,
          tsconfigRootDir: __dirname,
        },
      },
      rules: {
        "no-restricted-syntax": [
          "error",
          {
            selector:
              "MemberExpression[object.name='process'][property.name='env']",
            message:
              "Accessing process.env is restricted. Use environment variables safely.",
          },
        ],
      },
    },

    // Wave, message and decision times render in the viewer's display time
    // zone (Preferences > Time Zone, wave header switch). A zone-less date
    // format there would show the device zone in screenshots, so require the
    // display-zone helpers. Repeats the process.env rule, because a later
    // no-restricted-syntax entry replaces the earlier one for these files.
    {
      files: [
        "components/waves/**/*.{ts,tsx}",
        "components/brain/**/*.{ts,tsx}",
        "components/e2ee/**/*.{ts,tsx}",
        "components/display-time-zone/**/*.{ts,tsx}",
        "helpers/waves/**/*.{ts,tsx}",
      ],
      ignores: [
        ...typeCheckedFileIgnores,
        // Wave authors set decision dates in their own zone while creating.
        "components/waves/create-wave/**",
      ],
      rules: {
        "no-restricted-syntax": [
          "error",
          {
            selector:
              "MemberExpression[object.name='process'][property.name='env']",
            message:
              "Accessing process.env is restricted. Use environment variables safely.",
          },
          {
            selector:
              "CallExpression[callee.property.name=/^toLocale(Date|Time)String$/]",
            message:
              "Format wave times with the display time zone: use withDisplayTimeZone/withDisplayTimeZoneDate (lib/display-time-zone) with Intl or i18n/format helpers.",
          },
          {
            selector:
              "NewExpression[callee.object.name='Intl'][callee.property.name='DateTimeFormat']:not(:has(CallExpression[callee.name=/^withDisplayTimeZone/])):not(:has(Property[key.name='timeZone']))",
            message:
              "Intl.DateTimeFormat in wave code needs the display time zone: wrap its options in withDisplayTimeZone/withDisplayTimeZoneDate, or set an explicit timeZone.",
          },
        ],
      },
    },

    // These existing adapters form the raw environment boundary. Keep them
    // type-checked, and keep the env-access restriction on other config files.
    {
      files: [
        "config/alchemyEnv.ts",
        "config/assets.ts",
        "config/env.ts",
        "config/env.browser.ts",
        "config/ethereumRpcEnv.ts",
        "config/museumPublicationEnv.server.ts",
        "config/nextConfig.ts",
        "config/nextPhase.ts",
        "config/reviewbotUsageEnv.ts",
        "config/runtimeConfig.ts",
        "config/serverEnv.ts",
        "config/version.ts",
      ],
      rules: {
        "no-restricted-syntax": "off",
      },
    },

    // The one module that marks a draft checked. It renders nothing, and the
    // bootstrap_imports metric still covers it.
    {
      files: ["lib/chain-transactions/checkedDraft.ts"],
      rules: {
        "no-restricted-imports": "off",
      },
    },

    ...additionalConfigs,

    // Prettier - MUST be last to override formatting rules
    eslintConfigPrettier,
  ]);
};

export default createEslintConfig();
