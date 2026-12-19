#!/usr/bin/env node

require("./require-6529-command.cjs");

const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const ts = require("typescript");
const { preparePinnedOpenApiJar } = require("./openapi-jar.cjs");

const repoRoot = path.resolve(__dirname, "..");
const generatedDir = path.join(repoRoot, "generated");
const tmpGeneratorDir = path.join(repoRoot, "tmp_gen_outp");
const tmpFinalDir = path.join(repoRoot, "tmp_gen_final");
const backupDir = path.join(
  repoRoot,
  `.generated-backup-${process.pid}-${Date.now()}`
);
const contractModelsWithUnusedImports = new Set([
  "ApiChainRelayPendingRequest.ts",
  "ApiChainRelayPendingRequestOpType.ts",
  "ApiChainRelayPendingSigner.ts",
  "ApiChainRelaySubmitResult.ts",
  "ApiCompletedIdentity.ts",
  "ApiCompletedWave.ts",
  "ApiDropForgeAirdropBatch.ts",
  "ApiDropForgeAirdropReservation.ts",
  "ApiDropForgeManualProgress.ts",
  "ApiMemesAirdropPolicy.ts",
  "ApiWavePendingEntries.ts",
  "ApiWavePendingEntry.ts",
]);
const contractSerializerImports = new Set([
  "../models/ApiCompletedWave",
  "../models/ApiDropForgeAction",
  "../models/ApiDropForgeAirdropReservation",
  "../models/ApiDropForgeLaunch",
  "../models/ApiDropForgeManualProgress",
  "../models/ApiDropForgeManualRequest",
  "../models/ApiMemesAirdropPolicy",
]);

function removePath(targetPath) {
  fs.rmSync(targetPath, { recursive: true, force: true });
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

function exitCodeFor(error) {
  if (error && typeof error === "object" && "exitCode" in error) {
    const exitCode = Number(error.exitCode);
    if (Number.isInteger(exitCode) && exitCode > 0) {
      return exitCode;
    }
  }

  return 1;
}

function removePathBestEffort(targetPath, description) {
  try {
    removePath(targetPath);
  } catch (error) {
    console.warn(
      `Warning: failed to remove ${description}: ${errorMessage(error)}`
    );
  }
}

function assertDirectory(targetPath, description) {
  let stats;
  try {
    stats = fs.statSync(targetPath);
  } catch {
    throw new Error(`Missing ${description}: ${targetPath}`);
  }

  if (!stats.isDirectory()) {
    throw new Error(`${description} is not a directory: ${targetPath}`);
  }
}

function referencedIdentifiers(file) {
  const referenced = new Set();
  function visit(node) {
    if (ts.isImportDeclaration(node)) return;
    if (ts.isIdentifier(node)) referenced.add(node.text);
    ts.forEachChild(node, visit);
  }
  visit(file);
  return referenced;
}

function removeUnusedGeneratedImports(fileName, source) {
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest);
  const referenced = referencedIdentifiers(file);
  const serializer = path.basename(fileName) === "ObjectSerializer.ts";
  let updated = source;

  for (const statement of file.statements.toReversed()) {
    if (!ts.isImportDeclaration(statement)) continue;
    const { importClause, moduleSpecifier } = statement;
    if (
      serializer &&
      (!ts.isStringLiteral(moduleSpecifier) ||
        (!moduleSpecifier.text.startsWith("../models/ApiChainRelay") &&
          !contractSerializerImports.has(moduleSpecifier.text)))
    )
      continue;

    const bindings = importClause?.namedBindings;
    if (importClause?.name || !bindings || !ts.isNamedImports(bindings))
      continue;
    const used = bindings.elements.filter(({ name }) =>
      referenced.has(name.text)
    );
    if (used.length === bindings.elements.length) continue;

    if (used.length === 0) {
      const end =
        source[statement.end] === "\n" ? statement.end + 1 : statement.end;
      updated = updated.slice(0, statement.getStart(file)) + updated.slice(end);
    } else {
      const names = used.map((binding) => binding.getText(file)).join(", ");
      updated =
        updated.slice(0, bindings.getStart(file)) +
        `{ ${names} }` +
        updated.slice(bindings.end);
    }
  }
  return updated;
}

function normalizeGeneratedTypes(rootDir) {
  for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    const entryPath = path.join(rootDir, entry.name);

    if (entry.isDirectory()) {
      normalizeGeneratedTypes(entryPath);
      continue;
    }

    if (!entry.isFile() || !/\.(ts|tsx)$/.test(entry.name)) {
      continue;
    }

    const original = fs.readFileSync(entryPath, "utf8");
    let normalized = original.replace(/\r\n?/g, "\n");
    // Keep the cleanup scoped to the affected models and serializer imports.
    if (
      entry.name === "ObjectSerializer.ts" ||
      contractModelsWithUnusedImports.has(entry.name) ||
      /^ApiChainRelay(?:PendingOperation|PendingRequestRequired|SubmitSignature)Not\w*\.ts$/u.test(
        entry.name
      )
    ) {
      normalized = removeUnusedGeneratedImports(entryPath, normalized);
    }
    const content = normalized.startsWith("// @ts-nocheck\n")
      ? normalized
      : `// @ts-nocheck\n${normalized}`;

    if (content !== original) {
      fs.writeFileSync(entryPath, content, "utf8");
    }
  }
}

function replaceGeneratedDir() {
  const hadGeneratedDir = fs.existsSync(generatedDir);

  if (hadGeneratedDir) {
    fs.renameSync(generatedDir, backupDir);
  }

  try {
    fs.renameSync(tmpFinalDir, generatedDir);
  } catch (error) {
    if (hadGeneratedDir && !fs.existsSync(generatedDir)) {
      try {
        fs.renameSync(backupDir, generatedDir);
      } catch (restoreError) {
        throw new Error(
          `Failed to restore previous generated directory: ${errorMessage(
            restoreError
          )}`,
          { cause: error }
        );
      }
    }
    throw error;
  }

  if (hadGeneratedDir) {
    removePathBestEffort(backupDir, "generated backup directory");
  }
}

async function runGenerator() {
  const generatorMain = path.join(
    "node_modules",
    "@openapitools",
    "openapi-generator-cli",
    "main"
  );

  await preparePinnedOpenApiJar();
  const result = spawnSync(
    process.execPath,
    [
      generatorMain,
      "generate",
      "-i",
      "openapi.yaml",
      "-g",
      "typescript",
      "-o",
      "tmp_gen_outp",
      "--additional-properties=modelPropertyNaming=snake_case",
    ],
    {
      cwd: repoRoot,
      // The CLI prefers these environment paths to cwd for its config.
      env: { ...process.env, PWD: repoRoot, INIT_CWD: repoRoot },
      stdio: "inherit",
      shell: false,
    }
  );

  if (result.error) {
    throw result.error;
  }

  if (result.signal) {
    throw new Error(`OpenAPI generator terminated by signal ${result.signal}`);
  }

  if (result.status !== 0) {
    const error = new Error(
      `OpenAPI generator exited with status ${result.status ?? 1}`
    );
    error.exitCode = result.status ?? 1;
    throw error;
  }
}

async function main() {
  try {
    removePath(tmpGeneratorDir);
    removePath(tmpFinalDir);
    removePath(backupDir);

    await runGenerator();

    const generatedModelsDir = path.join(tmpGeneratorDir, "models");
    assertDirectory(generatedModelsDir, "generated models directory");

    fs.mkdirSync(tmpFinalDir, { recursive: true });
    fs.renameSync(generatedModelsDir, path.join(tmpFinalDir, "models"));

    const httpDir = path.join(tmpFinalDir, "http");
    fs.mkdirSync(httpDir, { recursive: true });
    fs.writeFileSync(
      path.join(httpDir, "http.ts"),
      "export type HttpFile = any;\n",
      "utf8"
    );

    removePath(path.join(tmpFinalDir, "models", "all.ts"));
    normalizeGeneratedTypes(tmpFinalDir);
    replaceGeneratedDir();

    removePath(tmpGeneratorDir);
  } catch (error) {
    console.error(errorMessage(error));
    process.exitCode = exitCodeFor(error);
  } finally {
    removePathBestEffort(tmpGeneratorDir, "OpenAPI generator output directory");
    removePathBestEffort(tmpFinalDir, "OpenAPI final staging directory");
    if (fs.existsSync(generatedDir)) {
      removePathBestEffort(backupDir, "generated backup directory");
    }
  }
}

void main();
