import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { parse } from "yaml";
import { API_DOCS_BASE_PATH } from "../docs.config.mjs";
import { docsDir, repoRoot } from "./pnpm.mjs";

/**
 * Checks the API docs against the root `openapi.yaml`, without installing
 * the docs' own dependencies:
 *
 * 1. Every operation in `content/reference.json` exists in the contract.
 * 2. Every API call in a guide (`content/docs/**.mdx`) uses a method, path
 *    and query parameters the contract has, with valid literal values and
 *    every required query parameter. In shell examples a URL after `curl`
 *    takes that curl's method; in JavaScript examples every API URL is the
 *    first argument of `fetch`, whose `method` option gives the method.
 * 3. Every internal link in a guide points to a guide or reference page.
 * 4. No guide links to a page of this site by its full 6529.io URL, which
 *    the link check in 3 cannot follow.
 *
 * Then it lists the operations the docs use whose contract changed since a
 * base revision (default: the merge base with origin/main), with the guides
 * to review. That list never fails the check; the errors above do.
 *
 * Usage: 6529 run api-docs:check [-- --since <git-ref>] [-- --no-changes]
 */

const CONTRACT = "openapi.yaml";
const API_ORIGIN = "https://api.6529.io/api";
const HTTP_METHODS = [
  "get",
  "put",
  "post",
  "delete",
  "options",
  "head",
  "patch",
  "trace",
];
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/**
 * A full 6529.io URL to a page of this site. Guides link to their pages by
 * path (`/concepts`), so the link check can tell whether the page exists.
 */
const SELF_LINK = new RegExp(
  String.raw`https?://(?:www\.)?6529\.io` +
    API_DOCS_BASE_PATH.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`) +
    String.raw`(?![\w-])[^\s)"'<>]*`,
  "g"
);
const SCRIPT_LANGUAGES = new Set([
  "js",
  "javascript",
  "mjs",
  "cjs",
  "jsx",
  "ts",
  "typescript",
  "tsx",
]);
const API_URL = /https:\/\/api\.6529\.io\/api(\/[^\s"'`<>)\\]*)?/g;
const INTERNAL_LINK = /\]\((\/[^)\s]*)\)|\bhref=["'](\/[^"']*)["']/g;

const guidesDir = path.join(docsDir, "content", "docs");
const referenceFile = path.join(docsDir, "content", "reference.json");
const rel = (file) => path.relative(repoRoot, file);

const args = process.argv.slice(2).filter((arg) => arg !== "--");
const skipChanges = args.includes("--no-changes");
const sinceIndex = args.indexOf("--since");
const sinceArg =
  sinceIndex >= 0
    ? args[sinceIndex + 1]
    : args.find((arg) => arg.startsWith("--since="))?.slice("--since=".length);

const errors = [];
const fail = (where, message) => errors.push(`${where}: ${message}`);

// --- Contract helpers -------------------------------------------------------

function indexOperations(document) {
  const byId = new Map();
  const byRoute = new Map();
  for (const [routePath, pathItem] of Object.entries(document?.paths ?? {})) {
    for (const method of HTTP_METHODS) {
      const operation = pathItem?.[method];
      if (!operation) continue;
      const entry = { path: routePath, method, operation, pathItem };
      byRoute.set(`${method} ${routePath}`, entry);
      if (operation.operationId) byId.set(operation.operationId, entry);
    }
  }
  return { document, byId, byRoute };
}

function resolvePointer(document, ref) {
  return ref
    .replace(/^#\//, "")
    .split("/")
    .map((part) => part.replaceAll("~1", "/").replaceAll("~0", "~"))
    .reduce((node, key) => node?.[key], document);
}

function resolveRef(document, value) {
  let current = value;
  const seen = new Set();
  while (typeof current?.$ref === "string" && !seen.has(current.$ref)) {
    seen.add(current.$ref);
    current = resolvePointer(document, current.$ref);
  }
  return current;
}

function collectRefs(value, found) {
  if (Array.isArray(value)) {
    for (const item of value) collectRefs(item, found);
  } else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      if (
        key === "$ref" &&
        typeof child === "string" &&
        child.startsWith("#/")
      ) {
        found.push(child);
      } else {
        collectRefs(child, found);
      }
    }
  }
}

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort((a, b) => a.localeCompare(b))
      .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

const escapePointer = (name) => name.replaceAll("~", "~0").replaceAll("/", "~1");

/**
 * Everything a reference page shows for an operation: the operation itself,
 * its path-level fields, its security (the operation's or the contract's
 * default) and every component it reaches. The backend's internal
 * `x-6529-router` block is left out, as it is on the page.
 */
function fingerprint(index, entry) {
  const operation = { ...entry.operation };
  delete operation["x-6529-router"];
  const shared = Object.fromEntries(
    Object.entries(entry.pathItem).filter(
      ([key]) => !HTTP_METHODS.includes(key)
    )
  );
  const security =
    entry.operation.security ?? index.document.security ?? [];
  const root = {
    path: entry.path,
    method: entry.method,
    shared,
    operation,
    security,
  };
  const components = {};
  const pending = [];
  collectRefs(root, pending);
  // Security requirements name their schemes instead of referencing them.
  for (const requirement of security) {
    for (const name of Object.keys(requirement ?? {})) {
      pending.push(`#/components/securitySchemes/${escapePointer(name)}`);
    }
  }
  while (pending.length > 0) {
    const ref = pending.pop();
    if (ref in components) continue;
    const target = resolvePointer(index.document, ref);
    components[ref] = target ?? null;
    collectRefs(target, pending);
  }
  return stableStringify({ root, components });
}

function parametersOf(index, entry) {
  const byKey = new Map();
  for (const raw of [
    ...(entry.pathItem.parameters ?? []),
    ...(entry.operation.parameters ?? []),
  ]) {
    const parameter = resolveRef(index.document, raw);
    if (parameter?.name)
      byKey.set(`${parameter.in}:${parameter.name}`, parameter);
  }
  return [...byKey.values()];
}

/** The contract path a concrete URL path calls, preferring literal segments. */
function matchRoute(index, pathname) {
  const segments = pathname.split("/").filter(Boolean);
  let best;
  let bestScore = -1;
  for (const routePath of Object.keys(index.document.paths ?? {})) {
    const template = routePath.split("/").filter(Boolean);
    if (template.length !== segments.length) continue;
    let score = 0;
    const matches = template.every((part, i) => {
      if (/^\{[^}]+\}$/.test(part)) return true;
      score += 1;
      return part === segments[i];
    });
    if (matches && score > bestScore) {
      best = routePath;
      bestScore = score;
    }
  }
  return best;
}

// --- Guide parsing ----------------------------------------------------------

function listFiles(dir, extensions) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((dirent) => {
    const file = path.join(dir, dirent.name);
    if (dirent.isDirectory()) return listFiles(file, extensions);
    return extensions.some((extension) => dirent.name.endsWith(extension))
      ? [file]
      : [];
  });
}

function guideUrl(file) {
  const slug = path
    .relative(guidesDir, file)
    .replace(/\.mdx$/, "")
    .split(path.sep)
    .filter((part, i, parts) => !(part === "index" && i === parts.length - 1))
    .join("/");
  return `/${slug}`;
}

// A link's page: without its fragment or query, and without a trailing slash.
function linkPage(target) {
  const cut = target.search(/[#?]/);
  const page = cut === -1 ? target : target.slice(0, cut);
  return page.length > 1 && page.endsWith("/") ? page.slice(0, -1) : page;
}

// Prose and comments can end a URL with punctuation that is not part of it.
function trimTrailingPunctuation(url) {
  let end = url.length;
  while (end > 0 && ".,;:".includes(url[end - 1])) end -= 1;
  return url.slice(0, end);
}

function urlsIn(text) {
  return [...text.matchAll(API_URL)].map((match) =>
    trimTrailingPunctuation(match[1] ?? "/")
  );
}

function curlMethod(curlArgs) {
  const explicit = curlArgs.match(
    /(?:^|\s)(?:-X|--request)\s*['"]?([A-Za-z]+)/
  );
  if (explicit) return explicit[1].toUpperCase();
  if (
    /(?:^|\s)(?:-d|--data(?:-[a-z]+)?|--json|-F|--form)(?:[\s=]|$)/.test(
      curlArgs
    )
  ) {
    return "POST";
  }
  return "GET";
}

/**
 * API calls and internal links in one guide, with their line numbers. Fails
 * full URLs to this site and API URLs a JavaScript example does not fetch.
 */
function readGuide(file) {
  const lines = readFileSync(file, "utf8").split("\n");
  const calls = [];
  const links = [];
  let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const match of line.matchAll(SELF_LINK)) {
      fail(
        `${rel(file)}:${i + 1}`,
        `links to ${match[0]} by its full URL. Link to the page by its path ` +
          "on this site, such as /concepts, so this check can verify it."
      );
    }
    const opening = line.match(/^\s*(`{3,}|~{3,})\s*([\w+-]*)/);
    if (opening && (!fence || opening[1][0] === fence.marker)) {
      if (fence?.script) calls.push(...callsInScript(file, fence));
      fence = fence
        ? null
        : {
            marker: opening[1][0],
            script: SCRIPT_LANGUAGES.has(opening[2].toLowerCase()),
            text: "",
            starts: [],
          };
      continue;
    }
    if (fence?.script) {
      fence.starts.push({ offset: fence.text.length, line: i + 1 });
      fence.text += `${line}\n`;
      continue;
    }
    if (!fence) {
      for (const url of urlsIn(line))
        calls.push({ line: i + 1, method: "GET", url });
      for (const match of line.matchAll(INTERNAL_LINK)) {
        links.push({ line: i + 1, target: match[1] ?? match[2] });
      }
      continue;
    }
    // A shell command can continue over lines that end with a backslash.
    const starts = [{ offset: 0, line: i + 1 }];
    let command = line;
    while (
      command.endsWith("\\") &&
      i + 1 < lines.length &&
      !/^\s*(`{3,}|~{3,})/.test(lines[i + 1])
    ) {
      i += 1;
      command = `${command.slice(0, -1)} `;
      starts.push({ offset: command.length, line: i + 1 });
      command += lines[i];
    }
    calls.push(...callsInCommand(command, starts));
  }
  return { calls, links };
}

/**
 * The API URLs in one shell command. A URL after `curl` takes that curl's
 * method; any other URL counts as a GET.
 */
function callsInCommand(command, starts) {
  const curlOffsets = [...command.matchAll(/\bcurl\b/g)].map(
    (match) => match.index
  );
  return [...command.matchAll(API_URL)].map((match) => {
    const line = starts.findLast(({ offset }) => offset <= match.index).line;
    const url = trimTrailingPunctuation(match[1] ?? "/");
    const curlStart = curlOffsets.findLast((offset) => offset < match.index);
    if (curlStart === undefined) return { line, method: "GET", url };
    const curlEnd =
      curlOffsets.find((offset) => offset > curlStart) ?? command.length;
    return {
      line,
      method: curlMethod(command.slice(curlStart + 4, curlEnd)),
      url,
    };
  });
}

const CLOSING_BRACKETS = { "(": ")", "[": "]", "{": "}" };

/**
 * Index just past the string literal whose quote is at `start`. A template
 * literal's `${...}` parts are code, so a quote or bracket in them does not
 * end it.
 */
function stringEnd(text, start) {
  const quote = text[start];
  let i = start + 1;
  while (i < text.length) {
    const char = text[i];
    if (char === "\\") {
      i += 2;
    } else if (char === quote) {
      return i + 1;
    } else if (quote === "`" && char === "$" && text[i + 1] === "{") {
      i = codeEnd(text, i + 2, "}") + 1;
    } else {
      i += 1;
    }
  }
  return text.length;
}

/**
 * Index of the `close` bracket that ends the code from `start`, skipping
 * strings, comments and nested brackets.
 */
function codeEnd(text, start, close) {
  const expected = [close];
  let i = start;
  while (i < text.length) {
    const char = text[i];
    if (char === '"' || char === "'" || char === "`") {
      i = stringEnd(text, i);
      continue;
    }
    if (char === "/" && (text[i + 1] === "/" || text[i + 1] === "*")) {
      const end =
        text[i + 1] === "/" ? text.indexOf("\n", i) : text.indexOf("*/", i + 2);
      i = end === -1 ? text.length : end + (text[i + 1] === "/" ? 0 : 2);
      continue;
    }
    if (CLOSING_BRACKETS[char]) {
      expected.push(CLOSING_BRACKETS[char]);
    } else if (char === expected.at(-1)) {
      expected.pop();
      if (expected.length === 0) return i;
    }
    i += 1;
  }
  return text.length;
}

/**
 * A string literal's text, with each `${...}` part of a template literal
 * replaced by `${}`, so the check reads it as a value it cannot know.
 */
function literalText(text, start, end) {
  let result = "";
  let i = start;
  while (i < end) {
    if (text[i] === "\\") {
      result += text.slice(i, i + 2);
      i += 2;
    } else if (text[i] === "$" && text[i + 1] === "{") {
      result += "${}";
      i = codeEnd(text, i + 2, "}") + 1;
    } else {
      result += text[i];
      i += 1;
    }
  }
  return result;
}

/** Index of the first character at or after `i` that is not space or a comment. */
function skipSpace(text, i, end) {
  while (i < end) {
    if (/\s/.test(text[i])) {
      i += 1;
    } else if (text.startsWith("//", i)) {
      const lineEnd = text.indexOf("\n", i);
      i = lineEnd === -1 ? end : lineEnd;
    } else if (text.startsWith("/*", i)) {
      const commentEnd = text.indexOf("*/", i + 2);
      i = commentEnd === -1 ? end : commentEnd + 2;
    } else {
      break;
    }
  }
  return i;
}

/**
 * The method of a `fetch` call whose URL literal ends at `from` and whose
 * arguments end at `to`: GET without options or without a `method` key in the
 * options object, else that key's value. Undefined when the check cannot
 * tell: options that are not an object literal, a spread or computed key
 * anywhere in them, or a method value that is not one string literal. Call
 * only when the URL argument ends at `from`.
 */
function fetchMethod(text, from, to) {
  let i = skipSpace(text, from, to);
  if (i >= to) return "GET";
  i = skipSpace(text, i + 1, to);
  if (i >= to) return "GET";
  if (text[i] !== "{") return undefined;
  const close = codeEnd(text, i + 1, "}");
  const after = skipSpace(text, close + 1, to);
  if (after < to && text[after] !== ",") return undefined;
  // Read every key of the object itself: nested objects, such as headers, are
  // skipped. A spread or a computed key could set the method, so the check
  // cannot read the method when the object has one.
  let method = "GET";
  i += 1;
  while ((i = skipSpace(text, i, close)) < close) {
    if (text.startsWith("...", i) || text[i] === "[") return undefined;
    // An accessor or a method named `method` defines it too.
    if (
      /^(?:(?:get|set|async)\s+|\*\s*)(["']?)method\1\s*\(/.test(
        text.slice(i, close)
      )
    ) {
      return undefined;
    }
    const key = text
      .slice(i, close)
      .match(/^(?:(["'])method\1|method\b)(\s*:\s*)?/);
    if (key) {
      if (!key[2]) return undefined;
      const valueStart = i + key[0].length;
      const quote = text[valueStart];
      if (!["'", '"', "`"].includes(quote)) return undefined;
      const valueEnd = stringEnd(text, valueStart);
      const value = text.slice(valueStart + 1, valueEnd - 1);
      // The value must be the string alone, as in `method: "POST",`.
      const next = skipSpace(text, valueEnd, close);
      if (!/^[A-Za-z]+$/.test(value) || (next < close && text[next] !== ",")) {
        return undefined;
      }
      method = value.toUpperCase();
      i = next + 1;
      continue;
    }
    // Skip this property to the comma after it.
    while (i < close && text[i] !== ",") {
      const char = text[i];
      const next = skipSpace(text, i, close);
      if (next !== i) i = next;
      else if (char === '"' || char === "'" || char === "`")
        i = stringEnd(text, i);
      else if (CLOSING_BRACKETS[char])
        i = codeEnd(text, i + 1, CLOSING_BRACKETS[char]) + 1;
      else i += 1;
    }
    i += 1;
  }
  return method;
}

/**
 * The API calls in one JavaScript example. Each API URL must be the first
 * argument of `fetch`, as a string or template literal that it reads to its
 * end. The options object's own `method` key, a string, gives the method (GET
 * when absent). Other API URLs, and methods it cannot read, fail.
 */
function callsInScript(file, { text, starts }) {
  const calls = [];
  for (const match of text.matchAll(API_URL)) {
    const line = starts.findLast(({ offset }) => offset <= match.index).line;
    const opening = text.slice(0, match.index).match(/\bfetch\(\s*[`"']$/);
    if (!opening) {
      const url = trimTrailingPunctuation(match[1] ?? "/");
      fail(
        `${rel(file)}:${line}`,
        `${API_ORIGIN}${url} in a JavaScript example must be the first argument of fetch(), ` +
          "with the method in its options, so this check can read the call."
      );
      continue;
    }
    const quote = match.index - 1;
    const end = stringEnd(text, quote);
    const literal = literalText(text, match.index, end - 1);
    const url = literal.slice(API_ORIGIN.length) || "/";
    const open = opening.index + opening[0].indexOf("(");
    const callEnd = codeEnd(text, open + 1, ")");
    const afterUrl = skipSpace(text, end, callEnd);
    if (afterUrl < callEnd && text[afterUrl] !== ",") {
      fail(
        `${rel(file)}:${line}`,
        `the fetch() of ${API_ORIGIN}${url} must take the URL as one string or ` +
          "template literal, so this check can read all of it."
      );
      continue;
    }
    const method = fetchMethod(text, end, callEnd);
    if (!method) {
      fail(
        `${rel(file)}:${line}`,
        `the fetch() of ${API_ORIGIN}${url} must pass an object literal with ` +
          "its method as a string, so this check can read the method."
      );
      continue;
    }
    calls.push({ line, method, url });
  }
  return calls;
}

function checkLiteralValue(index, parameter, value) {
  const schema = resolveRef(index.document, parameter.schema) ?? {};
  if (Array.isArray(schema.enum) && !schema.enum.map(String).includes(value)) {
    return `allows ${schema.enum.map((option) => JSON.stringify(String(option))).join(", ")}`;
  }
  if (schema.type === "integer" || schema.type === "number") {
    const numeric =
      schema.type === "integer" ? /^-?\d+$/ : /^-?\d+(?:\.\d+)?$/;
    if (!numeric.test(value)) return `is ${schema.type === "integer" ? "an integer" : "a number"}`;
    if (typeof schema.minimum === "number" && Number(value) < schema.minimum) {
      return `is at least ${schema.minimum}`;
    }
    if (typeof schema.maximum === "number" && Number(value) > schema.maximum) {
      return `is at most ${schema.maximum}`;
    }
  }
  if (schema.type === "boolean" && !["true", "false"].includes(value)) {
    return "is a boolean";
  }
  return null;
}

/** Validates one guide call; returns the contract entry it calls, if any. */
function checkCall(index, file, call) {
  const where = `${rel(file)}:${call.line}`;
  const [pathname, query = ""] = call.url.split("?");
  const shown = `${call.method} ${API_ORIGIN}${pathname}`;
  const routePath = matchRoute(index, pathname);
  if (!routePath) {
    fail(where, `${shown} matches no path in ${CONTRACT}.`);
    return undefined;
  }
  const entry = index.byRoute.get(`${call.method.toLowerCase()} ${routePath}`);
  if (!entry) {
    fail(
      where,
      `${shown}: ${CONTRACT} has ${routePath}, but not with ${call.method}.`
    );
    return undefined;
  }
  const label = `${call.method} ${routePath}`;
  const queryParameters = parametersOf(index, entry).filter(
    (p) => p.in === "query"
  );
  const sent = new URLSearchParams(query);
  for (const [name, value] of sent) {
    const parameter = queryParameters.find((p) => p.name === name);
    if (!parameter) {
      fail(where, `${label} has no query parameter "${name}" in ${CONTRACT}.`);
    } else if (!value.includes("$")) {
      const expected = checkLiteralValue(index, parameter, value);
      if (expected) {
        fail(
          where,
          `${label} sends ${name}=${value}, but "${name}" ${expected}.`
        );
      }
    }
  }
  for (const parameter of queryParameters) {
    if (parameter.required && !sent.has(parameter.name)) {
      fail(
        where,
        `${label} requires query parameter "${parameter.name}", which this call leaves out.`
      );
    }
  }
  return entry;
}

// --- Checks -----------------------------------------------------------------

const current = indexOperations(
  parse(readFileSync(path.join(repoRoot, CONTRACT), "utf8"))
);
const reference = JSON.parse(readFileSync(referenceFile, "utf8"));

/** Operations the docs use, keyed by operationId (or method and path). */
const used = new Map();
const useOf = (entry) => {
  const key = entry.operation.operationId ?? `${entry.method} ${entry.path}`;
  if (!used.has(key)) {
    used.set(key, { key, entry, page: undefined, guides: new Set() });
  }
  return used.get(key);
};

const referencePages = new Map();
const chapterSlugs = new Set();
for (const chapter of reference.chapters ?? []) {
  const where = `${rel(referenceFile)} (chapter "${chapter.slug}")`;
  if (!SLUG.test(chapter.slug ?? ""))
    fail(where, "chapter slug must be kebab-case.");
  if (chapterSlugs.has(chapter.slug))
    fail(where, "chapter slug is used twice.");
  chapterSlugs.add(chapter.slug);
  for (const selected of chapter.operations ?? []) {
    const page = `/reference/${chapter.slug}/${selected.slug}`;
    if (!SLUG.test(selected.slug ?? ""))
      fail(where, `${page}: page slug must be kebab-case.`);
    if (referencePages.has(page)) fail(where, `${page} is listed twice.`);
    if (!selected.title) fail(where, `${page} needs a title.`);
    referencePages.set(page, selected.operationId);
    const entry = current.byId.get(selected.operationId);
    if (!entry) {
      fail(
        where,
        `${page} selects operationId "${selected.operationId}", which ${CONTRACT} does not have. ` +
          "If it was renamed, update operationId and keep the slug; if it was removed, " +
          "delete the entry and every guide link to the page."
      );
      continue;
    }
    useOf(entry).page = page;
  }
}

const guideFiles = listFiles(guidesDir, [".mdx"]);
const guidePages = new Set(guideFiles.map(guideUrl));
let callCount = 0;
let linkCount = 0;
for (const file of guideFiles) {
  const { calls, links } = readGuide(file);
  callCount += calls.length;
  linkCount += links.length;
  for (const call of calls) {
    const entry = checkCall(current, file, call);
    if (entry) useOf(entry).guides.add(rel(file));
  }
  for (const link of links) {
    const target = linkPage(link.target);
    if (guidePages.has(target)) continue;
    const operationId = referencePages.get(target);
    if (operationId === undefined) {
      fail(
        `${rel(file)}:${link.line}`,
        `links to ${link.target}, which is not a guide or reference page.`
      );
      continue;
    }
    const entry = current.byId.get(operationId);
    if (entry) useOf(entry).guides.add(rel(file));
  }
}

// --- Report -----------------------------------------------------------------

console.log(`API docs check against ${CONTRACT}`);
console.log(
  `  ${referencePages.size} reference pages, ${callCount} API calls and ${linkCount} links in ${guideFiles.length} guides`
);

// NOSONAR S4036: a developer-run local check; git comes from the developer's own PATH, as in a shell.
function git(gitArgs) {
  return execFileSync("git", gitArgs, { // NOSONAR S4036
    cwd: repoRoot,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function reportChanges() {
  let base = sinceArg;
  let baseLabel = sinceArg;
  try {
    if (!base) {
      base = git(["merge-base", "HEAD", "origin/main"]).trim();
      baseLabel = `${base.slice(0, 10)} (merge base with origin/main)`;
    }
    const previous = indexOperations(
      parse(git(["show", `${base}:${CONTRACT}`]))
    );
    // A renamed operation is found by its method and path.
    const before = (entry) =>
      (entry.operation.operationId &&
        previous.byId.get(entry.operation.operationId)) ||
      previous.byRoute.get(`${entry.method} ${entry.path}`);
    const uses = [...used.values()];
    const added = uses.filter(({ entry }) => !before(entry));
    const changed = uses.filter(({ entry }) => {
      const old = before(entry);
      return old && fingerprint(previous, old) !== fingerprint(current, entry);
    });
    console.log("");
    if (changed.length === 0 && added.length === 0) {
      console.log(
        `No contract changes since ${baseLabel} in operations the docs use.`
      );
      return;
    }
    const list = (heading, items) => {
      if (items.length === 0) return;
      console.log(heading);
      for (const { key, entry, page, guides } of items) {
        console.log(`  ${key}  ${entry.method.toUpperCase()} ${entry.path}`);
        if (page)
          console.log(
            `    ${page} regenerates from the contract on the next api-docs:build`
          );
        for (const guide of [...guides].sort((a, b) => a.localeCompare(b)))
          console.log(`    review the text of ${guide}`);
      }
    };
    list(`Review needed: the contract changed since ${baseLabel} for:`, changed);
    list(
      `Review needed: the docs use operations the contract at ${baseLabel} did not have:`,
      added
    );
    console.log(
      "Follow ops/skills/api-docs/SKILL.md for what to review in each guide."
    );
  } catch (error) {
    const reason = error.stderr?.toString().trim() || error.message;
    console.log(
      `\nSkipped the change report (${reason.split("\n")[0]}). Pass --since <git-ref> to compare with another revision.`
    );
  }
}

if (!skipChanges) reportChanges();

if (errors.length > 0) {
  console.error(
    `\n${errors.length} problem${errors.length === 1 ? "" : "s"} to fix (see ops/skills/api-docs/SKILL.md):`
  );
  for (const message of errors) console.error(`  ${message}`);
  process.exit(1);
}
console.log("\nAPI docs match the contract.");
