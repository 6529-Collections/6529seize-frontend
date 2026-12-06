import { accessSync, constants, realpathSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const docsDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);
export const repoRoot = path.resolve(docsDir, "../..");

/**
 * The pnpm binary that `6529 run` launched this script with. The secure
 * runner needs that absolute path; it never falls back to a PATH lookup.
 */
function resolvePnpmBinary() {
  const candidate = process.env["npm_execpath"];
  if (!candidate || !path.isAbsolute(candidate)) {
    throw new Error(
      "Run this through `6529 run api-docs:<command>` so pnpm passes its own path."
    );
  }
  const binary = realpathSync(candidate);
  accessSync(binary, constants.X_OK);
  return binary;
}

/**
 * `pnpm run` hands its own config to child scripts as `npm_config_*`, which
 * the package policy refuses as overrides. Those values describe the app's
 * run, not the docs install, so the docs install starts without them.
 */
function installEnvironment() {
  const environment = {};
  for (const [key, value] of Object.entries(process.env)) {
    const normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (
      normalizedKey.startsWith("npmconfig") &&
      normalizedKey !== "npmconfigstoredir"
    ) {
      continue;
    }
    environment[key] = value;
  }
  return environment;
}

/**
 * Installs the docs dependencies through the same Socket Firewall and
 * public-package policy as `6529 ci`, with the docs folder as its own root.
 */
export function installDocsDependencies({ frozen = true } = {}) {
  const result = spawnSync(
    process.execPath,
    [
      path.join(repoRoot, "scripts/run-secure-pnpm.cjs"),
      "--seize-secure-repository-root",
      docsDir,
      "--seize-secure-pnpm-binary",
      resolvePnpmBinary(),
      "--",
      "install",
      ...(frozen ? ["--frozen-lockfile"] : []),
    ],
    { cwd: repoRoot, env: installEnvironment(), stdio: "inherit" }
  );
  if (result.status !== 0) {
    throw new Error(`Docs dependency install failed (${result.status}).`);
  }
}
