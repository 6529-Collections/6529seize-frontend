"use strict";

const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { readFiles } = require("./catalog.cjs");
const {
  isUiSource,
  isMessageError,
  newIssues,
  scanSource,
} = require("./ui-copy.cjs");

function pathsAt(revision) {
  const files = execFileSync(
    "git",
    ["ls-tree", "-rz", "--name-only", revision],
    {
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
    }
  );
  return new Set(files.split("\0").filter(isUiSource));
}

function loadDictionary() {
  const unregister = require("tsx/cjs/api").register();
  try {
    return require("../../i18n/messages/en-US.complete.ts").EN_US_MESSAGES;
  } finally {
    unregister();
  }
}

// Compare against the exact merge base. A second instance of an existing
// literal is a new finding even if the file already contained that wording.
function checkUiCopy(baseSha, changedFiles) {
  assert.match(baseSha, /^[a-f0-9]{40}$/u);
  const changed = new Set(changedFiles.filter(isUiSource));
  const checkAllKeys = changedFiles.some((file) => file.startsWith("i18n/"));
  if (!changed.size && !checkAllKeys) return;

  const git = (...args) =>
    execFileSync("git", args, { encoding: "utf8" }).trim();
  const head = git("rev-parse", "HEAD");
  const base = git("merge-base", baseSha, head);
  const existing = pathsAt(base);
  const files = [...pathsAt(head)].filter(
    (file) => checkAllKeys || changed.has(file)
  );
  const dictionary = loadDictionary();
  const issues = [];

  for (let i = 0; i < files.length; i += 256) {
    const batch = files.slice(i, i + 256);
    const oldPaths = batch.filter(
      (file) => changed.has(file) && existing.has(file)
    );
    // blob:none checkouts have the reviewed tree but may lack old source.
    // A content diff lets Git fetch the exact pairs together from the site's
    // promisor. Keep the shared catalog reader strictly local and fail closed.
    if (oldPaths.length) {
      git(
        "--no-replace-objects",
        "--literal-pathspecs",
        "diff",
        "--no-ext-diff",
        "--no-textconv",
        "--no-renames",
        "--numstat",
        base,
        head,
        "--",
        ...oldPaths
      );
    }
    const before = oldPaths.length
      ? readFiles(process.cwd(), base, oldPaths)
      : new Map();
    const after = readFiles(process.cwd(), head, batch);
    for (const [file, source] of after) {
      // A dictionary edit can remove a key or introduce a new parameter
      // without changing the component that renders it.
      if (!changed.has(file)) {
        if (source.includes("@/i18n/messages")) {
          issues.push(
            ...scanSource(file, source, dictionary).filter(isMessageError)
          );
        }
        continue;
      }
      const current = scanSource(file, source, dictionary);
      const previous = scanSource(file, before.get(file) ?? "", dictionary);
      issues.push(...newIssues(current, previous));
    }
  }
  if (issues.length) {
    const lines = issues.map(
      ({ file, line, kind, text }) =>
        file +
        ":" +
        line +
        " " +
        kind +
        " " +
        JSON.stringify(text.slice(0, 120))
    );
    throw new Error(
      "Localize new UI text and check the message keys and parameters.\n" +
        lines.join("\n")
    );
  }
}

module.exports = { checkUiCopy };
