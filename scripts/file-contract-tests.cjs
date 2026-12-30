#!/usr/bin/env node
"use strict";

const { execFileSync, spawnSync } = require("node:child_process");
const fs = require("node:fs");

// Jest's import graph cannot see filesystem reads. Keep these dependencies
// explicit, including scanned directories and non-JavaScript inputs. Existing
// deployment/agent-file contract lanes continue to own their selected suites.
const CONTRACTS = [
  {
    test: "__tests__/i18n/uiCopy.test.ts",
    inputs: [/^scripts\/translations\//u],
  },
  {
    test: "__tests__/i18n/translationPin.test.ts",
    inputs: [/^i18n\//u, /^scripts\/translations\//u],
  },
  {
    test: "__tests__/components/user/identity-page/identityPageWords.test.ts",
    inputs: [
      /^i18n\/messages\/(?:chainIdentity|identityPage)\.en-US\.json$/u,
      /^components\/user\/identity-page\//u,
    ],
  },
  {
    test: "__tests__/ops/cloudfrontPageCacheContract.test.ts",
    inputs: [
      /^(?:app|components|config|contexts|helpers|hooks|lib|services|utils)\/.*\.tsx?$/u,
      /^(?:proxy|instrumentation)\.ts$/u,
      /^ops\/cloudfront\/frontend-html\/.*\.json$/u,
      /^ops\/docs\/developer\/cloudfront-page-cache\.md$/u,
    ],
  },
  {
    test: "__tests__/i18n/messageNamespaces.test.ts",
    inputs: [
      /^(?:abis|app|components|config|constants|contexts|entities|errors|helpers|hooks|i18n|lib|services|shared|types|utils|wagmiConfig)\/.*\.tsx?$/u,
      /^i18n\/.*\.json$/u,
    ],
  },
  {
    test: "__tests__/lib/proxy/publicPaths.test.ts",
    inputs: [
      /^(?:public|app)\//u,
      /^lib\/proxy\/publicPaths\.ts$/u,
      /^components\/version-update\/versionReloadImage\.ts$/u,
    ],
  },
  {
    test: "__tests__/scripts/collect-browser-ci.test.ts",
    inputs: [/^\.github\/workflows\/app-pr-ci\.yml$/u],
  },
  {
    test: "__tests__/lib/ethereum/serverPublicClient.test.ts",
    inputs: [
      /^(?:app|components|config|contexts|helpers|hooks|lib|services|utils|store|wagmiConfig)\/.*\.tsx?$/u,
    ],
  },
  {
    test: "__tests__/scripts/device-farm-runner.test.ts",
    inputs: [/^tests\/device-farm\//u],
  },
  {
    test: "__tests__/scripts/device-farm-workflow.test.ts",
    inputs: [/^\.github\/workflows\/device-farm-qa\.yml$/u],
  },
  {
    test: "__tests__/scripts/mobile-lab-workflow.test.ts",
    inputs: [/^\.github\/workflows\/mobile-lab\.yml$/u],
  },
  {
    test: "__tests__/scripts/production-canary-workflow.test.ts",
    inputs: [/^\.github\/workflows\/production-e2e\.yml$/u],
  },
  {
    test: "__tests__/contracts/hover-revealed-controls.test.ts",
    inputs: [/^(?:app|components)\/.*\.tsx$/u, /^tailwind\.config\./u],
  },
  {
    test: "__tests__/contracts/keyboard-focus-indicators.test.ts",
    inputs: [
      /^(?:app|components)\/.*\.tsx?$/u,
      /^tailwind\.config\./u,
      /^__tests__\/contracts\/support\/keyboardFocusIndicators\.ts$/u,
    ],
  },
  {
    test: "__tests__/contracts/api-endpoint-boundary.test.ts",
    inputs: [
      /^(?:app|components|contexts|entities|helpers|hooks|lib|services|utils|wagmiConfig)\/.*\.[cm]?[jt]sx?$/u,
      /^standalone\/standalone-memes-mint\/src\/(?:app|components)\/.*\.[cm]?[jt]sx?$/u,
      /^(?:proxy|instrumentation|instrumentation-client)\.ts$/u,
    ],
  },
  {
    test: "__tests__/styles/link-focus-visibility.test.ts",
    inputs: [/^styles\/globals\.css$/u],
  },
  {
    test: "__tests__/scripts/changed-file-gates.test.ts",
    inputs: [
      /^package\.json$/u,
      /^scripts\/(?:require-6529-command|changed-file-gates)\.cjs$/u,
    ],
  },
  {
    test: "__tests__/contracts/waves-multi-competition-phase-1.test.ts",
    inputs: [
      /^(?:app|components|contexts|helpers|hooks|lib|services|utils)\/.*\.[cm]?[jt]sx?$/u,
      /^openapi\.yaml$/u,
      /^generated\/models\//u,
      /^ops\/roadmap\/waves-multi-competition\/phase-0\/baseline\//u,
    ],
  },
  {
    test: "__tests__/scripts/deployment-e2e-workflows.test.ts",
    inputs: [/^\.github\/workflows\/(?:staging-e2e|production-e2e)\.yml$/u],
  },
  {
    test: "__tests__/scripts/coverage-floor.test.ts",
    inputs: [
      /^\.github\/workflows\/coverage-floor\.yml$/u,
      /^scripts\/coverage-floor(?:-baseline)?\.(?:cjs|json)$/u,
    ],
  },
  {
    test: "__tests__/scripts/perf-budget.test.ts",
    inputs: [/^scripts\/perf-budget\.json$/u],
  },
  {
    test: "__tests__/scripts/dependency-governance-workflow.test.ts",
    inputs: [/^\.github\/workflows\/dependency-governance\.yml$/u],
  },
  {
    test: "__tests__/scripts/runner-benchmark-workflow.test.ts",
    inputs: [/^\.github\/workflows\/runner-benchmark(?:-candidate)?\.yml$/u],
  },
  {
    test: "__tests__/playwright/chromiumSandbox.test.ts",
    inputs: [/^tests\/.*\.[cm]?[jt]sx?$/u, /^playwright\.config\.ts$/u],
  },
  {
    // The validator's cloud startup script: its SHA-256 is pinned, and a
    // published script never changes.
    test: "__tests__/lib/validator-page/cloudInit.test.ts",
    inputs: [/^public\/validator\/[^/]+\.sh$/u],
  },
];

const SELECTION_INPUTS = new Set([
  "scripts/file-contract-tests.cjs",
  "__tests__/scripts/file-contract-tests.test.ts",
  ".github/workflows/app-pr-ci.yml",
  "package.json",
  "pnpm-lock.yaml",
  "jest.config.js",
  "jest.setup.js",
  "tsconfig.jest.json",
]);

function selectFileContractTests(changedFiles) {
  const files = changedFiles.map((file) => file.replaceAll("\\", "/"));
  const selectAll = files.some((file) => SELECTION_INPUTS.has(file));
  const selected = CONTRACTS.filter(
    ({ test, inputs }) =>
      selectAll ||
      files.some(
        (file) => file === test || inputs.some((pattern) => pattern.test(file))
      )
  ).map(({ test }) => test);
  if (selectAll) selected.push("__tests__/scripts/file-contract-tests.test.ts");
  return selected;
}

function changedFilesSince(baseSha, cwd = process.cwd()) {
  if (!/^[a-f0-9]{40}$/u.test(baseSha)) {
    throw new Error("Expected an exact base commit SHA.");
  }
  // Include deleted paths and both sides of renames: removing or moving an
  // input can break a filesystem contract just as editing it can.
  return execFileSync(
    "git",
    ["diff", "--name-only", "--no-renames", "-z", `${baseSha}...HEAD`, "--"],
    { cwd, encoding: "utf8" }
  )
    .split("\0")
    .filter(Boolean);
}

function runFileContractTests(files, run = spawnSync) {
  const tests = selectFileContractTests(files);
  if (tests.length === 0) {
    console.log("No filesystem contract inputs changed.");
    return 0;
  }
  for (const test of tests) {
    if (!fs.existsSync(test)) {
      throw new Error(`Selected filesystem contract test is missing: ${test}`);
    }
  }
  console.log(`Filesystem contract tests:\n${tests.join("\n")}`);
  const result = run(
    "./bin/6529",
    [
      "run",
      "test:no-coverage",
      "--ci",
      "--runInBand",
      "--runTestsByPath",
      ...tests,
    ],
    { stdio: "inherit", env: { ...process.env, NODE_ENV: "test" } }
  );
  if (result.error) throw result.error;
  return result.status ?? 1;
}

if (require.main === module) {
  try {
    const [flag, baseSha, ...extra] = process.argv.slice(2);
    if (flag !== "--changed-from" || !baseSha || extra.length > 0) {
      throw new Error(
        "Usage: file-contract-tests.cjs --changed-from <base SHA>"
      );
    }
    const files = changedFilesSince(baseSha);
    require("./translations/check-ui-copy.cjs").checkUiCopy(baseSha, files);
    process.exitCode = runFileContractTests(files);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

module.exports = {
  selectFileContractTests,
  changedFilesSince,
  runFileContractTests,
};
