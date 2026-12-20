"use strict";

const ts = require("typescript");
const SOURCE =
  /^(?:(?:app|components|config|constants|contexts|entities|errors|helpers|hooks|lib|services|shared|store|types|utils|wagmiConfig)\/|standalone\/[^/]+\/src\/).*\.[cm]?[jt]sx?$/u;

function isUiSource(file) {
  return (
    SOURCE.test(file) &&
    !/(?:\.(?:d|spec|test|stories)\.[cm]?[jt]sx?$|\/(?:__tests__|__mocks__)\/)/u.test(
      file
    )
  );
}

const UI_PROPERTY =
  /^(?:alt|title|label|placeholder|tooltip|data-tooltip-content|heading|subtitle|description|emptyText|emptyMessage|accessibleName|accessibilityLabel|helperText|statusText|errorMessage|buttonText|message|[a-z]\w*(?:Label|Tooltip|Placeholder)|aria-(?:label|description|roledescription|placeholder|valuetext))$/u;
const FEEDBACK =
  /^(?:(?:window\.|globalThis\.)?(?:alert|confirm|prompt)|toast(?:\.(?:success|error|info|warning))?|(?:set|show|add|push)(?:Toast|Error|ErrorMessage|SuccessMessage|Title|Message))$/u;
const VALUE_OPERATORS = new Set([
  ts.SyntaxKind.PlusToken,
  ts.SyntaxKind.QuestionQuestionToken,
  ts.SyntaxKind.BarBarToken,
]);

// Only complete names and units qualify. "Open OpenSea" still needs a message.
const FIXED_NAMES = new Set([
  "6529",
  "6529.io",
  "6529 Seize",
  "6529 Gradient",
  "6529 Validator",
  "The Memes",
  "Meme Lab",
  "NextGen",
  "OpenSea",
  "GitHub",
  "Arweave",
  "Magic Eden",
  "Blur",
  "Safe{Wallet}",
  "Ethereum",
  "Etherscan",
  "ETH",
  "WETH",
  "TDH",
  "xTDH",
  "REP",
  "NIC",
  "NFT",
  "IPFS",
  "ENS",
  "UTC",
  "GIF",
  "PNG",
  "SVG",
  "JPEG",
  "WEBP",
  "PDF",
  "JSON",
  "CSV",
  "HTML",
  "KB",
  "MB",
  "GB",
  "px",
]);

function normalize(text) {
  return text.replaceAll(/\s+/gu, " ").trim();
}

function isCopy(text) {
  // A localized document title may leave only its separators and site name.
  const name = text.replace(/^[| ]+/u, "").replace(/:$/u, "");
  if (!/\p{L}/u.test(text) || FIXED_NAMES.has(name)) return false;
  // Bare URLs, account handles, hexadecimal addresses and email addresses.
  return !/^(?:(?:https?:\/\/|ipfs:\/\/|mailto:|@)\S+|0x[\da-f]+|[^\s@]+@[^\s@]+\.[^\s@]+)$/iu.test(
    text
  );
}

function unwrap(node) {
  while (
    node &&
    (ts.isParenthesizedExpression(node) ||
      ts.isAsExpression(node) ||
      ts.isSatisfiesExpression(node) ||
      ts.isNonNullExpression(node))
  ) {
    node = node.expression;
  }
  return node;
}

// Only follow branches that supply the rendered value. Comparisons, condition
// operands, object keys and arguments to arbitrary helpers are not UI text.
function values(node, visit) {
  const value = unwrap(node);
  if (!value) return;
  if (ts.isConditionalExpression(value)) {
    values(value.whenTrue, visit);
    values(value.whenFalse, visit);
  } else if (ts.isBinaryExpression(value)) {
    if (VALUE_OPERATORS.has(value.operatorToken.kind)) {
      values(value.left, visit);
      values(value.right, visit);
    } else if (
      value.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken
    ) {
      values(value.right, visit);
    }
  } else {
    visit(value);
  }
}

function literalText(node) {
  if (ts.isJsxText(node)) {
    return node.text
      .replaceAll("&#64;", "@")
      .replaceAll(
        /&(?:nbsp|bull|middot|hellip|ndash|mdash|amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);/giu,
        " "
      );
  }
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isTemplateExpression(node)) {
    return [
      node.head.text,
      ...node.templateSpans.map((span) => span.literal.text),
    ].join(" ");
  }
  return "";
}

function copyValues(node, report, constants, seen = new Set()) {
  values(node, (value) => {
    if (ts.isIdentifier(value) && !seen.has(value.text)) {
      seen.add(value.text);
      copyValues(constants.get(value.text), report, constants, seen);
    } else {
      const text = normalize(literalText(value));
      if (isCopy(text)) report(text);
      if (ts.isTemplateExpression(value)) {
        for (const span of value.templateSpans)
          copyValues(span.expression, report, constants, seen);
      }
    }
  });
}

function messageImports(source) {
  const calls = new Map();
  for (const statement of source.statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      statement.moduleSpecifier.text !== "@/i18n/messages"
    )
      continue;
    const bindings = statement.importClause?.namedBindings;
    if (!bindings || !ts.isNamedImports(bindings)) continue;
    for (const item of bindings.elements) {
      const original = (item.propertyName ?? item.name).text;
      if (["t", "tRich", "getMessageLocale"].includes(original))
        calls.set(item.name.text, original);
    }
  }
  return calls;
}

function suppliedParameters(arg) {
  if (!arg) return new Set();
  if (!ts.isObjectLiteralExpression(arg)) return null;
  const names = new Set();
  for (const prop of arg.properties) {
    if (!prop.name || ts.isComputedPropertyName(prop.name)) return null;
    names.add(prop.name.text);
  }
  return names;
}

function checkMessage(key, call, name, dictionary, report) {
  if (!key || !ts.isStringLiteralLike(key)) return;
  if (!Object.hasOwn(dictionary, key.text)) {
    report("unknown key", key.text);
    return;
  }
  if (name === "getMessageLocale") return;
  const params = suppliedParameters(unwrap(call.arguments[2]));
  if (!params) return;
  const placeholders = dictionary[key.text].matchAll(
    /Safe\{Wallet\}|\{(\w+)\}/gu
  );
  for (const [, param] of placeholders) {
    if (param && !params.has(param))
      report("missing interpolation", key.text + " {" + param + "}");
  }
}

// These two components index closed maps of message IDs. The label tokens
// select translations. They are never passed through as user-facing text.
function isMessageToken(attribute, source, dictionary) {
  if (!attribute.initializer || !ts.isStringLiteralLike(attribute.initializer))
    return false;
  const tag = attribute.parent.parent.tagName.getText(source);
  const prop = attribute.name.getText(source);
  const text = attribute.initializer.text;
  if (prop === "message" && tag === "ActivityTooltipText")
    return Object.hasOwn(dictionary, text);
  if (prop !== "label") return false;
  return (
    tag === "StreamToolsLabel" && ["notice", "back", "eyebrow"].includes(text)
  );
}

function visibleValue(node, source, dictionary) {
  if (ts.isJsxText(node)) return ["text", node];
  if (ts.isJsxExpression(node) && !ts.isJsxAttribute(node.parent))
    return ["text", node.expression];
  if (ts.isJsxAttribute(node)) {
    const key = node.name.getText(source);
    if (UI_PROPERTY.test(key) && !isMessageToken(node, source, dictionary)) {
      const value = node.initializer;
      return [
        key,
        value && ts.isJsxExpression(value) ? value.expression : value,
      ];
    }
  }
  if (
    ts.isCallExpression(node) &&
    FEEDBACK.test(node.expression.getText(source))
  ) {
    const arg = node.arguments[0];
    if (arg && ts.isObjectLiteralExpression(arg)) return null;
    return ["feedback", arg];
  }
  if (ts.isPropertyAssignment(node) && UI_PROPERTY.test(node.name.text)) {
    const call = node.parent.parent;
    if (
      ts.isCallExpression(call) &&
      FEEDBACK.test(call.expression.getText(source))
    ) {
      return ["feedback", node.initializer];
    }
  }
  return null;
}

function scanSource(file, sourceText, dictionary) {
  const source = ts.createSourceFile(
    file,
    sourceText,
    ts.ScriptTarget.Latest,
    true
  );
  if (source.parseDiagnostics.length)
    throw new Error("Cannot parse UI source " + file);
  const calls = messageImports(source);
  const issues = [];
  function visit(node, scope) {
    const constants =
      ts.isBlock(node) || ts.isFunctionLike(node) ? new Map(scope) : scope;
    if (ts.isParameter(node) && ts.isIdentifier(node.name))
      constants.delete(node.name.text);
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
      const name = node.name.text;
      if (node.parent.flags & ts.NodeFlags.Const)
        constants.set(name, node.initializer);
      else constants.delete(name);
    }
    const report = (kind, text) => {
      const line =
        source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
      issues.push({ file, line, kind, text });
    };
    const visible = visibleValue(node, source, dictionary);
    if (visible)
      copyValues(visible[1], (text) => report(visible[0], text), constants);
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const name = calls.get(node.expression.text);
      if (name)
        values(node.arguments[1], (key) =>
          checkMessage(key, node, name, dictionary, report)
        );
    }
    ts.forEachChild(node, (child) => visit(child, constants));
  }
  visit(source, new Map());
  return issues;
}

function isMessageError(issue) {
  return issue.kind === "unknown key" || issue.kind === "missing interpolation";
}

function newIssues(current, previous) {
  const counts = new Map();
  const id = (issue) => JSON.stringify([issue.file, issue.kind, issue.text]);
  for (const issue of previous) {
    const key = id(issue);
    counts.set(key, 1 + (counts.get(key) ?? 0));
  }
  return current.filter((issue) => {
    if (isMessageError(issue)) return true;
    const key = id(issue);
    const remaining = counts.get(key);
    if (!remaining) return true;
    counts.set(key, remaining - 1);
    return false;
  });
}

module.exports = { isUiSource, isMessageError, scanSource, newIssues };
