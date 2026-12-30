"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");

const sourceLocale = "en-US";
const ukLocale = "en-GB";
const sha = (text) => createHash("sha256").update(text).digest("hex");
const digest = (value) => sha(JSON.stringify(value));

function measure(messages) {
  const keys = Object.keys(messages).sort();
  return {
    count: keys.length,
    sha256: digest(keys.map((key) => [key, messages[key]])),
  };
}

function parameters(text) {
  const tokens = /Safe\{Wallet\}|\{[A-Za-z]\w*\}/gu;
  assert.doesNotMatch(text.replace(tokens, ""), /[{}]/u);
  return (text.match(tokens) ?? []).sort();
}

function checkLocale(source, locale, entries) {
  if (locale !== ukLocale) {
    for (const key of Object.keys(source)) {
      assert.ok(Object.hasOwn(entries, key), "Missing " + locale + " " + key);
    }
  }
  for (const [key, value] of Object.entries(entries)) {
    const name = locale + " " + key;
    assert.ok(Object.hasOwn(source, key), "Unknown " + name);
    assert.ok(
      typeof value === "string" && /[^\s\p{Cf}]/u.test(value),
      "Empty " + name
    );
    assert.notEqual(value.trim(), key, "Message ID shown in " + name);
    assert.ok(!value.includes("\uFFFD"), "Unreadable character in " + name);
    assert.deepEqual(
      parameters(value),
      parameters(source[key]),
      "Placeholders changed in " + name
    );
  }
}

function catalogDigests(root, domains, plan = new Map()) {
  const hashes = {};
  for (const domain of domains) {
    const dir = path.join(root, domain);
    const names = new Set(fs.readdirSync(dir));
    for (const file of plan.keys()) {
      if (path.dirname(file) === dir) names.add(path.basename(file));
    }
    const checks = [...names].sort().map((name) => {
      const file = path.join(dir, name);
      const text = plan.get(file) ?? fs.readFileSync(file, "utf8");
      return [name, sha(text.replaceAll("\r\n", "\n"))];
    });
    hashes[domain] = digest(checks);
  }
  return hashes;
}

function makeLock(revision, dictionaries, catalogs) {
  assert.match(revision, /^[a-f0-9]{40}$/u);
  const locales = {};
  for (const [locale, entries] of Object.entries(dictionaries)) {
    checkLocale(dictionaries[sourceLocale], locale, entries);
    locales[locale] = measure(entries);
  }
  return { revision, catalogs, locales };
}

module.exports = {
  sourceLocale,
  ukLocale,
  digest,
  makeLock,
  checkLocale,
  catalogDigests,
};
