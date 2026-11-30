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

/**
 * Plans a copy of the package's `src/` and `vectors/` files. Files that only the optional entry
 * points reach (package.json "exports" other than ".") are skipped; files neither the main nor
 * an optional entry point reaches are still copied. `missing` lists copied files' imports of
 * files that are not copied, as "from -> to".
 *
 * @param {{ tree: readonly string[], exportsMap: Record<string, unknown>, read: (file: string) => string }} input
 * @returns {{ mainEntry: string | undefined, files: string[], skipped: string[], missing: string[] }}
 */
export function planCopy({ tree, exportsMap, read }) {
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
    return { mainEntry: undefined, files: [], skipped: [], missing: [] };
  }
  const mainGraph = reach([mainEntry]);
  const optionalGraph = reach(
    Object.entries(exportsMap)
      .filter(([key]) => key !== ".")
      .map(([, entry]) => srcOf(entry)),
  );
  const skipped = [...optionalGraph].filter((f) => !mainGraph.has(f)).sort(byCodepoint);
  const files = tree.filter((f) => !skipped.includes(f));
  const missing = files
    .filter((f) => f.endsWith(".ts"))
    .flatMap((f) => importsOf(f).filter((dep) => !files.includes(dep)).map((dep) => `${f} -> ${dep}`));
  return { mainEntry, files, skipped, missing };
}

/** Drops the ".js" suffix of relative imports: the same imports `planCopy` follows. */
export function stripJsSuffix(text) {
  return text.replace(/(\bfrom\s+|\bimport\s*\(?\s*)(["'])(\.{1,2}\/[^"']+?)\.js\2/g, "$1$2$3$2");
}
