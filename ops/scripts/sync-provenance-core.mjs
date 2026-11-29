#!/usr/bin/env node
// Copies @6529-collections/provenance-core into lib/provenance-core/ from a clone of
// 6529-Collections/6529-provenance-app at a commit:
//
//   node ops/scripts/sync-provenance-core.mjs --repo ../6529-provenance-app --commit <sha>
//
// The copy is temporary: once the package is on npm, delete lib/provenance-core/ and depend on
// @6529-collections/provenance-core instead. The repository's package policy refuses link: and
// file: dependencies, which is why the source is copied rather than linked.
//
// Changes made while copying: relative imports lose their ".js" suffix (the package compiles as
// NodeNext ESM; this repository resolves TypeScript paths without it), and each file gets a header
// naming the source commit. Nothing else changes.
//
// Only the main entry point is copied. Files that only the package's optional entry points reach
// (package.json "exports" other than ".", such as its IIIF and Linked Art exports) are left out,
// since the site does not use them; SOURCE.json lists them.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
};
const repo = arg("--repo");
const commit = arg("--commit");
if (!repo || !commit) {
  console.error("usage: sync-provenance-core.mjs --repo PATH --commit SHA");
  process.exit(2);
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const target = join(root, "lib", "provenance-core");
// NOSONAR S4036: an operator-run local CLI; git comes from the operator's own PATH, as in a shell.
const git = (...a) => execFileSync("git", ["-C", repo, ...a], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }); // NOSONAR S4036
const full = git("rev-parse", `${commit}^{commit}`).trim();
const tree = git("ls-tree", "-r", "--name-only", full, "src", "vectors")
  .split("\n")
  .filter((f) => /\.(ts|json)$/.test(f));

// The module graph from an entry point: relative imports, followed within the tree.
const exportsMap = JSON.parse(git("show", `${full}:package.json`)).exports ?? {};
const srcOf = (entry) => {
  const built = typeof entry === "string" ? entry : entry?.import;
  return typeof built === "string" && /^\.\/dist\/.+\.js$/.test(built)
    ? built.replace(/^\.\/dist\//, "src/").replace(/\.js$/, ".ts")
    : undefined;
};
// `from "./x.js"`, `import "./x.js"` and `import("./x.js")`, with either quote.
const RELATIVE_IMPORT = /(?:\bfrom\s+|\bimport\s*\(?\s*)(["'])(\.{1,2}\/[^"']+)\1/g;
const importsOf = (file) =>
  [...git("show", `${full}:${file}`).matchAll(RELATIVE_IMPORT)].map((m) =>
    posix.normalize(posix.join(posix.dirname(file), m[2].replace(/\.js$/, ".ts"))),
  );
const reach = (entries) => {
  const seen = new Set();
  const stack = entries.filter(Boolean);
  while (stack.length) {
    const file = stack.pop();
    if (seen.has(file) || !tree.includes(file)) continue;
    seen.add(file);
    stack.push(...importsOf(file));
  }
  return seen;
};
const mainEntry = srcOf(exportsMap["."]);
if (!mainEntry || !tree.includes(mainEntry)) {
  console.error(`the package's main entry point does not resolve to a file in src/: ${JSON.stringify(exportsMap["."])}`);
  process.exit(1);
}
const mainGraph = reach([mainEntry]);
const optionalGraph = reach(
  Object.entries(exportsMap)
    .filter(([key]) => key !== ".")
    .map(([, entry]) => srcOf(entry)),
);
// Files only an optional entry point reaches. Files neither graph reaches are still copied.
const byCodepoint = (a, b) => (a < b ? -1 : Number(a > b));
const skipped = [...optionalGraph].filter((f) => !mainGraph.has(f)).sort(byCodepoint);
const files = tree.filter((f) => !skipped.includes(f));
// Every relative import of a copied file must be copied too, or the copy would not compile.
const missing = files
  .filter((f) => f.endsWith(".ts"))
  .flatMap((f) => importsOf(f).filter((dep) => !files.includes(dep)).map((dep) => `${f} -> ${dep}`));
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
    // The same imports RELATIVE_IMPORT reads: from, side-effect and dynamic, with either quote.
    text = text.replace(/(\bfrom\s+|\bimport\s*\(?\s*)(["'])(\.{1,2}\/[^"']+?)\.js\2/g, "$1$2$3$2");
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
      ...(skipped.length > 0 ? { optionalEntryPointFilesNotCopied: skipped } : {}),
    },
    null,
    2,
  )}\n`,
);
console.log(`copied ${files.length} files from ${full}; left out ${skipped.length} optional entry point files`);
