"use strict";

const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { digest, sourceLocale, ukLocale } = require("./snapshot.cjs");

const catalogs = ["header-search", "artwork-share", "page-share", "sitewide"];

// Read data from one local Git object tree. No checkout, hooks, package
// installation, executable modules or requests to the remote are needed.
function readFiles(repo, revision, paths, batchSize = 256) {
  assert.match(revision, /^[a-f0-9]{40}$/u, "Pin a full source commit");
  assert.ok(Number.isSafeInteger(batchSize) && batchSize > 0);
  const git = (args, input) =>
    execFileSync("git", ["-C", repo, ...args], {
      input,
      maxBuffer: 64 * 1024 * 1024,
      env: {
        ...process.env,
        GIT_NO_REPLACE_OBJECTS: "1",
        GIT_NO_LAZY_FETCH: "1",
      },
    });
  assert.equal(git(["cat-file", "-t", revision]).toString().trim(), "commit");
  const files = new Map();
  for (let i = 0; i < paths.length; i += batchSize) {
    readBatch(git, revision, paths.slice(i, i + batchSize), files);
  }
  return files;
}

function readBatch(git, revision, paths, files) {
  const input = paths.map((path) => revision + ":" + path + "\n").join("");
  const pack = git(["cat-file", "--batch"], input);
  let cursor = 0;
  for (const path of paths) {
    const end = pack.indexOf(10, cursor);
    const header = pack.toString("utf8", cursor, end);
    assert.match(
      header,
      /^[a-f0-9]{40} blob \d+$/u,
      "Invalid catalog file " + path
    );
    const length = Number(header.split(" ")[2]);
    cursor = end + 1;
    files.set(path, pack.toString("utf8", cursor, cursor + length));
    cursor += length;
    assert.equal(pack[cursor++], 10);
  }
  assert.equal(cursor, pack.length);
}

function pinnedFiles(repo, revision, locales) {
  const names = ["context", "manifest", ...locales];
  const paths = catalogs.flatMap((domain) =>
    names.map((name) => "catalogs/" + domain + "/" + name + ".json")
  );
  // Locale dictionaries are much larger than individual UI source files.
  return readFiles(repo, revision, ["NOTICE", ...paths], 8);
}

function parseCatalog(files, domain, locales) {
  const json = (name) => {
    const path = "catalogs/" + domain + "/" + name + ".json";
    const raw = files.get(path);
    const data = JSON.parse(raw);
    if (locales.includes(name)) {
      assert.equal(
        raw,
        JSON.stringify(data, null, 2) + "\n",
        "Expected canonical JSON in " + path
      );
    }
    return data;
  };
  const meta = json("manifest");
  const context = json("context");
  assert.equal(meta.version, 1, "Unsupported catalog version in " + domain);
  assert.equal(meta.license, "Apache-2.0", "Check license for " + domain);
  assert.equal(meta.source, sourceLocale);
  assert.equal(meta.locales[sourceLocale].status, "source");
  assert.deepEqual(
    Object.keys(meta.locales).sort(),
    [...locales].sort(),
    domain
  );
  if (domain === "sitewide")
    assert.equal(meta.locales[ukLocale].inherits, sourceLocale);
  const byLocale = Object.fromEntries(
    locales.map((locale) => [locale, json(locale)])
  );
  assert.equal(
    meta.sourceRevision,
    digest([byLocale[sourceLocale], context]),
    domain
  );
  return { byLocale, context, sourceRevision: meta.sourceRevision };
}

module.exports = { catalogs, pinnedFiles, parseCatalog, readFiles };
