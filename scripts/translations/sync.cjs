#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { catalogs, pinnedFiles, parseCatalog } = require("./catalog.cjs");
const {
  sourceLocale,
  ukLocale,
  makeLock,
  checkLocale,
  catalogDigests,
} = require("./snapshot.cjs");
const { planNative } = require("./native.cjs");

const appRoot = process.cwd();
const i18n = path.join(appRoot, "i18n");
const catalogRoot = path.join(i18n, "catalogs");
const lockPath = path.join(catalogRoot, "translation-lock.json");
const json = (value) => JSON.stringify(value, null, 2) + "\n";
const read = (file) => fs.readFileSync(file, "utf8");
const readJson = (file) => JSON.parse(read(file));

function loadedDictionaries() {
  require("tsx/cjs/api").register();
  const { MESSAGE_LOCALES } = require(path.join(i18n, "locales.ts"));
  const { EN_US_MESSAGES } = require(
    path.join(i18n, "messages/en-US.complete.ts")
  );
  const { getLocaleDictionary } = require(
    path.join(i18n, "localeDictionaries.ts")
  );
  const dictionaries = {};
  for (const locale of MESSAGE_LOCALES) {
    dictionaries[locale] =
      locale === sourceLocale ? EN_US_MESSAGES : getLocaleDictionary(locale);
  }
  return dictionaries;
}

function checkLocal(dictionaries) {
  const expected = readJson(lockPath);
  const actual = makeLock(
    expected.revision,
    dictionaries,
    catalogDigests(catalogRoot, catalogs)
  );
  assert.deepEqual(
    actual,
    expected,
    "Translation drift. Sync the pinned 6529-translate commit."
  );
}

function noMissingKeys(source, compared, message) {
  const ids = Object.keys(source).filter(
    (key) => !Object.hasOwn(compared, key)
  );
  if (ids.length)
    throw new Error(
      message + " (" + ids.length + "): " + ids.slice(0, 10).join(", ")
    );
}

function mergeDomain(dictionaries, byLocale, domain) {
  const source = byLocale[sourceLocale];
  for (const key of Object.keys(source)) {
    assert.ok(
      !Object.hasOwn(dictionaries[sourceLocale], key),
      "Duplicate catalog ID " + key
    );
  }
  for (const [locale, entries] of Object.entries(byLocale)) {
    checkLocale(source, locale, entries);
    for (const [id, value] of Object.entries(entries)) {
      assert.match(id, /^[A-Za-z][A-Za-z0-9]*\..+$/u, domain + " " + id);
      dictionaries[locale][id] = value;
    }
  }
}

async function readSource(files, actual) {
  const { restoreMessages } = await import("./restore.mjs");
  const locales = Object.keys(actual);
  const dictionaries = Object.fromEntries(
    locales.map((locale) => [locale, {}])
  );
  const dedicated = new Set();
  for (const domain of catalogs) {
    const { byLocale, context } = parseCatalog(files, domain, locales);
    const source = byLocale[sourceLocale];
    if (domain === "sitewide") {
      for (const locale of locales) {
        byLocale[locale] = restoreMessages(
          actual[sourceLocale],
          source,
          byLocale[locale],
          context
        );
      }
    } else {
      for (const key of Object.keys(source)) dedicated.add(key);
    }
    mergeDomain(dictionaries, byLocale, domain);
  }
  const upstream = dictionaries[sourceLocale];
  noMissingKeys(
    actual[sourceLocale],
    upstream,
    "Missing 6529-translate source"
  );
  noMissingKeys(
    upstream,
    actual[sourceLocale],
    "Register the new US IDs in their frontend namespaces first"
  );
  return { dictionaries, dedicated };
}

function planLocale(plan, locale, app, expected, dedicated) {
  const overlayPath = path.join(catalogRoot, "sitewide", locale + ".json");
  const isSource = locale === sourceLocale;
  const overlay =
    isSource || !fs.existsSync(overlayPath) ? {} : readJson(overlayPath);
  const next = {};
  const native = new Map();
  for (const [key, text] of Object.entries(expected)) {
    if (dedicated.has(key)) continue;
    if (
      !isSource &&
      (Object.hasOwn(overlay, key) || !Object.hasOwn(app, key))
    ) {
      next[key] = text;
    } else if (app[key] !== text) {
      native.set(key, { key, before: app[key], after: text, slots: [] });
    }
  }
  // Refuse to silently preserve a removed UK override in a native module.
  if (locale === ukLocale) {
    const local = Object.fromEntries(
      Object.entries(app).filter(
        ([key]) => !dedicated.has(key) && !Object.hasOwn(overlay, key)
      )
    );
    noMissingKeys(
      local,
      expected,
      "Remove retired UK IDs from their frontend registration"
    );
  }
  if (!isSource) {
    const keys = Object.keys(next).sort();
    plan.set(
      overlayPath,
      json(Object.fromEntries(keys.map((key) => [key, next[key]])))
    );
  }
  planNative(plan, path.join(i18n, "messages"), locale, native);
}

async function prepare(files, revision, actual) {
  const { dictionaries, dedicated } = await readSource(files, actual);
  const plan = new Map();
  for (const domain of catalogs) {
    const folder = path.join(catalogRoot, domain);
    plan.set(path.join(folder, "NOTICE"), files.get("NOTICE"));
    if (domain === "sitewide") continue;
    for (const locale of Object.keys(actual)) {
      const name = locale + ".json";
      plan.set(
        path.join(folder, name),
        files.get("catalogs/" + domain + "/" + name)
      );
    }
  }
  for (const [locale, entries] of Object.entries(dictionaries)) {
    planLocale(plan, locale, actual[locale], entries, dedicated);
  }
  plan.set(
    lockPath,
    json(
      makeLock(
        revision,
        dictionaries,
        catalogDigests(catalogRoot, catalogs, plan)
      )
    )
  );
  return new Map(
    [...plan].filter(
      ([file, text]) =>
        !fs.existsSync(file) ||
        read(file).replaceAll("\r\n", "\n") !== text.replaceAll("\r\n", "\n")
    )
  );
}

// Recompile a private copy before changing any tracked files. This also
// catches a shared string literal that needs to split into separate slots.
function preflight(plan) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "translate-"));
  try {
    fs.copyFileSync(
      path.join(appRoot, "tsconfig.json"),
      path.join(temp, "tsconfig.json")
    );
    fs.cpSync(i18n, path.join(temp, "i18n"), { recursive: true });
    for (const [file, text] of plan)
      fs.writeFileSync(path.join(temp, path.relative(appRoot, file)), text);
    execFileSync(process.execPath, [__filename, "--check"], {
      cwd: temp,
      env: {
        ...process.env,
        TSX_TSCONFIG_PATH: path.join(temp, "tsconfig.json"),
      },
      stdio: "inherit",
    });
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

async function main(args) {
  const [mode, repo, revision] = args;
  const actual = loadedDictionaries();
  if (args.length === 1 && mode === "--check") {
    checkLocal(actual);
    console.log("All 12 locale dictionaries match the translation lock.");
    return;
  }
  assert.ok(
    args.length === 3 && ["--check", "--write"].includes(mode),
    "Use --check for offline verification or --check/--write <local-repository> <full-commit>."
  );
  const files = pinnedFiles(repo, revision, Object.keys(actual));
  const plan = await prepare(files, revision, actual);
  for (const file of plan.keys()) console.log(path.relative(appRoot, file));
  if (mode === "--check") {
    assert.equal(plan.size, 0, "Pinned translation snapshot needs an update");
    checkLocal(actual);
  } else {
    preflight(plan);
    for (const [file, text] of plan) fs.writeFileSync(file, text);
  }
}

if (require.main === module) {
  require("../require-6529-command.cjs");
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
module.exports = { prepare, loadedDictionaries, preflight, checkLocal };
