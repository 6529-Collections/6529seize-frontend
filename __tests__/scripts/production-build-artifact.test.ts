import fs from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import YAML from "yaml";
import {
  PRODUCTION_ASSET_HOSTNAME,
  PRODUCTION_ASSET_PREFIX,
  PRODUCTION_SHARED_ASSET_PATH,
} from "@/config/assetPrefix";

const read = (file: string) =>
  fs.readFileSync(
    path.join(process.cwd(), ".github", "workflows", file),
    "utf8"
  );

describe("production exact-artifact deployment contract", () => {
  const buildSource = read("production-build-artifact.yml");
  const deploySource = read("build-upload-deploy-prod.yml");
  const build = YAML.parse(buildSource);
  const deploy = YAML.parse(deploySource);

  it("builds an explicit main-history SHA without deployment credentials", () => {
    expect(build.on.push).toBeUndefined();
    expect(build.on.workflow_dispatch.inputs).toEqual({
      target_sha: expect.objectContaining({ required: true, type: "string" }),
    });
    expect(build.on.workflow_call.inputs).toEqual({
      target_sha: expect.objectContaining({ required: true, type: "string" }),
    });
    expect(build.on.workflow_call.outputs).toEqual(
      expect.objectContaining({
        artifact_id: expect.any(Object),
        artifact_digest: expect.any(Object),
        artifact_name: expect.any(Object),
        package_sha256: expect.any(Object),
        protected_main_sha: expect.any(Object),
        target_sha: expect.any(Object),
        workflow_sha: expect.any(Object),
      })
    );
    const job = build.jobs["build-production-artifact"];
    const installStep = job.steps.find(
      (step: { name?: string }) => step.name === "Install frozen dependencies"
    );
    const serialized = JSON.stringify(job);

    expect(job.permissions).toEqual({ contents: "read" });
    expect(installStep.env).not.toHaveProperty("NODE_AUTH_TOKEN");
    expect(serialized).not.toContain("AWS_ACCESS_KEY_ID");
    expect(serialized).not.toContain("configure-aws-credentials");
    expect(buildSource).toContain(
      'git merge-base --is-ancestor "$TARGET_SHA" "$main_sha"'
    );
    expect(buildSource).toContain('git checkout --detach "$TARGET_SHA"');
    expect(buildSource).toContain("./bin/6529 run build:ci");
    expect(buildSource).toContain(
      'artifact_contract:"production-deployment-v1"'
    );
    expect(buildSource).toContain(
      '{schema_version:1,artifact_contract:"production-deployment-v1"'
    );
    expect(buildSource).toContain(
      "production-frontend-${TARGET_SHA}-${PRODUCER_RUN_ID}"
    );
    expect(
      build.jobs["build-production-artifact"].steps.find(
        (step: { name?: string }) =>
          step.name === "Upload exact production artifact"
      ).with.name
    ).toBe("${{ steps.validate-inputs.outputs.artifact_name }}");
    expect(buildSource).toContain("artifact-portability.cjs inventory");
    expect(buildSource).toContain("sha256sum > SHA256SUMS");
    expect(JSON.stringify(build.jobs)).not.toContain("AWS_ACCESS_KEY_ID");
    expect(JSON.stringify(build.jobs)).not.toContain(
      "configure-aws-credentials"
    );
  });

  it("passes the upload digest to the verifier in GitHub API format", () => {
    const rawDigest = "b".repeat(64);
    const artifactDigest = build.jobs[
      "build-production-artifact"
    ].outputs.artifact_digest.replace(
      "${{ steps.upload.outputs.artifact-digest }}",
      rawDigest
    );
    const verifier = YAML.parse(read("production-artifact-verifier.yml")) as {
      jobs: Record<string, { steps: Array<{ name?: string; run?: string }> }>;
    };
    const validation = Object.values(verifier.jobs)
      .flatMap((job) => job.steps)
      .find((step) => step.name === "Validate exact artifact inputs");
    if (!validation?.run) throw new Error("Missing verifier input validation");
    const targetSha = "a".repeat(40);
    const result = spawnSync("bash", ["-c", validation.run], {
      encoding: "utf8",
      env: {
        ...process.env,
        ARTIFACT_DIGEST: artifactDigest,
        ARTIFACT_ID: "123",
        ARTIFACT_RUN_ATTEMPT: "1",
        ARTIFACT_RUN_ID: "456",
        ARTIFACT_WORKFLOW_SHA: targetSha,
        TARGET_SHA: targetSha,
        ARTIFACT_NAME: `production-frontend-${targetSha}-456`,
        GITHUB_REF: "refs/heads/main",
      },
    });
    expect(artifactDigest).toBe(`sha256:${rawDigest}`);
    expect(result.status).toBe(0);
  });

  it("keeps the Ethereum RPC URL server-only through build and runtime", () => {
    expect(build.on.workflow_call.secrets.ETHEREUM_RPC_URL).toEqual({
      required: true,
    });
    expect(
      deploy.jobs["build-production-artifact"].secrets.ETHEREUM_RPC_URL
    ).toBe("${{ secrets.ETHEREUM_RPC_URL }}");
    expect(buildSource).toContain(
      "ETHEREUM_RPC_URL: ${{ secrets.ETHEREUM_RPC_URL }}"
    );
    expect(deploySource).toContain(
      'OptionName:"ETHEREUM_RPC_URL",Value:$ethereum_rpc_url'
    );
    expect(deploySource).toContain(
      "node ops/scripts/validate-ethereum-rpc-url.cjs"
    );
    expect(deploySource).not.toContain("NEXT_PUBLIC_ETHEREUM_RPC_URL");
  });

  it("bakes signed messages on into production builds", () => {
    expect(build.env.NEXT_PUBLIC_FEATURE_SIGNED_MESSAGES).toBe("true");
  });

  it("enables app device grants in production builds", () => {
    expect(build.env.NEXT_PUBLIC_FEATURE_APP_DEVICE_GRANTS).toBe("true");
  });

  it("turns 6529 Stream on in production builds", () => {
    // Owner decision (2026-12-06): /stream ships on Sepolia; removing the line turns it off.
    expect(build.env.STREAM_ENABLED).toBe("true");
  });

  it("turns the encrypted messages flag on in production builds", () => {
    // Encrypted DMs (D109) are on in production by owner decision
    // (2026-10-31); switching them off is a one-line change to "false" here.
    expect(build.env.NEXT_PUBLIC_E2EE_DM_ENABLED).toBe("true");
  });

  it("bakes the identity freeze only as a UTC instant, and only when set", () => {
    // The identity times come from their own settings change; with none, the
    // build has no freeze and nothing about the move shows or pauses.
    const freeze: unknown = build.env.NEXT_PUBLIC_IDENTITY_FREEZE_AT;
    if (freeze === undefined) {
      return;
    }
    expect(freeze).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    expect(
      new Date(Date.parse(String(freeze))).toISOString().replace(".000Z", "Z")
    ).toBe(freeze);
  });

  it("switches identities on at the freeze plus 24 hours or a later UTC instant", () => {
    const switchOn: unknown = build.env.NEXT_PUBLIC_IDENTITY_SWITCH_ON_AT;
    if (switchOn === undefined) {
      return;
    }
    expect(switchOn).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    // A real instant as written: the app refuses one Date.parse would roll
    // forward (31 November, 24:00).
    expect(
      new Date(Date.parse(String(switchOn))).toISOString().replace(".000Z", "Z")
    ).toBe(switchOn);
    expect(Date.parse(String(switchOn))).toBeGreaterThan(
      Date.parse(build.env.NEXT_PUBLIC_IDENTITY_FREEZE_AT) + 24 * 60 * 60 * 1000
    );
  });

  it("gives staging the same freeze and switch-on as production", () => {
    const staging = YAML.parse(read("deploy-staging.yml"));
    const stagingEnv = Object.values(
      staging.jobs as Record<string, { env?: Record<string, unknown> }>
    )
      .map((job) => job.env ?? {})
      .find((env) => "NEXT_PUBLIC_IDENTITY_FREEZE_AT" in env);
    expect(stagingEnv?.["NEXT_PUBLIC_IDENTITY_FREEZE_AT"]).toBe(
      build.env.NEXT_PUBLIC_IDENTITY_FREEZE_AT
    );
    expect(stagingEnv?.["NEXT_PUBLIC_IDENTITY_SWITCH_ON_AT"]).toBe(
      build.env.NEXT_PUBLIC_IDENTITY_SWITCH_ON_AT
    );
  });

  describe("the 6529 Network settings", () => {
    const CHAIN_NAMES = [
      "NEXT_PUBLIC_FEATURE_CHAIN_IDENTITY",
      "NEXT_PUBLIC_FEATURE_CHAIN_WAVES",
      "NEXT_PUBLIC_FEATURE_CHAIN_POLLS",
      "NEXT_PUBLIC_CHAIN_GATEWAY_URL",
      "NEXT_PUBLIC_CHAIN_NETWORK_ID",
    ] as const;
    const TIME_NAMES = [
      "NEXT_PUBLIC_IDENTITY_FREEZE_AT",
      "NEXT_PUBLIC_IDENTITY_SWITCH_ON_AT",
      "NEXT_PUBLIC_WAVES_FREEZE_AT",
      "NEXT_PUBLIC_WAVES_SWITCH_ON_AT",
    ] as const;
    type Env = Record<string, unknown>;
    // Every env block of a workflow: top level, each job and each step.
    const envOf = (workflow: {
      env?: Env;
      jobs?: Record<string, { env?: Env; steps?: { env?: Env }[] }>;
    }): Env =>
      Object.assign(
        {},
        workflow.env,
        ...Object.values(workflow.jobs ?? {}).flatMap((job) => [
          job.env,
          ...(job.steps ?? []).map((step) => step.env),
        ])
      );
    const pick = (env: Env, names: readonly string[]) =>
      Object.fromEntries(
        names.filter((name) => name in env).map((name) => [name, env[name]])
      );
    const chainSettings = (env: Env) => pick(env, CHAIN_NAMES);
    const stagingSource = read("deploy-staging.yml");
    const staging = envOf(YAML.parse(stagingSource));

    it("keeps staging off the live chain: no chain flag, gateway or network id in any form", () => {
      for (const name of CHAIN_NAMES) {
        expect(stagingSource).not.toContain(name);
      }
      expect(chainSettings(staging)).toEqual({});
    });

    it("gives staging the same identity and waves times as production", () => {
      expect(pick(staging, TIME_NAMES)).toEqual(pick(envOf(build), TIME_NAMES));
    });

    it("bakes the exact chain settings into production builds", () => {
      expect(chainSettings(envOf(build))).toEqual({
        NEXT_PUBLIC_FEATURE_CHAIN_IDENTITY: "true",
        NEXT_PUBLIC_FEATURE_CHAIN_WAVES: "true",
        NEXT_PUBLIC_FEATURE_CHAIN_POLLS: "true",
        NEXT_PUBLIC_CHAIN_GATEWAY_URL: "https://gateway.6529.io",
        NEXT_PUBLIC_CHAIN_NETWORK_ID:
          "0xf2da16732d8b1807cf341522824d9942be9c3d21def66ac1ee79610191c7dedf",
      });
    });
  });

  it("gives the help record the freeze and switch-on dates the build uses", () => {
    if (build.env.NEXT_PUBLIC_IDENTITY_FREEZE_AT === undefined) {
      return;
    }
    const DAY = 24 * 60 * 60 * 1000;
    const freeze = Date.parse(build.env.NEXT_PUBLIC_IDENTITY_FREEZE_AT);
    const setting: unknown = build.env.NEXT_PUBLIC_IDENTITY_SWITCH_ON_AT;
    const configured =
      typeof setting === "string" ? Date.parse(setting) : Number.NaN;
    const switchOn =
      Number.isFinite(configured) && configured > freeze + DAY
        ? configured
        : freeze + DAY;
    const inWords = (ms: number) => {
      const at = new Date(ms);
      const weekday = at.toLocaleDateString("en-US", {
        weekday: "long",
        timeZone: "UTC",
      });
      const month = at.toLocaleDateString("en-US", {
        month: "long",
        timeZone: "UTC",
      });
      const time = at.toISOString().slice(11, 16);
      return `${weekday} ${at.getUTCDate()} ${month} ${at.getUTCFullYear()} ${time} UTC`;
    };
    const help = JSON.parse(
      fs.readFileSync(
        path.join(process.cwd(), "ops", "help", "help-index.json"),
        "utf8"
      )
    ) as { records: { id: string; facts: string[] }[] };
    const record = help.records.find(
      (item) => item.id === "profiles.network-move"
    );
    const facts = record?.facts.join("\n") ?? "";
    expect(facts).toContain(`From the freeze (${inWords(freeze)})`);
    expect(facts).toContain(`From the switch-on (${inWords(switchOn)})`);
    expect(facts).toContain(
      `you can't change them for about ${Math.round((switchOn - freeze) / (60 * 60 * 1000))} hours`
    );
  });

  it("leaves gap-only chat sync off in production builds", () => {
    // Production flips need the owner (WAVES-PLAN 0.7/0.8, C11).
    expect(build.env).not.toHaveProperty("NEXT_PUBLIC_FEATURE_CHAT_GAP_SYNC");
  });

  it("leaves the app-socket PING off in production builds", () => {
    // Production flips need the owner; the API must answer PING first.
    expect(build.env).not.toHaveProperty("NEXT_PUBLIC_FEATURE_WS_PING");
  });

  it("bakes the waves freeze and switch-on into production builds", () => {
    expect(build.env.NEXT_PUBLIC_WAVES_FREEZE_AT).toBe("2026-11-30T00:00:00Z");
    expect(build.env.NEXT_PUBLIC_WAVES_SWITCH_ON_AT).toBe(
      "2026-12-01T00:00:00Z"
    );
  });

  it("generates the production sitemap under the fail-closed policy", () => {
    const buildStep = build.jobs["build-production-artifact"].steps.find(
      (step: { name?: string }) => step.name === "Build exact production bytes"
    );

    // build:ci runs the postbuild sitemap step with this environment.
    expect(buildStep.run?.trim().endsWith("./bin/6529 run build:ci")).toBe(
      true
    );
    expect(buildStep.run).toContain(
      "Internal Sentry requires its own DSN and upload token."
    );
    expect(buildStep.env?.["SENTRY_DSN"]).toBe(
      "${{ (vars.PROD_INTERNAL_SENTRY_ENABLED == 'true' && secrets.PROD_INTERNAL_SENTRY_DSN) || (vars.PROD_INTERNAL_SENTRY_ENABLED != 'true' && secrets.SENTRY_DSN) || '' }}"
    );
    expect(buildStep.env.SITEMAP_FAILURE_POLICY).toBe("fail");
    expect(buildSource).not.toContain("SITEMAP_FAILURE_POLICY: fallback");
  });

  it("keeps production manual and deploys only the independently verified artifact", () => {
    expect(deploy.name).toBe("Web Deploy - PROD");
    expect(deploy.on.push).toBeUndefined();
    expect(deploy.on.workflow_dispatch).toBeDefined();
    expect(deploy.concurrency).toEqual({
      group: "web-deploy-prod",
      "cancel-in-progress": false,
    });
    expect(deploy.jobs["build-production-artifact"].uses).toBe(
      "./.github/workflows/production-build-artifact.yml"
    );
    expect(deploy.jobs["verify-production-artifact"].uses).toBe(
      "./.github/workflows/production-artifact-verifier.yml"
    );
    expect(deploy.jobs["build-upload-deploy"].needs).toEqual([
      "build-production-artifact",
      "resolve-production-artifact",
      "verify-production-artifact",
    ]);
    expect(deploySource).toContain("sha256sum -c SHA256SUMS");
    expect(deploySource).toContain(
      '.artifact_contract == "production-deployment-v1"'
    );
    expect(deploySource).toContain(".schema_version == 1");
    expect(deploySource).toContain(
      "aws s3 cp production-artifact/target/package.zip"
    );
    expect(deploySource).toContain(
      '"s3://${AWS_BUCKET}/web_build/${COMMIT_SHA}/package.zip"'
    );
    expect(deploySource).toContain(
      '--cache-control "no-store, max-age=0, must-revalidate"'
    );
    expect(deploySource).toContain("Refuse stale main or production downgrade");
    expect(deploySource).toContain(
      'if ! git merge-base --is-ancestor "$COMMIT_SHA" "$current_main_sha"; then'
    );
    expect(deploySource).not.toContain(
      'if [ "$current_main_sha" != "$COMMIT_SHA" ]; then'
    );
    expect(deploySource).toContain(
      'git merge-base --is-ancestor "$current_version" "$COMMIT_SHA"'
    );
    expect(deploySource).not.toMatch(/release[-_ ]bus/i);
    expect(deploySource).not.toMatch(/operation_id|authority/i);
  });

  it("records the Sentry release with the installed sentry-cli only once production is live", () => {
    type Step = {
      name?: string;
      run?: string;
      uses?: string;
      env?: Record<string, string>;
      with?: Record<string, unknown>;
      "continue-on-error"?: boolean;
      "timeout-minutes"?: number;
    };
    const indexIn = (steps: Step[], name: string) => {
      const index = steps.findIndex((step) => step.name === name);
      expect(index).toBeGreaterThanOrEqual(0);
      return index;
    };

    // Build: hand the deploy the binary the frozen install verified.
    const buildSteps: Step[] = build.jobs["build-production-artifact"].steps;
    const stage =
      buildSteps[
        indexIn(buildSteps, "Stage installed sentry-cli for the Sentry release")
      ]!;
    const upload =
      buildSteps[
        indexIn(buildSteps, "Upload sentry-cli for the Sentry release")
      ]!;
    expect(
      indexIn(buildSteps, "Stage installed sentry-cli for the Sentry release")
    ).toBeGreaterThan(indexIn(buildSteps, "Install frozen dependencies"));
    expect(stage.run).toContain("node ops/scripts/resolve-sentry-cli.cjs");
    expect(stage.env ?? {}).not.toHaveProperty("SENTRY_AUTH_TOKEN");
    expect(stage["continue-on-error"]).toBe(true);
    expect(upload["continue-on-error"]).toBe(true);
    expect(upload.with?.["name"]).toBe(
      "production-sentry-cli-${{ github.run_id }}"
    );

    // Release job: only after the deploy job succeeded, never blocking, and
    // with the Sentry token as its only credential.
    const releaseJob = deploy.jobs["record-sentry-release"];
    const steps: Step[] = releaseJob.steps;
    expect(releaseJob.needs).toBe("build-upload-deploy");
    expect(releaseJob.if).toBeUndefined();
    expect(releaseJob["continue-on-error"]).toBe(true);
    expect(releaseJob.environment).toBeUndefined();
    expect(releaseJob.permissions).toEqual({
      actions: "read",
      contents: "read",
    });
    const releaseJobSource = JSON.stringify(releaseJob);
    expect(releaseJobSource).not.toContain("configure-aws-credentials");
    expect(releaseJobSource).not.toContain("id-token");
    expect(releaseJobSource.match(/secrets\.[A-Z_]+/g)).toEqual([
      "secrets.PROD_INTERNAL_SENTRY_UPLOAD_TOKEN",
      "secrets.SENTRY_AUTH_TOKEN",
    ]);
    expect(releaseJobSource).not.toContain("secrets[");
    const deployJobSource = JSON.stringify(deploy.jobs["build-upload-deploy"]);
    expect(deployJobSource).not.toContain("sentry-cli");
    expect(deployJobSource).not.toContain("SENTRY_AUTH_TOKEN");
    const download =
      steps[indexIn(steps, "Download sentry-cli for the Sentry release")]!;
    const recordIndex = indexIn(steps, "Record the Sentry release");
    const record = steps[recordIndex]!;
    expect(recordIndex).toBeGreaterThan(
      indexIn(steps, "Download sentry-cli for the Sentry release")
    );
    expect(download["continue-on-error"]).toBe(true);
    expect(download.with?.["name"]).toBe(upload.with?.["name"]);
    expect(record["continue-on-error"]).toBe(true);
    expect(record["timeout-minutes"]).toBeGreaterThan(0);
    expect(record.run).toContain(
      'bash ops/scripts/sentry-release.sh "$cli" "$COMMIT_SHA"'
    );
    expect(record.env?.["SENTRY_AUTH_TOKEN"]).toBe(
      "${{ (vars.PROD_INTERNAL_SENTRY_ENABLED == 'true' && secrets.PROD_INTERNAL_SENTRY_UPLOAD_TOKEN) || (vars.PROD_INTERNAL_SENTRY_ENABLED != 'true' && secrets.SENTRY_AUTH_TOKEN) || '' }}"
    );
    const buildEnv =
      buildSteps[indexIn(buildSteps, "Build exact production bytes")]!.env;
    expect(record.env?.["SENTRY_URL"]).toBe(
      "${{ vars.PROD_INTERNAL_SENTRY_ENABLED == 'true' && 'https://sentry.6529.io' || 'https://sentry.io' }}"
    );
    expect(record.env?.["SENTRY_URL"]).toBe(buildEnv?.["SENTRY_URL"]);
    expect(record.env?.["SENTRY_AUTH_TOKEN"]).toBe(
      buildEnv?.["SENTRY_AUTH_TOKEN"]
    );
    // The same org and project the build plugin used.
    const nextConfig = fs.readFileSync(
      path.join(process.cwd(), "next.config.ts"),
      "utf8"
    );
    expect(nextConfig).toContain(`org: "${record.env?.["SENTRY_ORG"]}"`);
    expect(nextConfig).toContain(
      `project: "${record.env?.["SENTRY_PROJECT"]}"`
    );
    // Release name = github.sha = the VERSION the build bakes and the runtime
    // reports to Sentry.
    expect(deploy.env.COMMIT_SHA).toBe("${{ github.sha }}");
    expect(deploy.jobs["build-production-artifact"].with.target_sha).toBe(
      "${{ github.sha }}"
    );
    expect(buildSource).toContain("VERSION: ${{ inputs.target_sha }}");
    // set-commits --auto reads the full local history at the deployed commit.
    const checkout = steps.find(
      (step) => step.name === "Checkout exact production SHA"
    );
    expect(checkout?.with?.["ref"]).toBe("${{ github.sha }}");
    expect(checkout?.with?.["fetch-depth"]).toBe(0);
    expect(checkout?.with?.["persist-credentials"]).toBe(false);
    // Nothing is downloaded at deploy time.
    expect(JSON.stringify([stage, download, record])).not.toMatch(
      /\bnpx\b|\bcurl\b|\bwget\b|npm (i|install)\b|pnpm (add|dlx)\b/
    );
  });

  it("installs release dependencies cold, with no Actions cache", () => {
    type Step = {
      name?: string;
      uses?: string;
      with?: Record<string, unknown>;
    };
    // Every workflow the production deploy runs, including reusable ones.
    const releaseFiles = new Set(["build-upload-deploy-prod.yml"]);
    for (const job of Object.values(deploy.jobs) as { uses?: string }[]) {
      const local = /^\.\/\.github\/workflows\/([^/]+\.ya?ml)$/u.exec(
        job.uses ?? ""
      );
      if (local?.[1]) releaseFiles.add(local[1]);
    }
    expect(releaseFiles).toEqual(
      new Set([
        "build-upload-deploy-prod.yml",
        "production-build-artifact.yml",
        "production-artifact-metadata.yml",
        "production-artifact-verifier.yml",
      ])
    );
    for (const file of releaseFiles) {
      const source = read(file);
      const workflow = YAML.parse(source) as {
        jobs: Record<string, { steps?: Step[] }>;
      };
      expect(source).not.toContain("actions/cache");
      expect(source).not.toContain("restore-keys");
      expect(source).not.toContain("npm_config_store_dir");
      for (const job of Object.values(workflow.jobs)) {
        for (const step of job.steps ?? []) {
          expect(step.with ?? {}).not.toHaveProperty("cache");
          if (step.uses?.startsWith("actions/setup-node@")) {
            expect(step.with?.["package-manager-cache"]).not.toBe(true);
          }
        }
      }
    }
    const buildSteps: Step[] = build.jobs["build-production-artifact"].steps;
    const setupNode = buildSteps.find((step) =>
      step.uses?.startsWith("actions/setup-node@")
    );
    expect(setupNode?.with?.["package-manager-cache"]).toBe(false);
    expect(
      buildSteps.findIndex(
        (step) => step.name === "Install frozen dependencies"
      )
    ).toBeGreaterThan(buildSteps.indexOf(setupNode!));
  });

  describe("Elastic Beanstalk application version description", () => {
    const step = deploy.jobs["build-upload-deploy"].steps.find(
      (candidate: { name?: string }) =>
        candidate.name === "Ensure Elastic Beanstalk application version"
    ) as { run: string };
    const mockAws = `
aws() {
  case "$1:$2" in
    elasticbeanstalk:describe-application-versions)
      printf '{"ApplicationVersions":[]}\\n' ;;
    elasticbeanstalk:create-application-version)
      shift 2
      while [ "$#" -gt 0 ]; do
        if [ "$1" = --description ]; then printf '%s' "$2" > "$TEST_DESCRIPTION"; fi
        shift
      done ;;
    *) return 99 ;;
  esac
}
`;
    const describeAs = (commitMessage: string) => {
      const directory = fs.mkdtempSync(path.join(os.tmpdir(), "eb-version-"));
      const output = path.join(directory, "description");
      try {
        const result = spawnSync("bash", ["-c", `${mockAws}\n${step.run}`], {
          encoding: "utf8",
          env: {
            ...process.env,
            AWS_BUCKET: "test-bucket",
            BEANSTALK_APP_NAME: "test app",
            COMMIT_SHA: "a".repeat(40),
            COMMIT_MESSAGE: commitMessage,
            TEST_DESCRIPTION: output,
          },
        });
        expect(result.status).toBe(0);
        return fs.readFileSync(output, "utf8");
      } finally {
        fs.rmSync(directory, { recursive: true, force: true });
      }
    };

    it.each([
      "Merge pull request #4806 from 6529-Collections/claude/share-image",
      "Fix file:// links in the docs",
      "Use https://6529.io in examples",
    ])("keeps an ordinary commit subject as is: %s", (subject) => {
      expect(describeAs(subject)).toBe(subject);
    });

    it.each(["file:///etc/hostname", "fileb://package.zip", "FILE://x"])(
      "keeps a subject that names a local file literal: %s",
      (subject) => {
        expect(describeAs(subject)).toBe(`Commit: ${subject}`);
      }
    );
  });

  describe("validator page access on deploy", () => {
    const step = deploy.jobs["build-upload-deploy"].steps.find(
      (candidate: { name?: string }) =>
        candidate.name === "Deploy new version to Elastic Beanstalk"
    ) as { run: string };
    const mockAws = `
aws() {
  if [ "$1:$2" != elasticbeanstalk:update-environment ]; then return 99; fi
  while [ "$#" -gt 0 ]; do
    if [ "$1" = --option-settings ]; then printf '%s' "$2" > "$TEST_SETTINGS"; fi
    shift
  done
}
`;
    const deployWith = (password: string, publicFlag: string) => {
      const directory = fs.mkdtempSync(path.join(os.tmpdir(), "eb-deploy-"));
      const settingsFile = path.join(directory, "settings.json");
      try {
        const result = spawnSync("bash", ["-c", `${mockAws}\n${step.run}`], {
          cwd: process.cwd(),
          encoding: "utf8",
          env: {
            ...process.env,
            ETHEREUM_RPC_URL: "https://rpc.example.test/",
            SSR_CLIENT_ID: "client",
            SSR_CLIENT_SECRET: "secret",
            ALCHEMY_API_KEY: "alchemy",
            GITHUB_LINK_STATUS_PREVIEW_TOKEN: "preview",
            VALIDATOR_PAGE_PASSWORD: password,
            VALIDATOR_PAGE_PUBLIC: publicFlag,
            BEANSTALK_APP_NAME: "test app",
            BEANSTALK_ENV_NAME: "test-env",
            COMMIT_SHA: "a".repeat(40),
            TEST_SETTINGS: settingsFile,
          },
        });
        const settings = fs.existsSync(settingsFile)
          ? (JSON.parse(fs.readFileSync(settingsFile, "utf8")) as Array<{
              OptionName: string;
              Value: string;
            }>)
          : null;
        return { result, settings };
      } finally {
        fs.rmSync(directory, { recursive: true, force: true });
      }
    };
    const option = (
      settings: Array<{ OptionName: string; Value: string }> | null,
      name: string
    ) => settings?.find((entry) => entry.OptionName === name)?.Value;

    it.each([
      [
        "the variable is true and a password is set",
        "pw",
        "true",
        "true",
        "pw",
      ],
      [
        "the variable is true and no password is set",
        "",
        "true",
        "true",
        undefined,
      ],
      ["a password is set and the variable is unset", "pw", "", "false", "pw"],
      [
        "a password is set and the variable is false",
        "pw",
        "false",
        "false",
        "pw",
      ],
    ])(
      "deploys when %s",
      (_label, password, publicFlag, expectedPublic, expectedPassword) => {
        const { result, settings } = deployWith(password, publicFlag);

        expect(result.status).toBe(0);
        expect(option(settings, "VALIDATOR_PAGE_PUBLIC")).toBe(expectedPublic);
        expect(option(settings, "VALIDATOR_PAGE_PASSWORD")).toBe(
          expectedPassword
        );
      }
    );

    it.each(["", "false", "TRUE"])(
      "stops before updating the environment when the password is missing and the variable is %j",
      (publicFlag) => {
        const { result, settings } = deployWith("", publicFlag);

        expect(result.status).not.toBe(0);
        expect(result.stdout).toContain(
          "::error::VALIDATOR_PAGE_PASSWORD is empty and VALIDATOR_PAGE_PUBLIC is not true."
        );
        expect(settings).toBeNull();
      }
    );
  });

  it("publishes static files create-only to the shared prefix pages load from", () => {
    const steps: { name?: string; run?: string }[] =
      deploy.jobs["build-upload-deploy"].steps;
    const stepIndex = (name: string) => {
      const index = steps.findIndex((step) => step.name === name);
      expect(index).toBeGreaterThanOrEqual(0);
      return index;
    };
    const sharedStaticPrefix = `${PRODUCTION_SHARED_ASSET_PATH}/_next/static`;

    // Pages, workflow, and IAM must agree on one prefix.
    expect(PRODUCTION_ASSET_PREFIX).toBe(
      `https://${PRODUCTION_ASSET_HOSTNAME}/${PRODUCTION_SHARED_ASSET_PATH}`
    );
    expect(PRODUCTION_SHARED_ASSET_PATH).not.toMatch(
      /^web_build\/[a-f0-9]{40}$/
    );
    expect(deploy.env.SHARED_STATIC_PREFIX).toBe(sharedStaticPrefix);
    expect(deploy.env.AWS_BUCKET).toBe("seize-web");

    const publish = steps.find(
      (step) =>
        step.name === "Publish verified static files to the shared prefix"
    );
    if (!publish?.run) {
      throw new Error("missing shared static publish step");
    }
    expect(publish.run).toContain(
      "node ops/scripts/publish-shared-static-assets.cjs"
    );
    expect(publish.run).toContain(
      "--source production-artifact/target/_next/static"
    );
    expect(publish.run).toContain('--prefix "$SHARED_STATIC_PREFIX"');

    // Static files are verified, then published, before any server serves
    // pages that reference them.
    expect(
      stepIndex("Independently verify selected production bytes")
    ).toBeLessThan(
      stepIndex("Publish verified static files to the shared prefix")
    );
    expect(stepIndex("Refuse stale main or production downgrade")).toBeLessThan(
      stepIndex("Publish verified static files to the shared prefix")
    );
    expect(
      stepIndex("Publish verified static files to the shared prefix")
    ).toBeLessThan(stepIndex("Deploy new version to Elastic Beanstalk"));
    expect(stepIndex("Upload verified deployment bundle to S3")).toBeLessThan(
      stepIndex("Ensure Elastic Beanstalk application version")
    );

    // No more full per-commit copies of unchanged static files.
    expect(deploySource).not.toContain(
      'aws s3 cp production-artifact/target "'
    );
    expect(deploySource).not.toMatch(/aws s3 (?:cp|sync)[^\n]*--recursive/);

    const storage = JSON.parse(
      fs.readFileSync(
        path.join(
          process.cwd(),
          "ops",
          "iam",
          "frontend-production",
          "FrontendProductionStorage.json"
        ),
        "utf8"
      )
    ) as {
      Statement: {
        Sid: string;
        Action: string[];
        Resource: string[];
        Condition: Record<string, Record<string, unknown>>;
      }[];
    };
    const statement = (sid: string) => {
      const found = storage.Statement.find((entry) => entry.Sid === sid);
      if (!found) {
        throw new Error(`missing IAM statement ${sid}`);
      }
      return found;
    };
    const objects = `arn:aws:s3:::seize-web/${sharedStaticPrefix}/*`;
    expect(statement("ProductionSharedStaticCreateOnly")).toEqual(
      expect.objectContaining({
        Action: ["s3:PutObject"],
        Resource: [objects],
        Condition: expect.objectContaining({
          Null: { "s3:if-none-match": "false" },
        }),
      })
    );
    expect(statement("ProductionSharedStaticRead")).toEqual(
      expect.objectContaining({ Action: ["s3:GetObject"], Resource: [objects] })
    );
    expect(statement("ProductionSharedStaticListing")).toEqual(
      expect.objectContaining({
        Action: ["s3:ListBucket"],
        Resource: ["arn:aws:s3:::seize-web"],
        Condition: expect.objectContaining({
          StringLike: { "s3:prefix": [`${sharedStaticPrefix}/*`] },
        }),
      })
    );
    // Nothing may delete or replace shared objects.
    for (const entry of storage.Statement) {
      if (
        entry.Resource.some((resource) =>
          resource.includes("/web_build/shared/")
        )
      ) {
        expect(entry.Action).not.toContain("s3:DeleteObject");
        expect(entry.Action).not.toContain("s3:PutObjectAcl");
      }
    }
  });
});
