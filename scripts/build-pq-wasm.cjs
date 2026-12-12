#!/usr/bin/env node
/**
 * Builds the SLH-DSA-SHAKE-128s WebAssembly module (native/pq-wasm) that
 * signs and verifies encrypted chat device approvals.
 *
 * 1. cargo build --release --lib --target wasm32-unknown-unknown, with
 *    --remap-path-prefix so no local filesystem path reaches the binary;
 * 2. wasm-bindgen --target web into lib/e2ee/pq/wasm/generated/;
 * 3. moves the .wasm to public/e2ee/pq-wasm-<first 16 hex of sha256>.wasm
 *    (older hashed files are deleted);
 * 4. bundles the signing worker (lib/e2ee/pq/pq.worker.ts and its imports,
 *    the glue and the wasm manifest included) with esbuild into
 *    public/e2ee/pq-worker-<first 16 hex of sha256>.js, and writes
 *    lib/e2ee/pq/wasm/manifest.ts naming both files. The worker is served
 *    from the app's own origin: a worker script must share the page's
 *    origin, and Next's own worker chunk comes from the asset CDN in
 *    production builds (ASSETS_FROM_S3).
 *
 * Requirements: the Rust toolchain pinned in native/pq-wasm/rust-toolchain.toml
 * and wasm-bindgen-cli of the exact version locked in native/pq-wasm/Cargo.lock.
 * Optional: --wasm-opt runs binaryen's wasm-opt -O3 if it is on PATH.
 * --worker-only skips steps 1-3 and bundles the worker against the module
 * the manifest names (after a change to the worker or its imports).
 * --check-worker writes nothing: it fails when the committed worker bundle
 * is not what its sources bundle to now.
 *
 * Usage: 6529 run build:pq-wasm [--wasm-opt]
 *        6529 run build:pq-worker
 */
const { spawnSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const zlib = require("node:zlib");

const ROOT = path.resolve(__dirname, "..");
const CRATE = path.join(ROOT, "native", "pq-wasm");
const GENERATED = path.join(ROOT, "lib", "e2ee", "pq", "wasm", "generated");
const MANIFEST = path.join(ROOT, "lib", "e2ee", "pq", "wasm", "manifest.ts");
const PUBLIC_DIR = path.join(ROOT, "public", "e2ee");
const OUT_NAME = "pq_wasm";
const PUBLIC_PREFIX = "pq-wasm-";
const WORKER_ENTRY = path.join(ROOT, "lib", "e2ee", "pq", "pq.worker.ts");
const WORKER_PREFIX = "pq-worker-";

function fail(message) {
  if (require.main !== module) {
    throw new Error(`[build-pq-wasm] ${message}`);
  }
  console.error(`[build-pq-wasm] ${message}`);
  process.exit(1);
}

function log(message) {
  console.log(`[build-pq-wasm] ${message}`);
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: CRATE,
    stdio: "inherit",
    shell: false,
    ...options,
  });
  if (result.error) {
    fail(`${command} failed to start: ${result.error.message}`);
  }
  if (result.status !== 0) {
    fail(`${command} ${args.join(" ")} exited with ${result.status}`);
  }
}

function capture(command, args) {
  const result = spawnSync(command, args, { cwd: CRATE, encoding: "utf8" });
  if (result.error || result.status !== 0) {
    return null;
  }
  return result.stdout.trim();
}

function lockedWasmBindgenVersion() {
  const lock = fs.readFileSync(path.join(CRATE, "Cargo.lock"), "utf8");
  const match = lock.match(/name = "wasm-bindgen"\r?\nversion = "([^"]+)"/);
  if (!match) {
    fail("wasm-bindgen is not in native/pq-wasm/Cargo.lock");
  }
  return match[1];
}

function remapFlags() {
  const home = os.homedir();
  const cargoHome = process.env["CARGO_HOME"] || path.join(home, ".cargo");
  const rustupHome = process.env["RUSTUP_HOME"] || path.join(home, ".rustup");
  // rustc applies the last matching prefix, so list general before specific.
  const pairs = [
    [home, "/home"],
    [rustupHome, "/rustup"],
    [cargoHome, "/cargo"],
    [ROOT, "/repo"],
    [CRATE, "/pq-wasm"],
  ];
  const flags = [];
  for (const [from, to] of pairs) {
    flags.push(`--remap-path-prefix=${from}=${to}`);
  }
  return flags;
}

function buildWasm() {
  const extra = remapFlags();
  const existing = process.env["CARGO_ENCODED_RUSTFLAGS"];
  const encoded = [
    ...(existing ? existing.split("\u001f") : []),
    ...extra,
  ].join("\u001f");
  log("cargo build --release --lib --target wasm32-unknown-unknown");
  run(
    "cargo",
    [
      "build",
      "--release",
      "--lib",
      "--locked",
      "--target",
      "wasm32-unknown-unknown",
    ],
    {
      env: {
        ...process.env,
        CARGO_ENCODED_RUSTFLAGS: encoded,
        RUSTFLAGS: "",
      },
    }
  );
  return path.join(
    CRATE,
    "target",
    "wasm32-unknown-unknown",
    "release",
    `${OUT_NAME}.wasm`
  );
}

function runWasmBindgen(input) {
  const wanted = lockedWasmBindgenVersion();
  const version = capture("wasm-bindgen", ["--version"]);
  if (!version) {
    fail(
      `wasm-bindgen not found. Install it: cargo install wasm-bindgen-cli --version ${wanted} --locked`
    );
  }
  if (!version.endsWith(` ${wanted}`)) {
    fail(`wasm-bindgen ${wanted} required (found "${version}")`);
  }
  fs.rmSync(GENERATED, { recursive: true, force: true });
  fs.mkdirSync(GENERATED, { recursive: true });
  log(`wasm-bindgen ${wanted} --target web`);
  run("wasm-bindgen", [
    "--target",
    "web",
    "--out-dir",
    GENERATED,
    "--out-name",
    OUT_NAME,
    input,
  ]);
}

/**
 * The web-target glue defaults to `new URL("pq_wasm_bg.wasm", import.meta.url)`
 * and fetches any URL or Request it is given. The loader always passes
 * verified bytes, and a bundler following that URL would ship a second,
 * unverified copy, so both paths become errors.
 */
function patchGlue() {
  const file = path.join(GENERATED, `${OUT_NAME}.js`);
  const source = fs.readFileSync(file, "utf8");
  const needle = `module_or_path = new URL('${OUT_NAME}_bg.wasm', import.meta.url);`;
  if (!source.includes(needle)) {
    fail("unexpected wasm-bindgen glue: default wasm URL not found");
  }
  const fetchBranch = "        module_or_path = fetch(module_or_path);";
  if (!source.includes(fetchBranch)) {
    fail("unexpected wasm-bindgen glue: URL fetch branch not found");
  }
  const badInput =
    "throw new Error('E2EE_PQ:BAD_INPUT: pass the verified wasm bytes to init');";
  // A URL or Request would make the glue fetch an unverified module itself.
  const patched = source
    .replace(needle, badInput)
    .replace(fetchBranch, `        ${badInput}`);
  if (patched.includes("import.meta")) {
    fail("generated glue still references import.meta");
  }
  if (patched.includes("fetch(")) {
    fail("generated glue still fetches");
  }
  const header =
    "// Generated by scripts/build-pq-wasm.cjs from native/pq-wasm (wasm-bindgen --target web).\n" +
    "// Do not edit. The default wasm URL and URL fetching are removed: pass verified bytes to init.\n";
  fs.writeFileSync(file, header + patched.replace(/\r\n/g, "\n"));
  const dts = path.join(GENERATED, `${OUT_NAME}.d.ts`);
  fs.writeFileSync(dts, fs.readFileSync(dts, "utf8").replace(/\r\n/g, "\n"));
}

function maybeWasmOpt(file) {
  if (!process.argv.includes("--wasm-opt")) {
    return;
  }
  const version = capture("wasm-opt", ["--version"]);
  if (!version) {
    fail("--wasm-opt given but wasm-opt is not on PATH");
  }
  log(`${version} -O3`);
  run("wasm-opt", [
    "-O3",
    "--enable-bulk-memory",
    "--enable-nontrapping-float-to-int",
    file,
    "-o",
    file,
  ]);
}

function assertNoLocalPaths(buffers) {
  const home = os.homedir();
  const user = path.basename(home);
  const needles = [
    "Users\\",
    "C:\\",
    "/home/",
    "Users/",
    home,
    home.replace(/\\/g, "/"),
  ];
  if (user && user.length >= 4) {
    needles.push(`${path.sep}${user}${path.sep}`, `/${user}/`);
  }
  for (const [name, buffer] of buffers) {
    const text = buffer.toString("latin1");
    for (const needle of needles) {
      if (needle && text.includes(needle)) {
        fail(
          `${name} contains a local path fragment (${JSON.stringify(needle)})`
        );
      }
    }
  }
}

/** Deletes `prefix*suffix` files in public/e2ee other than `keep`. */
function removeOlder(prefix, suffix, keep) {
  fs.mkdirSync(PUBLIC_DIR, { recursive: true });
  for (const entry of fs.readdirSync(PUBLIC_DIR)) {
    if (entry.startsWith(prefix) && entry.endsWith(suffix) && entry !== keep) {
      fs.rmSync(path.join(PUBLIC_DIR, entry));
    }
  }
}

/** The manifest entry of a public/e2ee file. */
function entryOf(fileName, bytes) {
  return {
    file: `/e2ee/${fileName}`,
    sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
    bytes: bytes.length,
  };
}

function manifestEntry(name, entry) {
  return (
    `export const ${name} = {\n` +
    `  file: "${entry.file}",\n` +
    `  sha256: "${entry.sha256}",\n` +
    `  bytes: ${entry.bytes},\n` +
    "} as const;\n"
  );
}

function writeManifest(wasm, worker) {
  fs.writeFileSync(
    MANIFEST,
    "// Generated by scripts/build-pq-wasm.cjs. Do not edit.\n" +
      "// The loader fetches `file` and checks `sha256` before instantiating.\n" +
      manifestEntry("PQ_WASM_MANIFEST", wasm) +
      "// The signing worker (pq.worker.ts bundled), started from this path.\n" +
      manifestEntry("PQ_WORKER_MANIFEST", worker)
  );
}

/** An entry of the committed manifest (for --worker-only, --check-worker). */
function readManifestEntry(name) {
  const source = fs.readFileSync(MANIFEST, "utf8");
  const match = source.match(
    new RegExp(
      `${name} = \\{\\s*file: "([^"]+)",\\s*sha256: "([0-9a-f]{64})",\\s*bytes: (\\d+),`
    )
  );
  if (!match) {
    fail(`lib/e2ee/pq/wasm/manifest.ts names no ${name}`);
  }
  return { file: match[1], sha256: match[2], bytes: Number(match[3]) };
}

/** The committed worker bundle is what its sources bundle to now. */
function checkWorker() {
  const entry = readManifestEntry("PQ_WORKER_MANIFEST");
  const bytes = bundleWorker();
  const committedPath = path.join(ROOT, "public", entry.file);
  const committed = fs.existsSync(committedPath)
    ? fs.readFileSync(committedPath)
    : null;
  const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
  if (
    committed === null ||
    !bytes.equals(committed) ||
    sha256 !== entry.sha256
  ) {
    fail(
      "public/e2ee holds a worker bundle that its sources no longer make: run 6529 run build:pq-worker"
    );
  }
  log(`${entry.file} matches its sources`);
}

/**
 * The worker as one ES module, from the sources as they stand: the same
 * bytes for the same sources and esbuild version (a Jest test rebuilds it
 * and compares it with the committed file).
 */
function bundleWorker() {
  const esbuild = require("esbuild");
  const result = esbuild.buildSync({
    absWorkingDir: ROOT,
    entryPoints: [WORKER_ENTRY],
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "es2022",
    charset: "utf8",
    legalComments: "none",
    // Names are kept (no renaming), so the output depends only on the code
    // the worker uses, and stays readable.
    minifyWhitespace: true,
    minifySyntax: true,
    sourcemap: false,
    write: false,
    logLevel: "silent",
  });
  const output = result.outputFiles[0];
  if (result.outputFiles.length !== 1 || !output) {
    fail("esbuild returned no single worker bundle");
  }
  const bytes = Buffer.from(output.contents);
  const text = bytes.toString("utf8");
  // The worker's name hashes its bytes, so it must not name itself.
  if (text.includes(WORKER_PREFIX)) {
    fail("the worker bundle names a pq-worker file");
  }
  if (text.includes("import.meta") || /\bimport\s*\(/.test(text)) {
    fail("the worker bundle loads code at run time");
  }
  return bytes;
}

function publishWorker(wasm) {
  const bytes = bundleWorker();
  const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
  const fileName = `${WORKER_PREFIX}${sha256.slice(0, 16)}.js`;
  assertNoLocalPaths([[fileName, bytes]]);
  removeOlder(WORKER_PREFIX, ".js", fileName);
  fs.writeFileSync(path.join(PUBLIC_DIR, fileName), bytes);
  writeManifest(wasm, entryOf(fileName, bytes));
  log(`public/e2ee/${fileName}`);
  log(`worker sha256 ${sha256}, ${bytes.length} bytes`);
}

function publish() {
  const bgWasm = path.join(GENERATED, `${OUT_NAME}_bg.wasm`);
  maybeWasmOpt(bgWasm);
  const bytes = fs.readFileSync(bgWasm);
  const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
  const fileName = `${PUBLIC_PREFIX}${sha256.slice(0, 16)}.wasm`;
  const glue = fs.readFileSync(path.join(GENERATED, `${OUT_NAME}.js`));
  assertNoLocalPaths([
    [fileName, bytes],
    [`${OUT_NAME}.js`, glue],
  ]);

  removeOlder(PUBLIC_PREFIX, ".wasm", fileName);
  fs.writeFileSync(path.join(PUBLIC_DIR, fileName), bytes);
  // The binary lives only in public/e2ee; drop the wasm-bindgen copies.
  fs.rmSync(bgWasm);
  fs.rmSync(path.join(GENERATED, `${OUT_NAME}_bg.wasm.d.ts`), { force: true });

  const wasm = entryOf(fileName, bytes);
  // The worker bundles the manifest's module entry: write that first.
  writeManifest(wasm, { file: "", sha256: "", bytes: 0 });

  const gzip = zlib.gzipSync(bytes, { level: 9 }).length;
  log(`public/e2ee/${fileName}`);
  log(`sha256 ${sha256}`);
  log(`size ${bytes.length} bytes raw, ${gzip} bytes gzip -9`);
  return wasm;
}

function main() {
  if (process.argv.includes("--check-worker")) {
    checkWorker();
    return;
  }
  if (process.argv.includes("--worker-only")) {
    publishWorker(readManifestEntry("PQ_WASM_MANIFEST"));
    return;
  }
  if (!fs.existsSync(path.join(CRATE, "Cargo.toml"))) {
    fail("native/pq-wasm/Cargo.toml not found");
  }
  const input = buildWasm();
  runWasmBindgen(input);
  patchGlue();
  publishWorker(publish());
}

if (require.main === module) {
  main();
}

module.exports = { bundleWorker };
