import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import YAML from "yaml";

const workflow = YAML.parse(
  fs.readFileSync(".github/workflows/device-farm-qa.yml", "utf8")
);
const gitBash = path.join(
  process.env["ProgramFiles"] ?? "",
  "Git/bin/bash.exe"
);
const bash =
  process.platform === "win32" && fs.existsSync(gitBash) ? gitBash : "bash";

/** Runs the workflow's pack planner and captures its outputs and visible summary. */
function plan(overrides: Record<string, string> = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "device-farm-plan-"));
  try {
    const result = spawnSync(bash, ["-c", workflow.jobs.plan.steps[0].run], {
      encoding: "utf8",
      timeout: 10_000,
      env: {
        ...process.env,
        HAS_DEVICEFARM_CREDENTIALS: "true",
        HAS_MOBILE_REPO_TOKEN: "true",
        MOBILE_SHELL_REPO: "example/mobile-shell",
        PACKS_INPUT: "all",
        TARGET_INPUT: "production",
        EVENT_NAME: "workflow_dispatch",
        SCHEDULE_CRON: "",
        WORKFLOW_REF: "refs/heads/main",
        ...overrides,
        GITHUB_OUTPUT: path.join(root, "outputs").replaceAll("\\", "/"),
        GITHUB_STEP_SUMMARY: path.join(root, "summary").replaceAll("\\", "/"),
      },
    });
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(0);
    return {
      output: Object.fromEntries(
        fs
          .readFileSync(path.join(root, "outputs"), "utf8")
          .trim()
          .split("\n")
          .map((line) => line.split("="))
      ),
      log: result.stdout,
      summary: fs.readFileSync(path.join(root, "summary"), "utf8"),
    };
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

describe("Device Farm cadence and pack selection", () => {
  it("runs web every day and native only on Monday without overlapping schedules", () => {
    expect(workflow.on.schedule).toEqual([
      { cron: "0 4 * * 0,2-6" },
      { cron: "0 4 * * 1" },
    ]);
    const daily = plan({
      EVENT_NAME: "schedule",
      SCHEDULE_CRON: "0 4 * * 0,2-6",
    });
    expect(daily.output).toMatchObject({
      web: "true",
      native: "false",
      "target-url": "https://6529.io",
    });
    expect(daily.summary).toContain(
      "Requested packs: `web` (event: `schedule`, cron: `0 4 * * 0,2-6`)"
    );
    const weekly = plan({ EVENT_NAME: "schedule", SCHEDULE_CRON: "0 4 * * 1" });
    expect(weekly.output).toMatchObject({ web: "true", native: "true" });
    expect(weekly.summary).toContain(
      "Requested packs: `all` (event: `schedule`, cron: `0 4 * * 1`)"
    );
    expect(workflow.concurrency).toEqual({
      group: "device-farm-qa",
      "cancel-in-progress": false,
    });
  });

  it.each([
    ["all", "true", "true"],
    ["web", "true", "false"],
    ["native", "false", "true"],
  ])(
    "preserves manual %s selection and staging target",
    (packs, web, native) => {
      const manual = plan({ PACKS_INPUT: packs, TARGET_INPUT: "staging" });
      expect(manual.output).toEqual({
        web,
        native,
        "target-url": "https://staging.6529.io",
      });
      expect(manual.summary).toContain(
        `Requested packs: \`${packs}\` (event: \`workflow_dispatch\`)`
      );
    }
  );

  it("makes missing provisioning visible and skips the affected packs", () => {
    const credentials = plan({ HAS_DEVICEFARM_CREDENTIALS: "false" });
    expect(credentials.output).toMatchObject({ web: "false", native: "false" });
    expect(credentials.log).toContain("::notice::Device Farm credentials");
    const token = plan({ HAS_MOBILE_REPO_TOKEN: "false" });
    expect(token.output).toMatchObject({ web: "true", native: "false" });
    expect(token.log).toContain("::notice::MOBILE_REPO_TOKEN");
  });

  it("skips with a notice when dispatched from a branch the AWS role does not trust", () => {
    const branch = plan({ WORKFLOW_REF: "refs/heads/feature/x" });
    expect(branch.output).toMatchObject({ web: "false", native: "false" });
    expect(branch.log).toContain("only accepts runs from main");
    const unknown = plan({ WORKFLOW_REF: "" });
    expect(unknown.output).toMatchObject({ web: "false", native: "false" });
    expect(unknown.log).toContain("only accepts runs from main");
    const main = plan({ WORKFLOW_REF: "refs/heads/main" });
    expect(main.output).toMatchObject({ web: "true", native: "true" });
  });

  it("warns visibly and keeps web coverage if a future schedule drifts", () => {
    const result = plan({ EVENT_NAME: "schedule", SCHEDULE_CRON: "0 5 * * 1" });
    expect(result.output).toMatchObject({ web: "true", native: "false" });
    expect(result.log).toContain("::warning::Unrecognized schedule cron");
  });
});

const appleRelease = "node-v22.24.0-darwin-arm64";
const appleDigest =
  "3c50870c74752340f1413be9b5005f1b1d71dbbe8e1a890a9425568614a75b5b";
const iosSpec = YAML.parse(
  fs.readFileSync("tests/device-farm/testspecs/web-ios.yml", "utf8")
);
const iosCommands: string[] = iosSpec.phases.install.commands;
const selectRuntime = iosCommands.find((step) =>
  step.includes("managed_node=")
);

/** Execute the iOS selection script with stand-ins for the host and archive. */
function selectIosNode(
  managed: string,
  overrides: Record<string, string> = {}
) {
  if (!selectRuntime) throw new Error("Missing iOS runtime selection step");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "device-farm-node-"));
  try {
    const script = String.raw`
      set -eu
      export DEVICEFARM_TEST_PACKAGE_PATH="$PWD/test files"
      export TMPDIR="$PWD"
      expected_archive="$DEVICEFARM_TEST_PACKAGE_PATH/$EXPECTED_RELEASE.tar.gz"
      mkdir -p "$DEVICEFARM_TEST_PACKAGE_PATH"
      touch "$expected_archive"
      make_node() {
        mkdir -p "$1"
        printf '%s\n' '#!/bin/sh' "echo $2" > "$1/node"
        chmod +x "$1/node"
      }
      make_node "$PWD/managed" "$MANAGED"
      export PATH="$PWD/managed:$PATH"
      uname() { echo "$PLATFORM"; }
      shasum() {
        [[ "$1" == "-a" && "$2" == "256" && "$3" == "$expected_archive" ]] || return 1
        echo "$RECEIVED  $3"
      }
      tar() {
        [[ "$1" == "-xzf" && "$2" == "$expected_archive" && "$3" == "-C" ]] || return 1
        [[ "$5" == "$EXPECTED_RELEASE/bin/node" && -d "$4" ]] || return 1
        make_node "$4/$EXPECTED_RELEASE/bin" "$PACKAGED"
      }
      ${selectRuntime}
      node --version
    `;
    const result = spawnSync(bash, ["-c", script], {
      cwd: root,
      encoding: "utf8",
      timeout: 10_000,
      env: {
        ...process.env,
        MANAGED: managed,
        PACKAGED: "v22.24.0",
        EXPECTED_RELEASE: appleRelease,
        RECEIVED: appleDigest,
        PLATFORM: "Darwin arm64",
        ...overrides,
      },
    });
    expect(result.error).toBeUndefined();
    return result;
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

describe("Device Farm iOS runtime", () => {
  it("checks the archive before adding it only to Safari uploads", () => {
    const step = workflow.jobs["web-smoke"].steps.find(
      (item: { name: string }) => item.name.startsWith("Add the verified Node")
    );
    expect(step.if).toBe("matrix.platform == 'ios-safari'");
    expect(step["working-directory"]).toBe("tests/device-farm/dist");
    expect(step.run).toContain(appleDigest);
    expect(step.run).toContain(appleRelease + ".tar.gz");
    expect(step.run).toContain("https://nodejs.org/dist/v22.24.0/$archive");
    expect(step.run).toMatch(/set -euo pipefail[\s\S]+sha256sum --check -/);
    expect(step.run).toMatch(
      /sha256sum --check -\s+zip -0 -j devicefarm-tests/
    );
    expect(iosSpec.ios_test_host).toBe("macos_sequoia");
    expect(iosCommands).toContain("devicefarm-cli use appium 3");
    expect(iosCommands.indexOf("devicefarm-cli use appium 3")).toBeLessThan(
      iosCommands.indexOf(selectRuntime ?? "")
    );
    expect(iosCommands).toContainEqual(expect.stringContaining("patch >= 4"));
  });

  it.each(["v22.23.4", "v22.25.0"])("keeps a supported host %s", (managed) => {
    const result = selectIosNode(managed, { RECEIVED: "unused" });
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe(managed);
  });

  it.each(["v22.22.0", "v22.23.3"])("updates an older host %s", (managed) => {
    const result = selectIosNode(managed);
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe("v22.24.0");
  });

  it.each([
    ["v20.19.0", {}, "Expected a managed Node 22"],
    ["v22.22.0", { PLATFORM: "Darwin x86_64" }, "Apple Silicon"],
    ["v22.22.0", { RECEIVED: "bad" }, "checksum mismatch"],
    ["v22.22.0", { PACKAGED: "v22.23.4" }, "Failed to activate"],
  ] as const)(
    "rejects an invalid host or archive %s %j",
    (version, env, error) => {
      const result = selectIosNode(version, env);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(error);
    }
  );
});
