import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { API_DOCS_BASE_PATH, API_DOCS_PREVIEW_PORT } from "../docs.config.mjs";
import { docsDir, installDocsDependencies, repoRoot } from "./pnpm.mjs";
import { prepareDocsLabels } from "./labels.mjs";

/**
 * Usage: 6529 run api-docs:build (check, install, build into `out/`)
 *        6529 run api-docs:bundle (the same without the guide check, then
 *        copy the export into the app's `public/` for a deploy build)
 */
const args = new Set(process.argv.slice(2));
const skipCheck = args.has("--skip-check");
const intoPublic = args.has("--into-public");

const outDir = path.join(docsDir, "out");
/** Where the app serves the export: `public/tools/api` for `/tools/api`. */
const publicTarget = path.join(
  repoRoot,
  "public",
  ...API_DOCS_BASE_PATH.split("/").filter(Boolean)
);

// Brand files the docs take from the app instead of keeping copies in git.
const BRAND_FILES = [
  ["public/6529.svg", "public/6529.svg"],
  [
    "assets/montserrat/Montserrat-VariableFont_wght.woff2",
    "src/fonts/Montserrat-VariableFont_wght.woff2",
  ],
];

function copyBrandFiles() {
  for (const [from, to] of BRAND_FILES) {
    const target = path.join(docsDir, to);
    mkdirSync(path.dirname(target), { recursive: true });
    copyFileSync(path.join(repoRoot, from), target);
  }
}

function runNextBuild() {
  const result = spawnSync(
    process.execPath,
    [path.join(docsDir, "node_modules/next/dist/bin/next"), "build"],
    {
      // fumadocs-mdx resolves content/docs and the contract from here.
      cwd: docsDir,
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
      stdio: "inherit",
    }
  );
  if (result.status !== 0) {
    throw new Error(`next build failed (${result.status}).`);
  }
}

/** Guides and the reference must match the contract before anything builds. */
function runCheck() {
  const result = spawnSync(
    process.execPath,
    [path.join(docsDir, "scripts/check.mjs"), "--no-changes"],
    { stdio: "inherit" }
  );
  if (result.status !== 0) {
    throw new Error("The API docs check failed; fix the problems above first.");
  }
}

/**
 * Every guide and reference page with the payload the docs' router loads for
 * it (`index.txt` for the home page, which the app also serves at
 * `/tools/api.txt`), the search index and the 404 page.
 */
function expectedFiles() {
  const meta = JSON.parse(
    readFileSync(path.join(docsDir, "content/docs/meta.json"), "utf8")
  );
  const reference = JSON.parse(
    readFileSync(path.join(docsDir, "content/reference.json"), "utf8")
  );
  const guides = meta.pages.filter(
    (entry) => !entry.startsWith("---") && !entry.startsWith("...")
  );
  const pages = [
    ...guides,
    ...reference.chapters.flatMap((chapter) =>
      chapter.operations.map(
        (operation) => `reference/${chapter.slug}/${operation.slug}`
      )
    ),
  ];
  return [
    ...pages.flatMap((page) => [`${page}.html`, `${page}.txt`]),
    "search.json",
    "404.html",
    "6529.svg",
  ];
}

function verifyExport() {
  const missing = expectedFiles().filter(
    (file) => !existsSync(path.join(outDir, file))
  );
  if (missing.length > 0) {
    throw new Error(`The export is missing: ${missing.join(", ")}`);
  }
}

/** Replaces the app's copy of the export, which git ignores. */
function copyIntoPublic() {
  rmSync(publicTarget, { recursive: true, force: true });
  mkdirSync(path.dirname(publicTarget), { recursive: true });
  cpSync(outDir, publicTarget, { recursive: true });
}

// A deploy bundles the docs without the guide check, so a wording problem in
// a guide never blocks an app release; the check runs with every contract
// change instead (ops/skills/api-docs/SKILL.md). The build itself still fails
// when a reference page's operation is gone from the contract.
if (!skipCheck) runCheck();
installDocsDependencies({ frozen: true });
copyBrandFiles();
prepareDocsLabels(repoRoot, docsDir);
rmSync(outDir, { recursive: true, force: true });
runNextBuild();
verifyExport();
if (intoPublic) copyIntoPublic();

console.log(
  [
    "",
    `API docs exported to ${path.relative(repoRoot, outDir)}/ for ${API_DOCS_BASE_PATH}.`,
    ...(intoPublic
      ? [
          `Copied into ${path.relative(repoRoot, publicTarget)}/: the next app build serves it at ${API_DOCS_BASE_PATH}.`,
        ]
      : [
          "Preview it with `6529 run api-docs:preview` at",
          `http://localhost:${API_DOCS_PREVIEW_PORT}${API_DOCS_BASE_PATH}`,
        ]),
  ].join("\n")
);
