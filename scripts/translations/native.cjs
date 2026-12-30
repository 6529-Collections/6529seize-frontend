"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

// Preserve the English namespaces and typed feature dictionaries. Record a
// source location only when its ID, locale and current wording all agree.
const tuplePrefix = new Map([
  ["date-countdown.ts", "dateCountdown."],
  ["pagination.ts", "common.pagination."],
]);
const tupleLocales = ["en-US", "en-GB", "fr-FR", "es-ES", "de-DE"];

function matchesLocale(node, locale) {
  const name = node.name.text;
  const prefix = /^(EN_GB|FR|ES|DE)_/u.exec(name)?.[1];
  if (locale === "en-US") return !prefix;
  if (locale === "en-GB") return prefix === "EN_GB";
  return prefix === locale.slice(0, 2).toUpperCase();
}

function literalSlots(file, text, changes, locale) {
  const name = path.basename(file);
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const prefix = tuplePrefix.get(name);
  const index = tupleLocales.indexOf(locale);
  let keys = [];

  function record(key, node) {
    const change = changes.get(key);
    if (
      !change ||
      !node ||
      !ts.isStringLiteral(node) ||
      node.text !== change.before
    )
      return;
    change.slots.push({ file, start: node.getStart(source), end: node.end });
  }

  function property(node) {
    const key = node.name.text;
    const value = node.initializer;
    if (prefix && ts.isArrayLiteralExpression(value)) {
      record(prefix + key, value.elements[index]);
    } else if (ts.isStringLiteral(value)) {
      if (changes.has(key)) record(key, value);
      else if (locale === "en-US") {
        for (const id of changes.keys())
          if (id.endsWith("." + key)) record(id, value);
      }
    }
  }

  function variable(node) {
    // Some small dictionaries use a static list of IDs and one tuple per locale.
    if (node.name.text.endsWith("_MESSAGE_KEYS")) {
      let list = node.initializer;
      while (
        list &&
        (ts.isAsExpression(list) || ts.isSatisfiesExpression(list))
      )
        list = list.expression;
      if (list && ts.isArrayLiteralExpression(list))
        keys = list.elements.map((item) => item.text);
    }
    if (!prefix && name !== locale + ".ts" && !matchesLocale(node, locale))
      return;
    const call = node.initializer;
    if (call && ts.isCallExpression(call) && call.arguments.length === 1) {
      const values = call.arguments[0];
      if (
        ts.isArrayLiteralExpression(values) &&
        keys.length === values.elements.length
      ) {
        keys.forEach((key, i) => {
          if (changes.has(key)) record(key, values.elements[i]);
          else
            for (const id of changes.keys())
              if (id.endsWith("." + key)) record(id, values.elements[i]);
        });
      }
    }
    ts.forEachChild(node, visit);
  }

  function visit(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name))
      return variable(node);
    if (ts.isPropertyAssignment(node)) property(node);
    ts.forEachChild(node, visit);
  }
  visit(source);
}

function planTypedChanges(plan, directory, locale, changes) {
  const edits = new Map();
  const files = new Map();
  for (const name of fs.readdirSync(directory)) {
    if (!name.endsWith(".ts")) continue;
    if (/^[a-z]{2}-[A-Z][A-Za-z]+\.ts$/u.test(name) && name !== locale + ".ts")
      continue;
    const file = path.join(directory, name);
    const text = plan.get(file) ?? fs.readFileSync(file, "utf8");
    if (
      name !== locale + ".ts" &&
      locale !== "en-US" &&
      !text.includes("export const " + locale.slice(0, 2).toUpperCase() + "_")
    )
      continue;
    files.set(file, text);
    literalSlots(file, text, changes, locale);
  }
  for (const { key, after, slots } of changes.values()) {
    assert.equal(
      slots.length,
      1,
      locale + " " + key + " needs a unique keyed string literal"
    );
    const [{ file, start, end }] = slots;
    const entries = edits.get(file) ?? [];
    entries.push({ start, end, value: JSON.stringify(after) });
    edits.set(file, entries);
  }
  for (const [file, entries] of edits) {
    let text = files.get(file);
    for (const { start, end, value } of entries.sort(
      (a, b) => b.start - a.start
    )) {
      text = text.slice(0, start) + value + text.slice(end);
    }
    plan.set(file, text);
  }
}

function planNative(plan, directory, locale, changes) {
  if (!changes.size) return;
  for (const name of fs.readdirSync(directory)) {
    if (!name.endsWith("." + locale + ".json")) continue;
    const file = path.join(directory, name);
    const text = fs.readFileSync(file, "utf8");
    const data = JSON.parse(text);
    let updated = false;
    for (const [id, old] of Object.entries(data)) {
      const change = changes.get(id);
      if (change?.before !== old) continue;
      data[id] = change.after;
      changes.delete(id);
      updated = true;
    }
    if (updated) {
      const newline = text.includes("\r\n") ? "\r\n" : "\n";
      plan.set(
        file,
        JSON.stringify(data, null, 2).replaceAll("\n", newline) + newline
      );
    }
  }
  if (changes.size) planTypedChanges(plan, directory, locale, changes);
}

module.exports = { planNative };
