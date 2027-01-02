import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { parse } from "yaml";

type Step = {
  id?: string;
  name?: string;
  if?: string;
  run?: string;
  env?: Record<string, string>;
};
const workflow = parse(
  readFileSync(".github/workflows/app-pr-ci.yml", "utf8")
) as {
  jobs: Record<
    string,
    {
      steps: Step[];
      permissions?: Record<string, string>;
      env?: Record<string, string>;
    }
  >;
};
const outputStep = workflow.jobs["plan"]!.steps.find(
  (step) => step.id === "plan_outputs"
)!;
const script = outputStep.run!.split("node <<'NODE'\n")[1]!.split("\nNODE")[0]!;
function select(
  files: string[],
  extraChecks: Record<string, { required: boolean }> = {}
) {
  const outputs: Record<string, string> = {};
  const plan = {
    risk: { computed_floor: 1 },
    changed_files: files,
    checks: {
      build: { required: false },
      playwright_smoke: { required: false },
      playwright_critical_shell: { required: false },
      playwright_museum: { required: false },
      playwright_artwork_documentation: { required: false },
      ...extraChecks,
    },
  };
  runInNewContext(script, {
    require: (name: string) => {
      if (name !== "node:fs") throw new Error("Unexpected module");
      return {
        readFileSync: () => JSON.stringify(plan),
        appendFileSync: (_path: string, line: string) => {
          const separator = line.indexOf("=");
          outputs[line.slice(0, separator)] = line.slice(separator + 1).trim();
        },
      };
    },
    process: {
      env: {
        GITHUB_OUTPUT: "output",
        DEFAULT_CI_RUNNER: "ubuntu-latest",
        BUILD_CI_RUNNER: "ubuntu-latest",
      },
    },
  });
  return outputs;
}
it.each([
  { files: 99, namespace: false, required: true, shards: 1 },
  { files: 100, namespace: false, required: true, shards: 4 },
  { files: 100, namespace: false, required: false, shards: 1 },
  { files: 0, namespace: true, required: true, shards: 4 },
  { files: 0, namespace: true, required: false, shards: 1 },
])(
  "selects related Jest shards for $files UI files, namespace=$namespace, required=$required",
  ({ files, namespace, required, shards }) => {
    const changedFiles = Array.from(
      { length: files },
      (_, index) => `components/Card${index}.tsx`
    );
    if (namespace) {
      changedFiles.push("i18n/namespaces/subscription-rollover.ts");
    }
    const outputs = select(changedFiles, { jest_changed: { required } });
    const { include } = JSON.parse(outputs["app_check_matrix"]!);
    expect(include).toEqual([
      expect.objectContaining({ lane: "quality", relatedShards: shards }),
      ...Array.from({ length: shards === 1 ? 0 : shards }, (_, index) =>
        expect.objectContaining({
          lane: `jest-related-${index + 1}`,
          shard: index + 1,
          relatedShards: shards,
        })
      ),
    ]);
    const steps = workflow.jobs["app-checks"]!.steps;
    const jestStep = steps.find(
      (step) => step.name === "Run related Jest tests"
    );
    expect(jestStep?.if).toContain("startsWith(matrix.lane, 'jest-related-')");
    expect(jestStep?.if).toContain("matrix.lane == 'quality'");
    expect(jestStep?.env).toEqual({
      JEST_SHARDS: "${{ matrix.relatedShards }}",
      JEST_SHARD: "${{ matrix.shard || 0 }}",
    });
  }
);

it.each([
  { file: "lib/chain-identity/gateway.ts", required: true, shards: 4 },
  { file: "lib/chain-identity/gateway.ts", required: false, shards: 1 },
  { file: "lib/chain-identity/ratings.ts", required: true, shards: 1 },
  { file: "i18n/locales.ts", required: true, shards: 4 },
  { file: "i18n/localeDictionaries.ts", required: true, shards: 4 },
  { file: "i18n/localeDictionaries.ts", required: false, shards: 1 },
  { file: "i18n/messages/fr-FR.ts", required: true, shards: 1 },
])(
  "keeps all related checks for $file (required=$required)",
  ({ file, required, shards }) => {
    const outputs = select([file], { jest_changed: { required } });
    const { include } = JSON.parse(outputs["app_check_matrix"]!);
    expect(include).toEqual([
      expect.objectContaining({ lane: "quality", relatedShards: shards }),
      ...Array.from({ length: shards === 1 ? 0 : shards }, (_, index) =>
        expect.objectContaining({
          lane: `jest-related-${index + 1}`,
          shard: index + 1,
          relatedShards: shards,
        })
      ),
    ]);
  }
);

const NATIVE_COMPETITION_SHARDS = [1, 2, 3, 4].map((shard) => ({
  lane: "playwright-native-competition",
  label: `Native competitions shard ${shard}/4`,
  runner: "ubuntu-latest",
  shard,
}));
it("schedules submission artwork separately without replacing competition coverage", () => {
  const outputs = select([], {
    playwright_submission_artwork: { required: true },
    playwright_native_competition: { required: true },
  });
  expect(JSON.parse(outputs["core_playwright_matrix"]!)).toEqual({
    include: [
      ...NATIVE_COMPETITION_SHARDS,
      {
        lane: "playwright-submission-artwork",
        label: "Submission artwork desktop and mobile",
        runner: "ubuntu-latest",
      },
    ],
  });
});

it.each([
  "components/collect/CollectTradeForm.tsx",
  "components/nft-market-depth/MarketDepthPriceLevels.tsx",
  "components/the-memes/MemePageLiveStats.tsx",
  "tests/collect/collect-public.spec.ts",
  "components/user/collected/stats/useCollectedStatsData.ts",
  "generated/models/ApiMarketOperation.ts",
  ".github/workflows/app-pr-ci.yml",
])("requires the existing smoke lane and Collect pack for %s", (file) => {
  const outputs = select([file]);
  expect(outputs["playwright_collect_required"]).toBe("true");
  expect(JSON.parse(outputs["core_playwright_matrix"]!)).toMatchObject({
    include: expect.arrayContaining([
      expect.objectContaining({ lane: "playwright-smoke" }),
    ]),
  });
});
it("does not add Collect browser work for unrelated documentation", () => {
  const outputs = select(["ops/docs/about/some-guide.md"]);
  expect(outputs["playwright_collect_required"]).toBe("false");
  expect(outputs["core_playwright_required"]).toBe("false");
});
it.each([
  "i18n/messages/en-US.ts",
  "i18n/messages/wave-creation.en-US.json",
  "components/waves/create-wave/CreateWave.tsx",
  "tests/social/create-wave-sandbox.spec.ts",
])("selects the wave creation browser lane for %s", (file) => {
  const outputs = select([file]);
  expect(JSON.parse(outputs["core_playwright_matrix"]!)).toEqual({
    include: [
      ...(file === "i18n/messages/en-US.ts"
        ? [
            {
              lane: "playwright-subscription-status",
              label: "Subscription status and funding",
              runner: "ubuntu-latest",
            },
          ]
        : []),
      {
        lane: "playwright-wave-creation",
        label: "Wave creation desktop and mobile",
        runner: "ubuntu-latest",
      },
    ],
  });
  expect(outputs["core_playwright_required"]).toBe("true");
});
it("does not select wave creation for unrelated locale messages", () => {
  const outputs = select(["i18n/messages/collect.ts"]);
  expect(JSON.parse(outputs["core_playwright_matrix"]!)).toEqual({
    include: [
      {
        lane: "playwright-smoke",
        label: "Playwright smoke",
        runner: "ubuntu-latest",
      },
    ],
  });
});
it("selects every core browser lane when their shared workflow changes", () => {
  const outputs = select([".github/workflows/app-pr-ci.yml"]);
  expect(JSON.parse(outputs["core_playwright_matrix"]!)).toEqual({
    include: [
      {
        lane: "playwright-smoke",
        label: "Playwright smoke",
        runner: "ubuntu-latest",
      },
      {
        lane: "playwright-bookmarks",
        label: "Private bookmarks desktop and mobile",
        runner: "ubuntu-latest",
      },
      {
        lane: "playwright-subscription-status",
        label: "Subscription status and funding",
        runner: "ubuntu-latest",
      },
      {
        lane: "playwright-wave-creation",
        label: "Wave creation desktop and mobile",
        runner: "ubuntu-latest",
      },
      {
        lane: "playwright-drop-editing",
        label: "Drop editing desktop and mobile",
        runner: "ubuntu-latest",
      },
    ],
  });
});
it("runs every smoke shard with a separate report and retains any failure", () => {
  const job = workflow.jobs["core-playwright-checks"]!;
  const step = job.steps.find(
    (item) => item.name === "Run small Playwright smoke pack"
  )!;
  expect(step.if).toBe("matrix.lane == 'playwright-smoke'");
  expect(step.env?.["PLAYWRIGHT_READONLY"]).toBe("1");
  expect(step).not.toHaveProperty("continue-on-error");
  expect(
    step.run
      ?.trim()
      .split("\n")
      .map((line) => line.trim())
  ).toEqual([
    "failed=0",
    "for shard in 1 2 3 4; do",
    'export PLAYWRIGHT_OUTPUT_DIR="test-results/playwright/smoke-$shard"',
    'export PLAYWRIGHT_HTML_REPORT_DIR="playwright-report/smoke-$shard"',
    './bin/6529 run test:e2e:smoke --shard="$shard/4" || failed=1',
    "done",
    'exit "$failed"',
  ]);
});

it("runs the isolated Collect and market specs on both supported browser viewports", () => {
  const job = workflow.jobs["core-playwright-checks"]!;
  const step = job.steps.find(
    (item) => item.name === "Run Collect public browser pack"
  )!;
  expect(step.if).toContain("matrix.lane == 'playwright-smoke'");
  expect(step.if).toContain(
    "needs.plan.outputs.playwright_collect_required == 'true'"
  );
  expect(step.env?.["PLAYWRIGHT_READONLY"]).toBe("1");
  expect(step.run).toContain(
    "playwright test tests/collect/collect-public.spec.ts"
  );
  expect(step.run).toContain(
    "tests/collect/memelab-marketplace-public.spec.ts"
  );
  expect(step.run).toContain("--project=web-desktop-chromium");
  expect(step.run).toContain("--project=web-mobile-chromium");
  expect(step.run).toContain("--workers=1");
  expect(job.permissions).toEqual({ contents: "read", issues: "read" });
});

it("partitions the full native competition pack across four uniquely identified jobs", () => {
  const outputs = select([], {
    playwright_native_competition: { required: true },
  });
  expect(JSON.parse(outputs["core_playwright_matrix"]!)).toEqual({
    include: NATIVE_COMPETITION_SHARDS,
  });
  const job = workflow.jobs["core-playwright-checks"]!;
  const step = job.steps.find(
    (item) => item.name === "Run native competition browser regression pack"
  )!;
  expect(step.env?.["NATIVE_COMPETITION_JOB"]).toBe("${{ matrix.shard }}");
  expect(step).not.toHaveProperty("continue-on-error");
  expect(
    step.run
      ?.trim()
      .split("\n")
      .map((line) => line.trim())
  ).toEqual([
    "last=$((2 * NATIVE_COMPETITION_JOB))",
    "first_failure=0",
    'for shard in "$((last - 1))" "$last"; do',
    'PLAYWRIGHT_OUTPUT_DIR="$PLAYWRIGHT_OUTPUT_DIR/$shard" \\',
    'PLAYWRIGHT_HTML_REPORT_DIR="$PLAYWRIGHT_HTML_REPORT_DIR/$shard" \\',
    `./bin/6529 run test:e2e:native-competition-sandbox --shard="$shard/${2 * NATIVE_COMPETITION_SHARDS.length}" --grep-invert="$NATIVE_SHARED_POST_CASE|$NATIVE_INTERACTION_SPECS" || {`,
    "status=$?",
    "if (( first_failure == 0 )); then first_failure=$status; fi",
    "}",
    "done",
    'exit "$first_failure"',
  ]);
  const sharedPost = job.steps.find(
    (item) =>
      item.name === "Run shared-post history with a fresh fixture server"
  )!;
  expect(job.env?.["NATIVE_SHARED_POST_CASE"]).toBe(
    "shared post loads only its surroundings and fills the rest as the reader scrolls down"
  );
  expect(sharedPost.if).toBe(
    "matrix.lane == 'playwright-native-competition' && matrix.shard == '4' && (success() || steps.native_competition.outcome == 'failure')"
  );
  expect(step.id).toBe("native_competition");
  expect(sharedPost.run).toBe(
    './bin/6529 run test:e2e:native-competition-sandbox --grep="$NATIVE_SHARED_POST_CASE"'
  );
  expect(job.steps.indexOf(sharedPost)).toBeGreaterThan(
    job.steps.indexOf(step)
  );
  // Fresh CI checkouts never reuse Turbopack's dev filesystem cache; its
  // restore can panic and stop the dev server mid-pack.
  expect(step.env?.["NEXT_DEV_TURBOPACK_FS_CACHE"]).toBe("0");
  const upload = job.steps.find(
    (item) => item.name === "Upload app check artifacts"
  )!;
  expect(upload).toHaveProperty(
    "with.name",
    "app-pr-ci-results-${{ matrix.lane }}${{ matrix.shard && format('-{0}', matrix.shard) || '' }}-${{ github.event.pull_request.number || github.run_id }}"
  );
});

it("runs both halves of the excluded interaction specs with independent reports even after a competition failure", () => {
  const job = workflow.jobs["core-playwright-checks"]!;
  const main = job.steps.find((step) => step.id === "native_competition")!;
  const interactions = job.steps.find(
    (step) => step.env?.["NATIVE_INTERACTION_SHARD"]
  )!;
  expect(job.env?.["NATIVE_INTERACTION_SPECS"]).toBe(
    "(android-back|chat-render-budget|mobile-gestures)-sandbox\\.spec\\.ts"
  );
  expect(job.steps.indexOf(interactions)).toBeGreaterThan(
    job.steps.indexOf(main)
  );
  expect(interactions.if).toBe(
    "matrix.lane == 'playwright-native-competition' && (matrix.shard == '1' || matrix.shard == '2') && (success() || steps.native_competition.outcome == 'failure')"
  );
  expect(interactions.env).toMatchObject({
    NATIVE_INTERACTION_SHARD: "${{ matrix.shard }}/2",
    PLAYWRIGHT_OUTPUT_DIR: "test-results/playwright/native-interactions",
    PLAYWRIGHT_HTML_REPORT_DIR: "playwright-report/native-interactions",
  });
  expect(interactions.run).toBe(
    './bin/6529 run test:e2e:native-competition-sandbox --shard="$NATIVE_INTERACTION_SHARD" --grep="$NATIVE_INTERACTION_SPECS" --grep-invert="$NATIVE_SHARED_POST_CASE"'
  );
});

it("shards the critical-shell profile pages pack beside the route-shell job", () => {
  const outputs = select([], {
    playwright_critical_shell: { required: true },
  });
  expect(JSON.parse(outputs["core_playwright_matrix"]!)).toEqual({
    include: [
      {
        lane: "playwright-critical-shell",
        label: "Playwright critical shell",
        runner: "ubuntu-latest",
      },
      ...[1, 2, 3, 4].map((shard) => ({
        lane: "playwright-critical-shell-profile",
        label: `Critical shell profile pages shard ${shard}/4`,
        runner: "ubuntu-latest",
        shard,
      })),
    ],
  });
  const job = workflow.jobs["core-playwright-checks"]!;
  const stepIf = (name: string) =>
    job.steps.find((item) => item.name === name)?.if;
  // Route shells, hydration and session recovery stay together in one job.
  expect(stepIf("Run critical route-shell Playwright pack")).toBe(
    "matrix.lane == 'playwright-critical-shell'"
  );
  expect(stepIf("Run critical-shell hydration Playwright pack")).toContain(
    "matrix.lane == 'playwright-critical-shell' &&"
  );
  expect(stepIf("Run session recovery browser regression pack")).toBe(
    "matrix.lane == 'playwright-critical-shell'"
  );
  const profile = job.steps.find(
    (item) => item.name === "Run own-profile Following browser regression pack"
  )!;
  expect(profile.if).toBe("matrix.lane == 'playwright-critical-shell-profile'");
  expect(profile).not.toHaveProperty("continue-on-error");
  expect(profile.env).toMatchObject({
    PROFILE_FOLLOWING_JOB: "${{ matrix.shard }}",
    PLAYWRIGHT_OUTPUT_DIR: "test-results/playwright/profile-following",
    PLAYWRIGHT_HTML_REPORT_DIR: "playwright-report/profile-following",
  });
  expect(
    profile.run
      ?.trim()
      .split("\n")
      .map((line) => line.trim())
  ).toEqual([
    "last=$((3 * PROFILE_FOLLOWING_JOB))",
    "first_failure=0",
    'for shard in "$((last - 2))" "$((last - 1))" "$last"; do',
    'PLAYWRIGHT_OUTPUT_DIR="$PLAYWRIGHT_OUTPUT_DIR/$shard" \\',
    'PLAYWRIGHT_HTML_REPORT_DIR="$PLAYWRIGHT_HTML_REPORT_DIR/$shard" \\',
    './bin/6529 run test:e2e:profile-following-sandbox --shard="$shard/12" || {',
    "status=$?",
    "if (( first_failure == 0 )); then first_failure=$status; fi",
    "}",
    "done",
    'exit "$first_failure"',
  ]);
  expect(profile.env?.["NODE_OPTIONS"]).toBe("--max-old-space-size=4096");
});

it.each([
  "components/waves/CreateDrop.tsx",
  "components/drops/create/lexical/plugins/mentions/MentionsPlugin.tsx",
  "components/waves/create-drop-content/AllMentionConfirmationDialog.tsx",
  "components/waves/create-drop-content/CreateDropSubmissionDialogs.tsx",
  "components/waves/create-drop-content/useAllMentionConfirmation.ts",
  "tests/social/waves-composer-sandbox.spec.ts",
  "components/waves/drops/WaveDropReplyCollapseAction.tsx",
  "components/waves/drops/WaveDropActionsMore.tsx",
  "components/waves/drops/WaveDropMobileMenu.tsx",
  "components/waves/drops/reply-threads/WaveDropReplyThread.tsx",
])("selects the composer browser checks for %s", (file) => {
  const outputs = select([file]);
  expect(outputs["composer_browser_required"]).toBe("true");
  expect(JSON.parse(outputs["core_playwright_matrix"]!)).toMatchObject({
    include: expect.arrayContaining([
      expect.objectContaining({ lane: "playwright-smoke" }),
    ]),
  });
});

it.each([
  "components/waves/create-dm/DirectMessageRecipients.tsx",
  "app/messages/create/page.tsx",
  "components/messages/NewMessagePageClient.tsx",
  "i18n/catalogs/sitewide/ur-PK.json",
  "tests/social/direct-message-sandbox.spec.ts",
  "tests/support/composerSandboxServer.cjs",
  ".github/workflows/app-pr-ci.yml",
])("checks the RTL recipient gate for %s", (file) => {
  const checks = { playwright_critical_shell: { required: true } };
  expect(select([file], checks)["dm_recipient_browser_required"]).toBe("true");
  expect(select([file])["dm_recipient_browser_required"]).toBe("false");
});

it("keeps RTL recipient checks off unrelated changes and profile shards", () => {
  const output = select(["components/waves/CreateDrop.tsx"], {
    playwright_critical_shell: { required: true },
  });
  expect(output["dm_recipient_browser_required"]).toBe("false");
  expect(workflow.jobs["plan"]).toHaveProperty(
    "outputs.dm_recipient_browser_required",
    "${{ steps.plan_outputs.outputs.dm_recipient_browser_required }}"
  );
  const step = workflow.jobs["core-playwright-checks"]!.steps.find(
    (item) => item.name === "Run RTL direct message recipient keyboard checks"
  )!;
  expect(step.if).toBe(
    "matrix.lane == 'playwright-critical-shell' && needs.plan.outputs.dm_recipient_browser_required == 'true'"
  );
  expect(step.run).toBe(
    "./bin/6529 run test:e2e:auth-sandbox --grep='RTL recipient picker in (ar|he-IL|fa-IR|ur-PK) selects and removes' --retries=0"
  );
  expect(step.env).toMatchObject({
    PLAYWRIGHT_BASE_URL: "http://localhost:3324",
    PLAYWRIGHT_WEB_SERVER_URL: "http://localhost:3324/api/version",
    PLAYWRIGHT_COMPOSER_SANDBOX_API_PORT: "4324",
    NEXT_DEV_DIST_DIR: ".next-playwright-dm-recipients",
    PLAYWRIGHT_OUTPUT_DIR: "test-results/playwright/dm-recipients",
    PLAYWRIGHT_HTML_REPORT_DIR: "playwright-report/dm-recipients",
  });
  expect(step).not.toHaveProperty("continue-on-error");
});
