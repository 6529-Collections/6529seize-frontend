// The copy plan behind sync-provenance-core.mjs: which files of the package's source tree to
// copy, and how their imports are rewritten. Pure functions, so they can be tested without git.
import { posix } from "node:path";

/** `from "./x.js"`, `import "./x.js"` and `import("./x.js")`, with either quote. */
const RELATIVE_IMPORT = /(?:\bfrom\s+|\bimport\s*\(?\s*)(["'])(\.{1,2}\/[^"']+)\1/g;

const byCodepoint = (a, b) => (a < b ? -1 : Number(a > b));

/** The src/ file a package.json "exports" entry is built from, or undefined. */
export function srcOf(entry) {
  const built = typeof entry === "string" ? entry : entry?.import;
  return typeof built === "string" && /^\.\/dist\/.+\.js$/.test(built)
    ? built.replace(/^\.\/dist\//, "src/").replace(/\.js$/, ".ts")
    : undefined;
}

/** An "exports" key as package.json writes it: `iiif` and `./iiif` both name `./iiif`. */
export function exportKey(name) {
  const trimmed = String(name).trim();
  return trimmed === "." || trimmed.startsWith("./") ? trimmed : `./${trimmed}`;
}

/**
 * Plans a copy of the package's `src/` and `vectors/` files. Files that only the optional entry
 * points reach (package.json "exports" other than ".") are skipped, except those the entry points
 * named in `include` reach; files neither the main nor an optional entry point reaches are still
 * copied. `missing` lists copied files' imports of files that are not copied, as "from -> to", and
 * `unresolved` the `include` keys that name no optional entry point built from a file in src/.
 *
 * @param {{ tree: readonly string[], exportsMap: Record<string, unknown>, read: (file: string) => string, include?: readonly string[] }} input
 * @returns {{ mainEntry: string | undefined, files: string[], skipped: string[], missing: string[], included: string[], unresolved: string[] }}
 */
export function planCopy({ tree, exportsMap, read, include = [] }) {
  const importsOf = (file) =>
    [...read(file).matchAll(RELATIVE_IMPORT)].map((m) =>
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
    return { mainEntry: undefined, files: [], skipped: [], missing: [], included: [], unresolved: [] };
  }
  const wanted = [...new Set(include.map(exportKey))];
  const resolves = (key) => key !== "." && tree.includes(srcOf(exportsMap[key]) ?? "");
  const included = wanted.filter(resolves).sort(byCodepoint);
  const unresolved = wanted.filter((key) => !resolves(key));
  const copiedGraph = reach([mainEntry, ...included.map((key) => srcOf(exportsMap[key]))]);
  const optionalGraph = reach(
    Object.entries(exportsMap)
      .filter(([key]) => key !== "." && !included.includes(key))
      .map(([, entry]) => srcOf(entry)),
  );
  const skipped = [...optionalGraph].filter((f) => !copiedGraph.has(f)).sort(byCodepoint);
  const files = tree.filter((f) => !skipped.includes(f));
  const missing = files
    .filter((f) => f.endsWith(".ts"))
    .flatMap((f) => importsOf(f).filter((dep) => !files.includes(dep)).map((dep) => `${f} -> ${dep}`));
  return { mainEntry, files, skipped, missing, included, unresolved };
}

/** Drops the ".js" suffix of relative imports: the same imports `planCopy` follows. */
export function stripJsSuffix(text) {
  return text.replace(/(\bfrom\s+|\bimport\s*\(?\s*)(["'])(\.{1,2}\/[^"']+?)\.js\2/g, "$1$2$3$2");
}
