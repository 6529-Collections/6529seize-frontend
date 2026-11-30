#!/usr/bin/env node
// Copies @6529-collections/provenance-core into lib/provenance-core/ from a clone of
// 6529-Collections/6529-provenance-app at a commit:
//
//   node ops/scripts/sync-provenance-core.mjs --repo ../6529-provenance-app --commit <sha>
//   node ops/scripts/sync-provenance-core.mjs --repo ../6529-provenance-app --commit <sha> \
//     --exports iiif,lido,linked-art,premis
//
// The copy is temporary: once the package is on npm, delete lib/provenance-core/ and depend on
// @6529-collections/provenance-core instead. The repository's package policy refuses link: and
// file: dependencies, which is why the source is copied rather than linked.
//
// Changes made while copying: relative imports lose their ".js" suffix (the package compiles as
// NodeNext ESM; this repository resolves TypeScript paths without it), and each file gets a header
// naming the source commit. Nothing else changes.
//
// The main entry point is always copied. Files that only the package's optional entry points reach
// (package.json "exports" other than ".", such as its IIIF and Linked Art exports) are left out
// unless --exports names those entry points, as a comma-separated list of "exports" keys with or
// without "./"; SOURCE.json lists the entry points copied and the files left out.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { planCopy, stripJsSuffix } from "./sync-provenance-core-plan.mjs";

const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
};
const repo = arg("--repo");
const commit = arg("--commit");
const exportsArg = arg("--exports");
if (!repo || !commit || (args.includes("--exports") && !exportsArg)) {
  console.error("usage: sync-provenance-core.mjs --repo PATH --commit SHA [--exports NAME,NAME...]");
  process.exit(2);
}
const include = (exportsArg ?? "")
  .split(",")
  .map((name) => name.trim())
  .filter(Boolean);

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const target = join(root, "lib", "provenance-core");
// NOSONAR S4036: an operator-run local CLI; git comes from the operator's own PATH, as in a shell.
const git = (...a) => execFileSync("git", ["-C", repo, ...a], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }); // NOSONAR S4036
const full = git("rev-parse", `${commit}^{commit}`).trim();
const tree = git("ls-tree", "-r", "--name-only", full, "src", "vectors")
  .split("\n")
  .filter((f) => /\.(ts|json)$/.test(f));

const exportsMap = JSON.parse(git("show", `${full}:package.json`)).exports ?? {};
const { mainEntry, files, skipped, missing, included, unresolved } = planCopy({
  tree,
  exportsMap,
  read: (file) => git("show", `${full}:${file}`),
  include,
});
if (!mainEntry) {
  console.error(`the package's main entry point does not resolve to a file in src/: ${JSON.stringify(exportsMap["."])}`);
  process.exit(1);
}
if (unresolved.length > 0) {
  console.error(`--exports names entry points the package does not build from src/: ${unresolved.join(", ")}`);
  process.exit(1);
}
// Every relative import of a copied file must be copied too, or the copy would not compile.
if (missing.length > 0) {
  console.error(`copied files import files that are not copied:\n${missing.join("\n")}`);
  process.exit(1);
}

// README.md belongs to this repository, not the package; keep it across copies.
const readmePath = join(target, "README.md");
let readme;
try {
  readme = readFileSync(readmePath);
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
rmSync(target, { recursive: true, force: true });
const header = (path) =>
  [
    `// Copied from 6529-Collections/6529-provenance-app ${path} at commit ${full}.`,
    "// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.",
    "// Replaced by @6529-collections/provenance-core from npm once that is published.",
    "",
  ].join("\n");

for (const f of files) {
  let text = git("show", `${full}:${f}`);
  const out = join(target, f.replace(/^src\//, ""));
  mkdirSync(dirname(out), { recursive: true });
  if (f.endsWith(".ts")) {
    // The same imports planCopy follows: from, side-effect and dynamic, with either quote.
    text = stripJsSuffix(text);
    text = header(f) + text;
  }
  writeFileSync(out, text);
}
if (readme !== undefined) writeFileSync(readmePath, readme);
writeFileSync(
  join(target, "SOURCE.json"),
  `${JSON.stringify(
    {
      repository: "6529-Collections/6529-provenance-app",
      commit: full,
      files: files.length,
      ...(included.length > 0 ? { optionalEntryPointsCopied: included } : {}),
      ...(skipped.length > 0 ? { optionalEntryPointFilesNotCopied: skipped } : {}),
    },
    null,
    2,
  )}\n`,
);
const withExports = included.length > 0 ? `, with the entry points ${included.join(", ")}` : "";
console.log(`copied ${files.length} files from ${full}${withExports}; left out ${skipped.length} optional entry point files`);
