# pnpm and Socket Firewall Guide

## What changed

This repository now treats `pnpm` as the only supported project package
manager. The pinned version is declared in [`package.json`](../../../package.json)
through the `packageManager` field and is activated with Corepack.

Project dependency installs are expected to go through the repo wrapper, which
in turn runs Socket Firewall Free in wrapper mode.

The supported entrypoint is the repo-local `6529` command:

```bash
6529 bootstrap
6529 ci
6529 install:prod
6529 add <package>
6529 remove <package>
6529 update [package]
6529 audit
6529 audit:fix
6529 run dev
6529 run build
6529 staging
6529 run test
6529 run lint
```

Plain `pnpm install`, direct package-manager script execution, and unsupported
wrapper commands are intentionally rejected by the repo guard. Use
`6529 run <script>` for package.json scripts.

If you use the repo's `.envrc`, the local `bin/` directory is added to `PATH`
so the `6529` shorthand commands above work directly inside the repository.

## Local setup

Use Node.js 22.13 or newer with Corepack. CI uses Node.js 22.24.0. Run this
once on a fresh clone.

```bash
./bin/6529 bootstrap
```

`./bin/6529 bootstrap` is usually the only time you need the explicit path for
normal local setup. It removes the old managed global shim if one exists,
ensures Socket Firewall is installed with the real npm binary, activates the
repo-pinned pnpm version through Corepack, and adds a repo-scoped shell hook so
`6529` only resolves while you are inside this repository tree. Open a new
shell after running it, or activate it immediately in the current shell:

```bash
source <(./bin/6529 bootstrap --print-export)
```

### Public package policy

Dependencies come from public npm; no package token or private registry is required.

`6529 ci` is the normal deterministic installation path. It runs the secure
pnpm install with `--frozen-lockfile`, so routine setup cannot change
`pnpm-lock.yaml`. Bare `6529 install` and `6529 i` are rejected because they
are ambiguous between frozen setup and dependency mutation. The redundant
`6529 install:frozen` alias is also rejected so `6529 ci` remains the single
frozen-install vocabulary.

The public-package policy checks the committed `.npmrc`, public lockfile
resolutions and integrity, package command
arguments, and package-manager environment overrides before pnpm starts. It rejects
registry, credential, proxy, TLS, hook, and project-root overrides. Package
traffic stays behind Socket Firewall; no registry bypass is needed.

The three workspaces configure pnpm 11 in `pnpm-workspace.yaml`. They pin
exact versions on add, reject non-registry transitive sources, and fail on
a package manager version mismatch. The wrapper rejects external
`pnpm_config_*` settings and passes the reviewed registry, configuration and
optional CI store directory to pnpm. Installs use the project registry file
and a fresh config directory instead of the user or global settings.

After a lockfile change, refresh the matching workspace. The root install
leaves the other two dependency trees unchanged.

- App (`pnpm-lock.yaml`). Run `6529 ci`.
- API docs (`standalone/api-docs/pnpm-lock.yaml`). Run
  `6529 run api-docs:install`. The docs build also runs a frozen install.
- Review workspace (`.deepsec/pnpm-lock.yaml`). Run the following command
  from the repository root in Bash. It drops the launcher's user agent and
  shell settings and asks the same Socket runner to install the frozen lock
  in `.deepsec`.

```bash
6529 exec node --input-type=commonjs <<'NODE'
const { runSecurePnpm } = require("./scripts/run-secure-pnpm.cjs");
const environment = { ...process.env };
delete environment.npm_config_user_agent;
delete environment.npm_config_script_shell;
process.exitCode = runSecurePnpm({
  args: ["install", "--frozen-lockfile"],
  repositoryRoot: require("node:path").resolve(".deepsec"),
  pnpmBinary: process.env.npm_execpath,
  environment,
});
NODE
```

`verifyDepsBeforeRun: false` prevents `run` and `exec` from installing
dependencies outside Socket Firewall. The `error` setting would block the
PR planner and npm lockfile guard before dependencies exist. With `false`,
pnpm neither updates nor checks for stale dependencies before scripts. The
install runner removes the inherited `false` value before it validates other
settings and starts Socket.

The `useStderr: true` setting sends pnpm diagnostics to standard error. It
keeps standard output available for tools that emit JSON, including the
Playwright test inventory.

The repository's Bash and Windows command wrappers reject inherited settings
that turn automatic installs back on. An external Windows launcher that calls
pnpm directly runs before those checks. It must clear inherited
`pnpm_config_verify_deps_before_run` overrides before starting pnpm, including
case variants. Use the repository wrapper in CI.

Windows scripts that use Bash syntax, such as `6529 run dev:webpack`, need a
Bash shell. If your launcher sets `npm_config_script_shell`, pnpm 11 ignores it.
Set `pnpm_config_script_shell` to the absolute Git Bash executable path for
that script process only. Dependency commands reject shell overrides.

The removed release-request CLI has no special package pin, exemption or ban.
Any future addition follows the ordinary public dependency policy and review
process. Lockfile resolutions still require integrity hashes and public npm
tarballs, and this repository requires the `importers`, `packages` and
`snapshots` mappings.

The app, standalone API docs and review workspace explicitly set
`minimumReleaseAge: 0` so pnpm can resolve newly published fixes immediately.
The dependency risk report shows the publication time and age of changed
direct dependencies. A missing, invalid or future publication time still
blocks automatic merge eligibility. The report can suggest an otherwise
eligible development patch immediately. The read-only workflow cannot merge
a pull request. Registry, integrity, install-script and review checks
continue to apply.

To report or apply audit fixes, use the same secure wrapper path:

```bash
6529 audit
6529 audit:fix
```

The wrapper also accepts `6529 audit --prod --audit-level=high` (optionally
with `--json`). The weekly **Dependency Audit** GitHub Actions workflow runs it
against the lockfile and fails when a production package has a high or critical
advisory with a published fix; advisories with no fix yet are listed in the run
summary without failing it. `pnpm audit --ignore` and `--ignore-unfixable` stay
blocked because they write `auditConfig` into `pnpm-workspace.yaml`.

For an intentional dependency update, use:

```bash
6529 update [package]
```

After bootstrap, prefer the bare `6529` command for day-to-day work while you
are inside this repository. Outside the repo, `6529` should remain unavailable.
The repo-local `./bin/6529` entrypoint is still appropriate for cases like
fresh-clone staging and the PM2 entrypoint below.

For staging refreshes from a fresh clone, use the repo-local wrapper path
explicitly:

```bash
./bin/6529 staging
```

## Day-to-day commands

For a local production-style start from the repo root:

```bash
6529 run start
```

For staging PM2, launch through bash so PM2 does not try to execute the shell
wrapper as JavaScript:

```bash
pm2 start bash --name=6529seize -- -lc 'cd /path/to/repo && ./bin/6529 run start:standalone'
```

If a new dependency needs an install/build script, add it to `allowBuilds` in
`pnpm-workspace.yaml` and `ALLOWED_BUILD_DEPENDENCIES` in
`scripts/public-package-policy.cjs` in the same reviewed pull request. Then run
`6529 ci`. Build approvals are never accepted automatically.

## GitHub workflow helpers

This repository also includes helper commands in `bin/` for GitHub Actions and
production deploy operations. If the repo `.envrc` is allowed, `bin/` is added
to `PATH` while you are inside this repository.

### `ghruns`

`ghruns` lists recent GitHub Actions runs for this repository:

```bash
ghruns
```

It is scoped to:

```bash
gh run list -R "6529-Collections/6529seize-frontend"
```

In an interactive terminal, `ghruns` opens a live dashboard. It refreshes every
5 seconds, keeps the same repository scope, and accepts the usual
`gh run list` filters such as `--branch`, `--workflow`, `--status`, and `-L`.

Dashboard controls:

- `Up` / `Down` moves through recent runs.
- `Enter` opens `gh run watch` for the highlighted run.
- `r` refreshes immediately.
- `q` quits.

The helper falls back to plain `gh run list` output in non-interactive shells
and when output-formatting flags such as `--json`, `--jq`, or `--template` are
used.

### `ghdeploy`

`ghdeploy` triggers the production deploy workflow from a clean, upstream-synced
`main` branch:

```bash
ghdeploy
```

Run it from the repository root while checked out on `main`. The production
workflow has a hard guard that rejects every non-`main` ref. Before triggering
`.github/workflows/build-upload-deploy-prod.yml`, `ghdeploy` checks that:

- the current branch is not detached and should be `main` for production
- the working tree is fully clean, including no untracked files
- the current branch has an upstream
- the current branch is exactly in sync with its upstream after a fetch

If those checks pass, it asks for confirmation before running the production
workflow against `main`.

For staging/production merges, deployment workflows, backend ordering, and
automatic validation, use [Deployment](deployment.md).

## Guardrails in this repo

- [`package.json`](../../../package.json) pins `pnpm@11.29.1`.
- [`package.json`](../../../package.json) has a `preinstall` guard that rejects `npm`, `yarn`, and insecure `pnpm install`.
- [`scripts/require-6529-command.cjs`](../../../scripts/require-6529-command.cjs) rejects repo script execution unless it came through `6529`.
- [`scripts/assert-no-package-lock.cjs`](../../../scripts/assert-no-package-lock.cjs) fails if `package-lock.json` reappears.
- Helper scripts, Playwright, worktree tooling, staging scripts, and PM2 docs now use pnpm.
- Production CI builds the Elastic Beanstalk bundle with pnpm, uploads
  `/_next/static` assets to S3/CloudFront, and packages a standalone runtime
  bundle for Elastic Beanstalk.

## Elastic Beanstalk deployment model

The production workflow now:

1. Installs the repo-pinned pnpm version in CI.
2. Installs dependencies through `sfw pnpm install --frozen-lockfile`.
   In CI, the workflow passes the Socket action's absolute `firewall-path-binary`
   output as `SFW_BIN` so the secure install wrapper does not rely on PATH lookup.
3. Builds the app.
4. Packages `package.zip` from the standalone build output, including:
   `.next/standalone`, `.next/static`, `public/`, `Procfile`,
   `.ebextensions/`, and `.platform/`.
5. Publishes new `target/_next/static` files to the shared static prefix and
   uploads `package.zip` to S3 under the build version path (see
   [Production static assets](deployment.md#production-static-assets)).
6. Ensures the Elastic Beanstalk application version for the commit SHA exists.
   If a previous failed attempt already created the version with the expected
   S3 source bundle, the workflow reuses it and continues the deploy. If the
   label points at a different source bundle, the workflow fails instead of
   automatically replacing a potentially live production version label.

At deploy time, [`runtime-bundle.config`](../../../.ebextensions/runtime-bundle.config)
restores the real `package.json`, verifies the standalone runtime bundle, and
Elastic Beanstalk starts the app through the top-level `Procfile`, which runs
`PORT=3001 HOSTNAME=0.0.0.0 node server.js`.

[`01-bypass-eb-npm-install.sh`](../../../.platform/hooks/prebuild/01-bypass-eb-npm-install.sh)
is part of that model. It temporarily swaps in a tiny placeholder
`package.json` so Elastic Beanstalk's default Node platform install step
becomes a no-op. The real `package.json` is restored later in the deploy by
[`runtime-bundle.config`](../../../.ebextensions/runtime-bundle.config).

## Socket Firewall Free limitations

Socket Firewall Free is still wrapper mode. That means:

- It only protects commands that are actually prefixed with `sfw`.
- It blocks confirmed malware, but AI-flagged packages may only warn.
- It does not provide true centralized enforcement by itself.
- It does not inspect private/custom registries in Free mode. This repository
  now uses the public npm registry only.
- It cannot block already-cached artifacts when no network request is made.

Because of those limits, the strongest enforcement in this repo comes from:

- standardizing commands on `pnpm`
- rejecting `npm`/`yarn` installs
- making CI the build authority for the deployed app bundle
- shipping the standalone runtime bundle directly instead of reconstructing
  runtime dependencies on Elastic Beanstalk

## When Enterprise is needed

Use Socket Firewall Enterprise if you need any of the following:

- centrally managed policy with API-backed configuration
- support for private/custom registries
- configurable behavior for warnings vs blocking
- service/proxy mode so traffic is forced through a managed Socket-controlled path
- org-wide enforcement that does not rely on every user remembering to type `sfw`
