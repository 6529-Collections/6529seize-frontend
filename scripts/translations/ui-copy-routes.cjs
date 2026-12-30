"use strict";

const path = require("node:path").posix;
const ts = require("typescript");
const { scanSource } = require("./ui-copy.cjs");

// Count potential consumers of a module. Lazy imports and shared layouts can
// reach multiple routes even though a visitor may never open the control.
function resolveModule(files, from, specifier) {
  let target;
  if (specifier.startsWith("@/")) target = specifier.slice(2);
  else if (specifier.startsWith("."))
    target = path.join(path.dirname(from), specifier);
  else return undefined;
  if (files.has(target)) return target;
  for (const suffix of [".ts", ".tsx", ".js", ".jsx"]) {
    for (const file of [target + suffix, target + "/index" + suffix]) {
      if (files.has(file)) return file;
    }
  }
  return undefined;
}

function imports(source, files) {
  const dependencies = new Set();
  function add(specifier) {
    if (!specifier || !ts.isStringLiteralLike(specifier)) return;
    const file = resolveModule(files, source.fileName, specifier.text);
    if (file) dependencies.add(file);
  }
  function visit(node) {
    if (ts.isImportDeclaration(node)) {
      if (!node.importClause?.isTypeOnly) add(node.moduleSpecifier);
    } else if (ts.isExportDeclaration(node)) {
      if (!node.isTypeOnly) add(node.moduleSpecifier);
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword
    ) {
      add(node.arguments[0]);
    } else {
      ts.forEachChild(node, visit);
    }
  }
  visit(source);
  return dependencies;
}

function routeFiles(page, graph) {
  const files = new Set([page]);
  for (let dir = path.dirname(page); dir !== "."; dir = path.dirname(dir)) {
    for (const name of [
      "layout",
      "template",
      "loading",
      "error",
      "not-found",
    ]) {
      const entry = resolveModule(graph, page, "@/" + dir + "/" + name);
      if (entry) files.add(entry);
    }
  }
  for (const file of files) {
    for (const dependency of graph.get(file)) files.add(dependency);
  }
  return files;
}

function inventory(files, read, dictionary) {
  const graph = new Map();
  const findings = new Map();
  for (const file of files) {
    const issues = scanSource(file, read(file), dictionary, (source) =>
      graph.set(file, imports(source, files))
    );
    if (issues.length) findings.set(file, issues);
  }
  const pages = [];
  for (const file of files) {
    if (!/^app\/(?:.*\/)?page\.[jt]sx?$/u.test(file)) continue;
    const modules = routeFiles(file, graph);
    pages.push({
      page: file,
      moduleCount: modules.size,
      candidateFiles: [...modules].filter((name) => findings.has(name)).sort(),
    });
  }
  return {
    moduleCount: files.size,
    pages,
    findings: [...findings.values()].flat(),
  };
}

module.exports = { inventory };
