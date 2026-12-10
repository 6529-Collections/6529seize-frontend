#!/usr/bin/env node
/**
 * Builds the snapshot behind /ai/models/pinned from a checkout of the
 * public 6529-ai repository at one commit:
 *
 *   node scripts/ai-page/build-pinned-models.mjs <6529-ai checkout> [commit]
 *
 * It reads pins/registry/index.json, every manifest under
 * pins/registry/manifests/, pins/ipfs.tsv, pins/registry/left-out.tsv and
 * crates/ai-models/src/registry.rs with `git show <commit>:<path>`, so the
 * checkout's working tree is never read or changed. It writes
 * lib/ai-page/content/pinned/pinned.json (the page) and files.json (each
 * entry's files, read only when a row opens). Replace both as a whole.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [repo, commitArg = "origin/main"] = process.argv.slice(2);
if (!repo) {
  console.error(
    "usage: node scripts/ai-page/build-pinned-models.mjs <6529-ai checkout> [commit]"
  );
  process.exit(2);
}

const git = (...args) =>
  execFileSync("git", ["-C", repo, ...args], {
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
const commit = git("rev-parse", commitArg).trim();
const commitDate = git("show", "-s", "--format=%cI", commit).trim();
const show = (file) => git("show", `${commit}:${file}`);
const showBytes = (file) =>
  execFileSync("git", ["-C", repo, "show", `${commit}:${file}`], {
    maxBuffer: 64 * 1024 * 1024,
  });

// The index's CID: a CIDv1, raw codec, sha2-256 multihash, in base32.
function rawCid(bytes) {
  const digest = createHash("sha256").update(bytes).digest();
  const cid = Buffer.concat([Buffer.from([0x01, 0x55, 0x12, 0x20]), digest]);
  const alphabet = "abcdefghijklmnopqrstuvwxyz234567";
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of cid) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += alphabet[(value << (5 - bits)) & 31];
  }
  return `b${out}`;
}

const indexBytes = showBytes("pins/registry/index.json");
const index = JSON.parse(indexBytes.toString("utf8"));

// The models the service refuses by name, from crates/ai-models: an engine
// that stops as it starts them, or a speech route that can't speak them.
const registryRs = show("crates/ai-models/src/registry.rs");
function namesIn(constName) {
  const start = registryRs.indexOf(`pub const ${constName}`);
  const end = registryRs.indexOf("];", start);
  if (start < 0 || end < 0) {
    throw new Error(`${constName} not found in registry.rs`);
  }
  const names = [
    ...registryRs.slice(start, end).matchAll(/\(\s*"([^"]+)",/g),
  ].map((m) => m[1]);
  if (names.length === 0) {
    throw new Error(`${constName} names no model in registry.rs`);
  }
  return names;
}
const refusedByName = new Set([
  ...namesIn("ENGINE_ABORTS"),
  ...namesIn("SPEECH_REFUSALS"),
]);
const SERVED_ENGINES = new Set([
  "llama.cpp",
  "whisper.cpp",
  "stable-diffusion.cpp",
  "mlx",
  "vllm",
]);

// The service's route for what a model reads and makes, as modality_of in
// crates/ai-models/src/registry.rs decides it.
function routeOf(inputs, outputs) {
  const reads = (x) => inputs.includes(x);
  const makes = (x) => outputs.includes(x);
  if (makes("embedding")) return "embeddings";
  if (makes("image")) return "image";
  if (makes("text") && reads("audio") && !reads("text")) return "speechToText";
  if (makes("text") && reads("text")) return "chat";
  if (makes("speech") && reads("text")) return "textToSpeech";
  return null;
}

/** Why the service can't serve the entry, as a code, or null. */
function cannotServe(entry, route) {
  if (refusedByName.has(entry.name)) return "engineStops";
  if (!entry.engines.some((e) => SERVED_ENGINES.has(e))) {
    return entry.engines.includes("pytorch") ? "pytorch" : "engine";
  }
  if (route === null) return "noRoute";
  if (entry.engines.every((e) => e === "mlx")) return "macOnly";
  return null;
}

// pins/README.md: the entries whose publisher removed the model's
// refusals. Most names say so; it names the four that don't.
const REFUSALS_REMOVED_NAMES = [
  "cyber-tiel-coder-35b-a3b",
  "glm-5.3-cybersecurity",
  "glm-5.3-flash-cybersecurity",
  "qwen3.8-flash-next-cybersecurity-nvfp4",
];
const refusalsRemoved = (name) =>
  /abliterat|uncensored|heretic/i.test(name) ||
  REFUSALS_REMOVED_NAMES.some((n) => name === n || name.startsWith(`${n}-`));

// pins/ipfs.tsv: every file on the origin, and a directory row for each
// folder whose files are all there.
const folders = new Map();
for (const line of show("pins/ipfs.tsv").split("\n").slice(1)) {
  if (!line.trim()) continue;
  const [model, file, cid, , bytes] = line.split("\t");
  const folder = folders.get(model) ?? { files: 0, bytes: 0, dirCid: null };
  if (file === "(directory)") {
    folder.dirCid = cid;
  } else {
    folder.files += 1;
    folder.bytes += Number(bytes);
  }
  folders.set(model, folder);
}

// A folder's size by its CID. Entries that share a folder list only their
// own files, and pinning the folder pins all of them.
const folderByCid = new Map(
  [...folders.values()].filter((f) => f.dirCid).map((f) => [f.dirCid, f])
);

const leftOut = new Map(
  show("pins/registry/left-out.tsv")
    .split("\n")
    .slice(1)
    .filter((l) => l.trim())
    .map((l) => {
      const [model, ...reason] = l.split("\t");
      return [model, reason.join("\t")];
    })
);

function folderOf(entry) {
  const folder = folderByCid.get(entry.filesCid);
  if (!folder) {
    throw new Error(
      `${entry.name}: no complete folder ${entry.filesCid} in ipfs.tsv`
    );
  }
  return folder;
}

const entries = [];
const files = {};
for (const entry of index.models) {
  const manifest = JSON.parse(
    show(`pins/registry/manifests/${entry.name}.json`)
  );
  const route = routeOf(entry.inputs, entry.outputs);
  // The Hugging Face link comes from the weights' own source. A README or
  // config can name a base model, or another size, so a converted model
  // whose weights have no source gets no link rather than a wrong one.
  const source =
    manifest.files.find((f) => f.role === "weights" && f.source)?.source ??
    null;
  const license = manifest.license;
  entries.push({
    name: entry.name,
    model: manifest.name,
    publisher: manifest.publisher ?? null,
    format: manifest.format,
    quantization: manifest.quantization ?? null,
    inputs: entry.inputs,
    outputs: entry.outputs,
    engines: entry.engines,
    route,
    cannotServe: cannotServe(entry, route),
    refusalsRemoved: refusalsRemoved(entry.name),
    converted: Boolean(manifest.conversion),
    license: {
      class: entry.licenseClass,
      name: license.spdx ?? license.name ?? null,
      url: license.url ?? null,
      summary: license.conditions.summary,
      territories: license.conditions.territories ?? null,
    },
    bytes: entry.totalBytes,
    files: manifest.files.length,
    folderBytes: folderOf(entry).bytes,
    folderFiles: folderOf(entry).files,
    filesCid: entry.filesCid,
    manifestCid: entry.manifestCid,
    hf: source ? { repo: source.repo, revision: source.revision } : null,
  });
  files[entry.name] = manifest.files.map((f) => [
    f.path,
    f.role,
    f.bytes,
    f.cid,
  ]);
}
entries.sort((a, b) => a.name.localeCompare(b.name, "en"));

const registryCids = new Set(entries.map((e) => e.filesCid));
const other = [...folders.entries()]
  .filter(([, f]) => !f.dirCid || !registryCids.has(f.dirCid))
  .map(([model, f]) => ({
    folder: model,
    files: f.files,
    bytes: f.bytes,
    dirCid: f.dirCid,
    reason: leftOut.has(model) ? "leftOut" : f.dirCid ? "notListed" : "partial",
  }))
  .sort((a, b) => a.folder.localeCompare(b.folder, "en"));

const allFiles = [...folders.values()];
const snapshot = {
  schema: "6529.io.ai-pinned-models.v1",
  source: {
    repository: "6529-Collections/6529-ai",
    commit,
    date: commitDate,
    indexCid: rawCid(indexBytes),
  },
  origin: {
    folders: folders.size,
    complete: allFiles.filter((f) => f.dirCid).length,
    files: allFiles.reduce((n, f) => n + f.files, 0),
    bytes: allFiles.reduce((n, f) => n + f.bytes, 0),
  },
  entries,
  other,
};

const out = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../lib/ai-page/content/pinned"
);
mkdirSync(out, { recursive: true });
writeFileSync(
  path.join(out, "pinned.json"),
  `${JSON.stringify(snapshot, null, 1)}\n`
);
writeFileSync(
  path.join(out, "files.json"),
  `${JSON.stringify({ schema: "6529.io.ai-pinned-files.v1", commit, files })}\n`
);
console.log(
  `${entries.length} entries, ${other.length} other folders, ` +
    `${snapshot.origin.files} files, index ${snapshot.source.indexCid}`
);
