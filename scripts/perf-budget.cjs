#!/usr/bin/env node
"use strict";

// First-load JavaScript budget.
//
// Reads a finished production build (`.next`) and sums the compressed size of
// the JavaScript each tracked entry downloads on first load, then compares the
// sums with the checked-in budget (scripts/perf-budget.json).
//
//   6529 run perf:budget                  -> check against the budget (CI mode)
//   6529 run perf:budget --update         -> rewrite the budget from this build
//   6529 run perf:budget --report <file>  -> also write the measurement as JSON
//   6529 run perf:budget --next-dir <dir> -> read another build directory
//
// What is measured:
//   - root: build-manifest `rootMainFiles` plus the root layout's client entry
//     files. Every page downloads these. Turbopack writes client reference
//     manifests per page only; the root layout is an entry inside each one,
//     named with the same project prefix as that page's own entry.
//   - each route: `rootMainFiles` plus every client entry file listed in the
//     route's `page_client-reference-manifest.js` (root layout, boundaries,
//     nested layouts and the page). Lazy `import()`/`next/dynamic` chunks are
//     not first-load and are not counted.
//
// What the numbers mean: each file is compressed on its own (gzip level 9,
// brotli quality 11) and the sizes are summed. That is a stable, repeatable
// gate for comparing builds, not the bytes a visitor receives: the CDN's
// compression level, HTTP framing and the browser cache all differ.
//
// Rules enforced by the check:
//   - gzip or brotli bytes above budget + tolerance fail the check.
//   - Bytes below budget - tolerance pass with a stale-budget warning; lower
//     the budget in the same PR with `--update` so the win sticks.
//   - A tracked route missing from the build fails; a renamed or removed route
//     must update the budget file in the same PR.
//
// Next.js 16 with Turbopack no longer prints "First Load JS" in `next build`,
// so this check is the only place a first-load regression becomes visible.

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const zlib = require("node:zlib");

const SCHEMA_VERSION = 1;
const DEFAULT_BUDGET_PATH = path.join(__dirname, "perf-budget.json");
const PROJECT_ENTRY_PREFIX = "[project]/";
const ROOT_TARGET_ID = "root";
const MEASURED_FIELDS = Object.freeze(["gzip_bytes", "brotli_bytes"]);

function normalizeAssetPath(file) {
  const value = String(file).replaceAll("\\", "/");
  // Entries are build-relative ("static/chunks/x.js"), "/_next/"-prefixed or,
  // with an asset prefix, absolute URLs. The build directory always holds the
  // file under "static/".
  const index = value.indexOf("static/");
  if (index < 0) {
    throw new Error(`Unexpected client asset path in build manifest: ${file}`);
  }
  return value.slice(index);
}

function readJson(filePath, label) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`${label} is missing: ${filePath}`);
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (error) {
    throw new Error(
      `${label} is not valid JSON: ${filePath}: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
  }
}

function readRootMainFiles(nextDir) {
  const manifest = readJson(
    path.join(nextDir, "build-manifest.json"),
    "Build manifest (run a production build first)"
  );
  if (
    !Array.isArray(manifest.rootMainFiles) ||
    manifest.rootMainFiles.length === 0
  ) {
    throw new Error("Build manifest has no rootMainFiles.");
  }
  return manifest.rootMainFiles.map(normalizeAssetPath);
}

function readClientReferenceManifest(nextDir, route) {
  const manifestPath = path.join(
    nextDir,
    "server",
    "app",
    ...route.split("/"),
    "page_client-reference-manifest.js"
  );
  if (!fs.existsSync(manifestPath)) {
    throw new Error(
      `Tracked route "${route}" has no client reference manifest ` +
        `(${path.relative(nextDir, manifestPath)}). If the route moved or was ` +
        "removed, update scripts/perf-budget.json in the same change."
    );
  }
  // The manifest is a script that assigns globalThis.__RSC_MANIFEST[...].
  // It is this repository's own build output, so it is trusted input. The vm
  // context only keeps its globals out of this process; vm is not a security
  // boundary, so never point this script at a build from an untrusted source.
  const sandbox = {};
  sandbox.globalThis = sandbox;
  vm.runInNewContext(fs.readFileSync(manifestPath, "utf8"), sandbox, {
    filename: manifestPath,
    timeout: 5000,
  });
  const manifests = Object.values(sandbox.__RSC_MANIFEST ?? {});
  if (manifests.length !== 1 || !manifests[0]?.entryJSFiles) {
    throw new Error(
      `Client reference manifest for "${route}" has an unexpected shape.`
    );
  }
  return manifests[0];
}

// Turbopack names client entries by project-relative path, prefixed with the
// project folder(s) when its root is a parent directory. The page's own entry
// carries the same prefix as the root layout, so the root layout key is exact
// and a nested `app/.../layout` can never be mistaken for it.
function rootLayoutEntryKey(entryJSFiles, route) {
  const pageSuffix = `app/${route}/page`;
  const pageKey = Object.keys(entryJSFiles).find(
    (key) =>
      key.startsWith(PROJECT_ENTRY_PREFIX) &&
      (key === `${PROJECT_ENTRY_PREFIX}${pageSuffix}` ||
        key.endsWith(`/${pageSuffix}`))
  );
  if (!pageKey) {
    throw new Error(
      `Client reference manifest for "${route}" has no page entry ending in ${pageSuffix}.`
    );
  }
  return `${pageKey.slice(0, pageKey.length - pageSuffix.length)}app/layout`;
}

function createAssetSizer(nextDir) {
  // Each file is compressed once per run, however many targets include it.
  const cache = new Map();
  const sizeOf = function sizeOf(relativePath) {
    const cached = cache.get(relativePath);
    if (cached) {
      return cached;
    }
    const filePath = path.join(nextDir, ...relativePath.split("/"));
    if (!fs.existsSync(filePath)) {
      throw new Error(`Client asset listed in a manifest is missing: ${filePath}`);
    }
    const bytes = fs.readFileSync(filePath);
    const size = {
      raw_bytes: bytes.length,
      gzip_bytes: zlib.gzipSync(bytes, { level: 9 }).length,
      brotli_bytes: zlib.brotliCompressSync(bytes, {
        params: {
          [zlib.constants.BROTLI_PARAM_QUALITY]: 11,
          [zlib.constants.BROTLI_PARAM_SIZE_HINT]: bytes.length,
        },
      }).length,
    };
    cache.set(relativePath, size);
    return size;
  };
  sizeOf.fileCount = () => cache.size;
  return sizeOf;
}

function sumFiles(files, sizeOf) {
  const sorted = [...files].sort();
  const totals = { chunks: sorted.length, raw_bytes: 0, gzip_bytes: 0, brotli_bytes: 0 };
  for (const file of sorted) {
    const size = sizeOf(file);
    totals.raw_bytes += size.raw_bytes;
    totals.gzip_bytes += size.gzip_bytes;
    totals.brotli_bytes += size.brotli_bytes;
  }
  return totals;
}

function validateBudget(budget) {
  if (budget?.schema_version !== SCHEMA_VERSION) {
    throw new Error(
      `Budget schema_version ${budget?.schema_version} does not match the ` +
        `script schema_version ${SCHEMA_VERSION}.`
    );
  }
  const tolerance = budget.tolerance;
  if (
    !tolerance ||
    !(tolerance.ratio >= 0 && tolerance.ratio < 1) ||
    !(Number.isInteger(tolerance.min_bytes) && tolerance.min_bytes >= 0)
  ) {
    throw new Error("Budget tolerance needs ratio in [0, 1) and integer min_bytes.");
  }
  if (!Array.isArray(budget.targets) || budget.targets.length === 0) {
    throw new Error("Budget has no targets.");
  }
  const ids = new Set();
  for (const target of budget.targets) {
    if (typeof target.id !== "string" || !target.id || ids.has(target.id)) {
      throw new Error(`Budget target id is missing or duplicated: ${target.id}`);
    }
    ids.add(target.id);
    const isRoot = target.id === ROOT_TARGET_ID;
    if (isRoot ? target.route !== null : typeof target.route !== "string") {
      throw new Error(
        `Budget target "${target.id}" needs ${
          isRoot ? "route: null" : "a route under app/"
        }.`
      );
    }
    if (typeof target.route === "string" && target.route.startsWith("/")) {
      throw new Error(
        `Budget target "${target.id}" route must be relative to app/ (no leading slash).`
      );
    }
  }
  if (!ids.has(ROOT_TARGET_ID)) {
    throw new Error(`Budget must track the "${ROOT_TARGET_ID}" baseline.`);
  }
  if (budget.targets.every((target) => target.route === null)) {
    throw new Error("Budget needs at least one route target.");
  }
}

function measure({ nextDir, budget }) {
  validateBudget(budget);
  const rootMainFiles = readRootMainFiles(nextDir);
  const sizeOf = createAssetSizer(nextDir);
  const rootFiles = new Set(rootMainFiles);
  const routeFiles = new Map();

  for (const target of budget.targets) {
    if (target.route === null) {
      continue;
    }
    const manifest = readClientReferenceManifest(nextDir, target.route);
    const rootLayoutKey = rootLayoutEntryKey(
      manifest.entryJSFiles,
      target.route
    );
    if (!manifest.entryJSFiles[rootLayoutKey]) {
      throw new Error(
        `Client reference manifest for "${target.route}" has no root layout entry ${rootLayoutKey}.`
      );
    }
    const files = new Set(rootMainFiles);
    for (const [entry, list] of Object.entries(manifest.entryJSFiles)) {
      for (const file of list) {
        const normalized = normalizeAssetPath(file);
        files.add(normalized);
        if (entry === rootLayoutKey) {
          rootFiles.add(normalized);
        }
      }
    }
    routeFiles.set(target.id, files);
  }

  const targets = {};
  const targetFiles = {};
  for (const target of budget.targets) {
    const files =
      target.route === null ? rootFiles : routeFiles.get(target.id);
    targets[target.id] = sumFiles(files, sizeOf);
    targetFiles[target.id] = [...files]
      .map((file) => ({ file, ...sizeOf(file) }))
      .sort(
        (a, b) => b.brotli_bytes - a.brotli_bytes || a.file.localeCompare(b.file)
      );
  }
  return { targets, files: sizeOf.fileCount(), targetFiles };
}

function toleranceFor(budgetBytes, tolerance) {
  return Math.max(tolerance.min_bytes, Math.ceil(budgetBytes * tolerance.ratio));
}

function compare(budget, measurement) {
  validateBudget(budget);
  const rows = [];
  const failures = [];
  const warnings = [];

  for (const target of budget.targets) {
    const actual = measurement.targets[target.id];
    if (!actual) {
      failures.push(`${target.id}: no measurement was produced.`);
      continue;
    }
    const row = { id: target.id, label: target.label ?? target.id, route: target.route, chunks: actual.chunks };
    let status = "ok";
    for (const field of MEASURED_FIELDS) {
      const limit = target[field];
      if (!(Number.isInteger(limit) && limit > 0)) {
        failures.push(
          `${target.id}: budget ${field} is missing. Run ` +
            "`6529 run perf:budget --update` after a production build."
        );
        status = "fail";
        continue;
      }
      const slack = toleranceFor(limit, budget.tolerance);
      const value = actual[field];
      row[field] = { budget: limit, actual: value, delta: value - limit };
      if (value > limit + slack) {
        status = "fail";
        failures.push(
          `${target.id} (${row.label}): ${field} ${formatBytes(value)} exceeds the ` +
            `budget ${formatBytes(limit)} by ${formatBytes(value - limit)} ` +
            `(tolerance ${formatBytes(slack)}).`
        );
      } else if (value < limit - slack && status === "ok") {
        status = "stale budget";
      }
    }
    if (status === "stale budget") {
      warnings.push(
        `${target.id} (${row.label}) is below its budget. Lock in the win: run ` +
          "`6529 run perf:budget --update` after a production build and commit " +
          "scripts/perf-budget.json in this PR."
      );
    }
    row.status = status;
    rows.push(row);
  }
  return { rows, failures, warnings };
}

function updateBudget(budget, measurement) {
  validateBudget(budget);
  return {
    ...budget,
    targets: budget.targets.map((target) => {
      const actual = measurement.targets[target.id];
      if (!actual) {
        throw new Error(`${target.id}: no measurement was produced.`);
      }
      return {
        ...target,
        chunks: actual.chunks,
        gzip_bytes: actual.gzip_bytes,
        brotli_bytes: actual.brotli_bytes,
      };
    }),
  };
}

function formatBytes(bytes) {
  const sign = bytes < 0 ? "-" : "";
  return `${sign}${(Math.abs(bytes) / 1024).toFixed(1)} KiB`;
}

function formatDelta(bytes) {
  return bytes > 0 ? `+${formatBytes(bytes)}` : formatBytes(bytes);
}

// Lists one target's first-load files, largest first, so a change in the
// total can be traced to the files that grew, using CI job logs alone.
function renderFileList(budget, measurement, targetId) {
  const target = budget.targets.find((item) => item.id === targetId);
  const files = measurement.targetFiles[targetId];
  if (!target || !files) {
    throw new Error(`perf-budget: --list-files names an unknown target ${targetId}.`);
  }
  const total = measurement.targets[targetId];
  const lines = [
    "",
    `### ${target.label ?? target.id} files`,
    "",
    `${files.length} files, ${formatBytes(total.brotli_bytes)} brotli, largest first.`,
    "",
    "| File | Brotli | Gzip | Raw |",
    "|---|---:|---:|---:|",
    ...files.map(
      (item) =>
        `| \`${item.file}\` | ${formatBytes(item.brotli_bytes)} | ${formatBytes(item.gzip_bytes)} | ${formatBytes(item.raw_bytes)} |`
    ),
  ];
  return `${lines.join("\n")}\n`;
}

function renderMarkdown(result) {
  const lines = [
    "## First-load JavaScript budget",
    "",
    "| Target | Route | Chunks | Brotli (budget) | Brotli delta | Gzip (budget) | Gzip delta | Status |",
    "|---|---|---:|---:|---:|---:|---:|---|",
  ];
  for (const row of result.rows) {
    const br = row.brotli_bytes;
    const gz = row.gzip_bytes;
    lines.push(
      `| ${row.label} | ${row.route === null ? "every page" : `\`${row.route}\``} | ${row.chunks} | ` +
        `${br ? `${formatBytes(br.actual)} (${formatBytes(br.budget)})` : "n/a"} | ${br ? formatDelta(br.delta) : "n/a"} | ` +
        `${gz ? `${formatBytes(gz.actual)} (${formatBytes(gz.budget)})` : "n/a"} | ${gz ? formatDelta(gz.delta) : "n/a"} | ${row.status} |`
    );
  }
  if (result.failures.length > 0) {
    lines.push("", "### Over budget", "", ...result.failures.map((line) => `- ${line}`));
  }
  if (result.warnings.length > 0) {
    lines.push("", "### Budget can be lowered", "", ...result.warnings.map((line) => `- ${line}`));
  }
  lines.push(
    "",
    "Sizes are per-file gzip (level 9) and brotli (quality 11) sums of first-load JavaScript from `.next`. " +
      "Raise a budget only in a reviewed change that explains the new bytes."
  );
  return `${lines.join("\n")}\n`;
}

function parseArgs(argv) {
  const options = { update: false, report: null, nextDir: ".next", budgetPath: DEFAULT_BUDGET_PATH, listFiles: "root" };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--") {
      continue;
    }
    if (argument === "--update") {
      options.update = true;
    } else if (
      argument === "--report" ||
      argument === "--next-dir" ||
      argument === "--budget" ||
      argument === "--list-files"
    ) {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) {
        throw new Error(`perf-budget: ${argument} needs a value.`);
      }
      index += 1;
      if (argument === "--report") options.report = value;
      if (argument === "--next-dir") options.nextDir = value;
      if (argument === "--budget") options.budgetPath = value;
      if (argument === "--list-files") options.listFiles = value === "none" ? null : value;
    } else {
      throw new Error(
        `perf-budget: unknown argument ${argument}; use --update, --report <file>, --next-dir <dir>, --budget <file> or --list-files <target|none>.`
      );
    }
  }
  return options;
}

function run(argv, { cwd = process.cwd(), stdout = process.stdout, env = process.env } = {}) {
  const options = parseArgs(argv);
  const nextDir = path.resolve(cwd, options.nextDir);
  const budgetPath = path.resolve(cwd, options.budgetPath);
  const budget = readJson(budgetPath, "Performance budget");
  validateBudget(budget);
  const startedAt = Date.now();
  const measurement = measure({ nextDir, budget });
  const elapsedSeconds = ((Date.now() - startedAt) / 1000).toFixed(1);

  if (options.report) {
    const reportPath = path.resolve(cwd, options.report);
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });
    fs.writeFileSync(
      reportPath,
      `${JSON.stringify({ schema_version: SCHEMA_VERSION, targets: measurement.targets, files: measurement.files }, null, 2)}\n`
    );
  }

  if (options.update) {
    const next = updateBudget(budget, measurement);
    fs.writeFileSync(budgetPath, `${JSON.stringify(next, null, 2)}\n`);
    stdout.write(`Updated ${path.relative(cwd, budgetPath)} from ${path.relative(cwd, nextDir)}.\n`);
    for (const target of next.targets) {
      stdout.write(
        `  ${target.id.padEnd(10)} ${String(target.chunks).padStart(4)} chunks  ` +
          `br ${formatBytes(target.brotli_bytes).padStart(12)}  gzip ${formatBytes(target.gzip_bytes).padStart(12)}\n`
      );
    }
    return 0;
  }

  const result = compare(budget, measurement);
  const fileList = options.listFiles
    ? renderFileList(budget, measurement, options.listFiles)
    : "";
  // Measurement only: exact root bytes, for a per-PR delta finer than 0.1 KiB.
  const rootTotal = measurement.targets.root;
  const rootBytes = `
ROOTBYTES brotli=${rootTotal.brotli_bytes} gzip=${rootTotal.gzip_bytes} raw=${rootTotal.raw_bytes}
`;
  const markdown = `${renderMarkdown(result)}${fileList}${rootBytes}
Compressed ${measurement.files} files in ${elapsedSeconds}s.
`;
  stdout.write(markdown);
  if (env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(env.GITHUB_STEP_SUMMARY, markdown);
  }
  return result.failures.length > 0 ? 1 : 0;
}

if (require.main === module) {
  try {
    process.exitCode = run(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}

module.exports = {
  rootLayoutEntryKey,
  SCHEMA_VERSION,
  compare,
  measure,
  normalizeAssetPath,
  parseArgs,
  renderFileList,
  renderMarkdown,
  run,
  toleranceFor,
  updateBudget,
  validateBudget,
};
