import {
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));

// Turbopack only reads modules under the docs root. Use the app's actual
// language selection code and ship only the labels used in this export.
export function prepareDocsLabels(repoRoot, docsDir) {
  const sourceDir = path.join(repoRoot, "i18n");
  const target = path.join(docsDir, "src/i18n");
  mkdirSync(target, { recursive: true });
  for (const name of ["locales.ts", "languagePreference.ts"]) {
    copyFileSync(path.join(sourceDir, name), path.join(target, name));
  }

  const english = readJson(path.join(sourceDir, "messages/apiDocs.en-US.json"));
  const catalogs = path.join(sourceDir, "catalogs/sitewide");
  const labels = { "en-US": english };
  for (const file of readdirSync(catalogs).sort()) {
    if (!file.endsWith(".json")) continue;
    const catalog = readJson(path.join(catalogs, file));
    labels[path.basename(file, ".json")] = Object.fromEntries(
      Object.keys(english).map((key) => [key, catalog[key] ?? null])
    );
  }
  writeFileSync(path.join(target, "docs.json"), JSON.stringify(labels));
}
