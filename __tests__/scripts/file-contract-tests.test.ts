import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import YAML from "yaml";

const { selectFileContractTests, changedFilesSince, runFileContractTests } =
  require("../../scripts/file-contract-tests.cjs") as {
    selectFileContractTests: (files: string[]) => string[];
    changedFilesSince: (base: string, cwd?: string) => string[];
    runFileContractTests: (files: string[], run: jest.Mock) => number;
  };

const HOVER = "__tests__/contracts/hover-revealed-controls.test.ts";
const WAVES = "__tests__/contracts/waves-multi-competition-phase-1.test.ts";
const FOCUS = "__tests__/contracts/keyboard-focus-indicators.test.ts";
const COVERAGE = "__tests__/scripts/coverage-floor.test.ts";
const API_ENDPOINTS = "__tests__/contracts/api-endpoint-boundary.test.ts";

const PUBLIC_PATHS = "__tests__/lib/proxy/publicPaths.test.ts";
const SERVER_CLIENTS = "__tests__/lib/ethereum/serverPublicClient.test.ts";
const TRANSLATIONS = "__tests__/i18n/translationPin.test.ts";
const NAMESPACES = "__tests__/i18n/messageNamespaces.test.ts";
const IDENTITY_WORDS =
  "__tests__/components/user/identity-page/identityPageWords.test.ts";
const PAGE_CACHE = "__tests__/ops/cloudfrontPageCacheContract.test.ts";
const BROWSER_CI = "__tests__/scripts/collect-browser-ci.test.ts";
const DEVICE_RUNNER = "__tests__/scripts/device-farm-runner.test.ts";

describe("filesystem contract selection", () => {
  it.each([
    ["i18n/catalogs/sitewide/fr-FR.json", TRANSLATIONS],
    ["i18n/messages/en-GB.ts", TRANSLATIONS],
    ["scripts/translations/sync.cjs", TRANSLATIONS],
    ["scripts/translations/ui-copy.cjs", "__tests__/i18n/uiCopy.test.ts"],
    ["scripts/translations/check-ui-copy.cjs", "__tests__/i18n/uiCopy.test.ts"],
    ["app/api/og-metadata/nfts/[contract]/[id]/route.ts", PAGE_CACHE],
    ["services/auth/wallet-auth-cookie.ts", PAGE_CACHE],
    ["proxy.ts", PAGE_CACHE],
    ["ops/cloudfront/frontend-html/cache-policy-html.json", PAGE_CACHE],
    ["ops/docs/developer/cloudfront-page-cache.md", PAGE_CACHE],
    ["components/example/Translated.tsx", NAMESPACES],
    ["i18n/messages/emma.en-US.json", NAMESPACES],
    ["i18n/namespaces/emma.ts", NAMESPACES],
    ["i18n/messages/chainIdentity.en-US.json", IDENTITY_WORDS],
    ["i18n/messages/identityPage.en-US.json", IDENTITY_WORDS],
    ["components/user/identity-page/CompletedIdentityView.tsx", IDENTITY_WORDS],
    ["config/nextConfig.ts", NAMESPACES],
    ["public/desktop-app-icons/next.png", PUBLIC_PATHS],
    ["public/photo.png", PUBLIC_PATHS],
    ["app/.well-known/example/route.ts", PUBLIC_PATHS],
    ["lib/proxy/publicPaths.ts", PUBLIC_PATHS],
    [".github/workflows/app-pr-ci.yml", BROWSER_CI],
    ["tests/device-farm/lib/device-suite.cjs", DEVICE_RUNNER],
    ["tests/device-farm/specs/web.smoke.spec.cjs", DEVICE_RUNNER],
    ["tests/device-farm/fixtures/legacy-browser-gate.json", DEVICE_RUNNER],
    ["lib/museum/onchain/registry.ts", SERVER_CLIENTS],
    ["lib/provenance-core/client.ts", SERVER_CLIENTS],
    ["components/example/Client.tsx", SERVER_CLIENTS],
    [
      "app/provenance/governance/_components/GovernanceConsole.tsx",
      SERVER_CLIENTS,
    ],
  ])("selects filesystem input %s for %s", (file, test) => {
    expect(selectFileContractTests([file])).toContain(test);
  });

  it.each([PAGE_CACHE, NAMESPACES, PUBLIC_PATHS, BROWSER_CI, SERVER_CLIENTS])(
    "selects a repaired contract when its own test changes: %s",
    (test) => {
      expect(selectFileContractTests([test])).toEqual([test]);
    }
  );

  it.each([
    "components/waves/drops/WaveDropActions.tsx",
    "app/example/page.tsx",
    "components\\example\\Control.tsx",
    "tailwind.config.ts",
    HOVER,
  ])("selects the hover audit for %s without relying on imports", (file) => {
    expect(selectFileContractTests([file])).toContain(HOVER);
  });

  it.each([
    "components/user/settings/UserSettingsUsername.tsx",
    "components/compact-menu/constants.ts",
    "app/join/page.utils.ts",
    "tailwind.config.ts",
    "__tests__/contracts/support/keyboardFocusIndicators.ts",
  ])("selects the keyboard focus indicator scan for %s", (file) => {
    expect(selectFileContractTests([file])).toContain(FOCUS);
  });

  it.each([
    "services/api/common-api.ts",
    "components/the-memes/MemePage.tsx",
    "app/api/og-metadata/drops/[id]/route.ts",
    "proxy.ts",
    "standalone/standalone-memes-mint/src/app/layout.tsx",
  ])("selects the API endpoint boundary scan for %s", (file) => {
    expect(selectFileContractTests([file])).toContain(API_ENDPOINTS);
  });

  it("selects the global focus style test for the stylesheet it reads", () => {
    expect(selectFileContractTests(["styles/globals.css"])).toEqual([
      "__tests__/styles/link-focus-visibility.test.ts",
    ]);
  });

  it.each([
    "openapi.yaml",
    "helpers/waves/example.ts",
    "generated/models/ApiWave.ts",
    "ops/roadmap/waves-multi-competition/phase-0/baseline/representative-fixtures.json",
  ])("selects the wave compatibility scan for %s", (file) => {
    expect(selectFileContractTests([file])).toContain(WAVES);
  });

  it.each([
    ["staging-e2e", "deployment-e2e-workflows"],
    ["coverage-floor", "coverage-floor"],
    ["dependency-governance", "dependency-governance-workflow"],
    ["runner-benchmark", "runner-benchmark-workflow"],
    ["runner-benchmark-candidate", "runner-benchmark-workflow"],
    ["device-farm-qa", "device-farm-workflow"],
    ["mobile-lab", "mobile-lab-workflow"],
  ])("selects the disk-reading suite for %s.yml", (workflow, test) => {
    expect(
      selectFileContractTests([`.github/workflows/${workflow}.yml`])
    ).toEqual([`__tests__/scripts/${test}.test.ts`]);
  });

  it("selects both daily canary and deployment workflow contracts", () => {
    expect(
      selectFileContractTests([".github/workflows/production-e2e.yml"]).sort()
    ).toEqual([
      "__tests__/scripts/deployment-e2e-workflows.test.ts",
      "__tests__/scripts/production-canary-workflow.test.ts",
    ]);
  });

  it("selects the startup script's hash pin when a script in public/validator changes", () => {
    expect(
      selectFileContractTests(["public/validator/cloud-init-v1.sh"])
    ).toEqual([PUBLIC_PATHS, "__tests__/lib/validator-page/cloudInit.test.ts"]);
    expect(
      selectFileContractTests(["public/validator/app-today.webp"])
    ).toEqual([PUBLIC_PATHS]);
  });

  it("selects the first-load budget contract when the budget file changes", () => {
    expect(selectFileContractTests(["scripts/perf-budget.json"])).toEqual([
      "__tests__/scripts/perf-budget.test.ts",
    ]);
  });

  it("selects baseline changes and deduplicates overlapping inputs", () => {
    expect(
      selectFileContractTests([
        "scripts/coverage-floor-baseline.json",
        ".github/workflows/coverage-floor.yml",
        COVERAGE,
        COVERAGE,
      ])
    ).toEqual([COVERAGE]);
  });

  it.each(["README.md", "components-old/Button.tsx"])(
    "does not expand unrelated changes into the full suite: %s",
    (file) => {
      expect(selectFileContractTests([file])).toEqual([]);
    }
  );

  it.each([
    "scripts/file-contract-tests.cjs",
    ".github/workflows/app-pr-ci.yml",
    "jest.config.js",
    "pnpm-lock.yaml",
  ])(
    "validates every registered contract when selection or the toolchain changes: %s",
    (file) => {
      const selected = selectFileContractTests([file]);
      expect(selected).toContain(HOVER);
      expect(selected).toContain(WAVES);
      expect(selected).toContain(FOCUS);
      expect(selected).toContain(COVERAGE);
      for (const test of [
        PAGE_CACHE,
        NAMESPACES,
        PUBLIC_PATHS,
        BROWSER_CI,
        SERVER_CLIENTS,
      ]) {
        expect(selected).toContain(test);
      }
      expect(selected).toContain(
        "__tests__/scripts/file-contract-tests.test.ts"
      );
      for (const test of selected) expect(fs.existsSync(test)).toBe(true);
    }
  );

  it("runs explicit paths through the wrapper and preserves Jest failures", () => {
    const run = jest.fn().mockReturnValue({ status: 1 });
    expect(runFileContractTests(["tailwind.config.ts"], run)).toBe(1);
    expect(run).toHaveBeenCalledWith(
      "./bin/6529",
      [
        "run",
        "test:no-coverage",
        "--ci",
        "--runInBand",
        "--runTestsByPath",
        HOVER,
        FOCUS,
      ],
      expect.objectContaining({
        stdio: "inherit",
        env: expect.objectContaining({ NODE_ENV: "test" }),
      })
    );
  });

  it("skips execution for unrelated files and fails on terminated runners", () => {
    const run = jest.fn().mockReturnValue({ status: null, signal: "SIGTERM" });
    expect(runFileContractTests(["README.md"], run)).toBe(0);
    expect(run).not.toHaveBeenCalled();
    expect(runFileContractTests([HOVER], run)).toBe(1);
  });

  it("propagates runner startup errors", () => {
    const run = jest.fn().mockReturnValue({ error: new Error("spawn failed") });
    expect(() => runFileContractTests([HOVER], run)).toThrow("spawn failed");
  });

  it("rejects a deleted selected suite before Jest can silently omit it", () => {
    const exists = jest.spyOn(fs, "existsSync").mockReturnValue(false);
    const run = jest.fn();
    try {
      expect(() => runFileContractTests([HOVER], run)).toThrow(
        `Selected filesystem contract test is missing: ${HOVER}`
      );
      expect(run).not.toHaveBeenCalled();
    } finally {
      exists.mockRestore();
    }
  });

  it("runs in the required quality lane independently of related-Jest selection", () => {
    const workflow = YAML.parse(
      fs.readFileSync(".github/workflows/app-pr-ci.yml", "utf8")
    );
    const steps = workflow.jobs["app-checks"].steps as Array<{
      name: string;
      if?: string;
      run?: string;
    }>;
    const step = steps.find(
      ({ name }) => name === "Verify filesystem contracts"
    );
    expect(step?.if).toBe("matrix.lane == 'quality'");
    expect(step?.run).toBe(
      './bin/6529 exec node scripts/file-contract-tests.cjs --changed-from "$BASE_SHA"'
    );
    expect(workflow.jobs["app-checks"].env.BASE_SHA).toBe(
      "${{ needs.plan.outputs.base_sha }}"
    );
    const checkout = steps.find(({ name }) => name === "Checkout code") as
      | { with?: Record<string, unknown> }
      | undefined;
    expect(checkout?.with?.["fetch-depth"]).toBe(0);
    expect(step).not.toHaveProperty("continue-on-error");
    if (!step) throw new Error("Missing filesystem contract step");
    expect(steps.indexOf(step)).toBeLessThan(
      steps.findIndex(
        ({ name }) => name === "Create exact PR merge-tree CI evidence"
      )
    );
  });
});

describe("changed filesystem contract inputs", () => {
  it("includes deleted inputs and both sides of renames in the PR diff", () => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "file-contract-inputs-"));
    const git = (...args: string[]) =>
      execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
    try {
      git("init", "--quiet");
      git("config", "user.name", "Contract Test");
      git("config", "user.email", "contract@example.invalid");
      git("config", "commit.gpgsign", "false");
      fs.mkdirSync(path.join(cwd, "components"));
      fs.mkdirSync(path.join(cwd, "app"));
      fs.writeFileSync(
        path.join(cwd, "components/Old.tsx"),
        "export default null;"
      );
      fs.writeFileSync(
        path.join(cwd, "tailwind.config.ts"),
        "export default {};"
      );
      git("add", ".");
      git("-c", "core.hooksPath=/dev/null", "commit", "--quiet", "-m", "Base");
      const base = git("rev-parse", "HEAD");
      fs.renameSync(
        path.join(cwd, "components/Old.tsx"),
        path.join(cwd, "app/New.tsx")
      );
      fs.unlinkSync(path.join(cwd, "tailwind.config.ts"));
      git("add", "-A");
      git(
        "-c",
        "core.hooksPath=/dev/null",
        "commit",
        "--quiet",
        "-m",
        "Move and delete"
      );
      expect(changedFilesSince(base, cwd).sort()).toEqual([
        "app/New.tsx",
        "components/Old.tsx",
        "tailwind.config.ts",
      ]);
    } finally {
      fs.rmSync(cwd, { recursive: true, force: true });
    }
  });

  it.each(["main", "--help", "", "a".repeat(39)])(
    "rejects an inexact base %s",
    (base) => {
      expect(() => changedFilesSince(base)).toThrow(
        "Expected an exact base commit SHA"
      );
    }
  );
});
