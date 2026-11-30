/**
 * @jest-environment node
 */
// Which files of the provenance-core package the sync script copies, and how it rewrites their
// imports, on a small fake source tree.
import {
  exportKey,
  planCopy,
  srcOf,
  stripJsSuffix,
} from "@/ops/scripts/sync-provenance-core-plan.mjs";

const SOURCES: Record<string, string> = {
  "src/index.ts": 'export * from "./a.js";\nexport { b } from "./b.js";\n',
  "src/a.ts":
    'import { shared } from "./util/shared.js";\nexport const a = shared;\n',
  "src/b.ts": "export const b = 1;\n",
  "src/util/shared.ts": "export const shared = 1;\n",
  // Reached only by the optional "./iiif" entry point.
  "src/iiif.ts":
    "import { shared } from \"./util/shared.js\";\nimport { xml } from './xml.js';\nexport const iiif = [shared, xml];\n",
  "src/xml.ts": "export const xml = 1;\n",
  // Reached by neither entry point.
  "src/loose.ts": "export const loose = 1;\n",
  "vectors/cases.json": "{}\n",
};

const EXPORTS = {
  ".": { import: "./dist/index.js", types: "./dist/index.d.ts" },
  "./iiif": { import: "./dist/iiif.js" },
  "./vectors/*": "./vectors/*",
};

function plan(
  sources: Record<string, string>,
  exportsMap: Record<string, unknown> = EXPORTS,
  include?: readonly string[]
) {
  return planCopy({
    tree: Object.keys(sources),
    exportsMap,
    read: (file: string) => sources[file] ?? "",
    ...(include === undefined ? {} : { include }),
  });
}

describe("planCopy", () => {
  it("skips files only an optional entry point reaches", () => {
    const { mainEntry, files, skipped, missing } = plan(SOURCES);
    expect(mainEntry).toBe("src/index.ts");
    expect(skipped).toEqual(["src/iiif.ts", "src/xml.ts"]);
    // A file both graphs reach, a file neither reaches, and the vectors are copied.
    expect(files).toEqual([
      "src/index.ts",
      "src/a.ts",
      "src/b.ts",
      "src/util/shared.ts",
      "src/loose.ts",
      "vectors/cases.json",
    ]);
    expect(missing).toEqual([]);
  });

  it("copies the optional entry points --exports names, with their imports", () => {
    const { files, skipped, missing, included, unresolved } = plan(
      SOURCES,
      EXPORTS,
      ["iiif"]
    );
    expect(included).toEqual(["./iiif"]);
    expect(unresolved).toEqual([]);
    expect(skipped).toEqual([]);
    expect(files).toEqual(Object.keys(SOURCES));
    expect(missing).toEqual([]);
  });

  it("names requested entry points the package does not build from src/", () => {
    const { included, unresolved, skipped } = plan(SOURCES, EXPORTS, [
      "./iiif",
      "lido",
      "vectors/*",
      ".",
    ]);
    expect(included).toEqual(["./iiif"]);
    expect(unresolved).toEqual(["./lido", "./vectors/*", "."]);
    expect(skipped).toEqual([]);
  });

  it("reports a copied file that imports a skipped one", () => {
    const { missing } = plan({
      ...SOURCES,
      "src/loose.ts": 'export { xml } from "./xml.js";\n',
    });
    expect(missing).toEqual(["src/loose.ts -> src/xml.ts"]);
  });

  it("follows side-effect and dynamic imports with either quote", () => {
    const { skipped } = plan({
      ...SOURCES,
      "src/b.ts":
        "import './xml.js';\nexport const b = () => import(\"./iiif.js\");\n",
    });
    expect(skipped).toEqual([]);
  });

  it("returns no plan when the main entry point is not in the tree", () => {
    expect(
      plan(SOURCES, { ".": "./dist/missing.js" }).mainEntry
    ).toBeUndefined();
    expect(plan(SOURCES, { ".": "./lib/index.js" }).mainEntry).toBeUndefined();
  });
});

describe("exportKey", () => {
  it("writes a name as the exports key package.json uses", () => {
    expect(exportKey("linked-art")).toBe("./linked-art");
    expect(exportKey(" ./premis ")).toBe("./premis");
  });
});

describe("srcOf", () => {
  it("maps a built entry to its source file", () => {
    expect(srcOf("./dist/linkedArt/index.js")).toBe("src/linkedArt/index.ts");
    expect(srcOf({ import: "./dist/iiif.js" })).toBe("src/iiif.ts");
    expect(srcOf({ require: "./dist/iiif.cjs" })).toBeUndefined();
    expect(srcOf(undefined)).toBeUndefined();
  });
});

describe("stripJsSuffix", () => {
  it("drops .js from relative imports only", () => {
    expect(
      stripJsSuffix(
        [
          'import { a } from "./a.js";',
          "export * from '../b.js';",
          'import "./c.js";',
          'const d = await import("./d.js");',
          'import { e } from "viem";',
          'import data from "./f.json";',
        ].join("\n")
      )
    ).toBe(
      [
        'import { a } from "./a";',
        "export * from '../b';",
        'import "./c";',
        'const d = await import("./d");',
        'import { e } from "viem";',
        'import data from "./f.json";',
      ].join("\n")
    );
  });
});
