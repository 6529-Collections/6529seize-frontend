import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { API_DOCS_BASE_PATH, API_DOCS_PREVIEW_PORT } from "../docs.config.mjs";
import { docsDir, installDocsDependencies, repoRoot } from "./pnpm.mjs";

const outDir = path.join(docsDir, "out");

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

/** Every guide and reference page, the search index and the 404 page. */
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
  return [
    ...guides.map((guide) =>
      guide === "index" ? "index.html" : `${guide}/index.html`
    ),
    ...reference.chapters.flatMap((chapter) =>
      chapter.operations.map(
        (operation) => `reference/${chapter.slug}/${operation.slug}/index.html`
      )
    ),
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

runCheck();
installDocsDependencies({ frozen: true });
copyBrandFiles();
rmSync(outDir, { recursive: true, force: true });
runNextBuild();
verifyExport();

console.log(
  [
    "",
    `API docs exported to ${path.relative(repoRoot, outDir)}/ for ${API_DOCS_BASE_PATH}/.`,
    "Preview it with `6529 run api-docs:preview` at",
    `http://localhost:${API_DOCS_PREVIEW_PORT}${API_DOCS_BASE_PATH}/`,
  ].join("\n")
);
