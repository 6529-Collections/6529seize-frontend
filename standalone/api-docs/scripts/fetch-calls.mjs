/**
 * Reads `fetch()` calls in the JavaScript examples of the guides, for
 * `check.mjs`: the URL literal and the HTTP method. It reads only what it can
 * be sure of, and reports an error for a call it cannot read.
 */

const CLOSING_BRACKETS = { "(": ")", "[": "]", "{": "}" };

/**
 * Index just past the string literal whose quote is at `start`. A template
 * literal's `${...}` parts are code, so a quote or bracket in them does not
 * end it.
 */
export function stringEnd(text, start) {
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

/** Index of the first character at or after `i` that is not space or a comment. */
export function skipSpace(text, i, end) {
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
 * Index of the `close` bracket that ends the code from `start`, skipping
 * strings, comments and nested brackets.
 */
export function codeEnd(text, start, close) {
  const expected = [close];
  let i = start;
  while (i < text.length) {
    const next = skipSpace(text, i, text.length);
    if (next !== i) {
      i = next;
      continue;
    }
    const char = text[i];
    if (char === '"' || char === "'" || char === "`") {
      i = stringEnd(text, i);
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
 * The text of the string literal between `start` and `end`. In a template
 * literal each `${...}` part becomes `${}`, so the check reads it as a value
 * it cannot know; a quoted string keeps its text as it is.
 */
function literalText(text, start, end) {
  const template = text[start - 1] === "`";
  let result = "";
  let i = start;
  while (i < end) {
    if (text[i] === "\\") {
      result += text.slice(i, i + 2);
      i += 2;
    } else if (template && text[i] === "$" && text[i + 1] === "{") {
      result += "${}";
      i = codeEnd(text, i + 2, "}") + 1;
    } else {
      result += text[i];
      i += 1;
    }
  }
  return result;
}

/**
 * The key of the object property that starts at `i`: its name, whether
 * `get`, `set`, `async` or `*` comes before it, and the index after it.
 * Undefined for a key it cannot read, such as a computed one.
 */
function readKey(text, i, close) {
  let modified = false;
  for (;;) {
    if (text[i] === "*") {
      modified = true;
      i = skipSpace(text, i + 1, close);
      continue;
    }
    const word = text.slice(i, close).match(/^(?:get|set|async)(?![\w$])/);
    if (!word) break;
    const next = skipSpace(text, i + word[0].length, close);
    // `get` before `:`, `(`, `,` or the end is a key named get.
    if (next >= close || ":(,".includes(text[next])) break;
    modified = true;
    i = next;
  }
  let end;
  let name;
  if (text[i] === '"' || text[i] === "'") {
    end = stringEnd(text, i);
    name = text.slice(i + 1, end - 1);
  } else {
    const word = text.slice(i, close).match(/^[\w$]+/);
    if (!word) return undefined;
    end = i + word[0].length;
    name = word[0];
  }
  // An escape can spell any name.
  if (name.includes("\\") || text[end] === "\\") return undefined;
  return { name, modified, after: skipSpace(text, end, close) };
}

/** Index of the comma that ends the property value from `i`, or `close`. */
function valueEnd(text, i, close) {
  while (i < close && text[i] !== ",") {
    const next = skipSpace(text, i, close);
    const char = text[i];
    if (next !== i) i = next;
    else if (char === '"' || char === "'" || char === "`")
      i = stringEnd(text, i);
    else if (CLOSING_BRACKETS[char])
      i = codeEnd(text, i + 1, CLOSING_BRACKETS[char]) + 1;
    else i += 1;
  }
  return i;
}

/**
 * The method of a `fetch` call whose URL argument ends at `from` and whose
 * arguments end at `to`: GET without options or without a `method` key in the
 * options object, else that key's value. Undefined when it cannot tell:
 * options that are not an object literal; a spread, computed key or key with
 * an escape anywhere in them; `method` as an accessor, a method or a
 * shorthand; or a method value that is not one string literal.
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
  // Read every key of the object itself; nested objects, such as headers,
  // are skipped. A later `method` key replaces an earlier one.
  let method = "GET";
  i += 1;
  while ((i = skipSpace(text, i, close)) < close) {
    if (text.startsWith("...", i)) return undefined;
    const key = readKey(text, i, close);
    if (!key) return undefined;
    if (key.name !== "method") {
      i = valueEnd(text, key.after, close) + 1;
      continue;
    }
    if (key.modified || text[key.after] !== ":") return undefined;
    const valueStart = skipSpace(text, key.after + 1, close);
    if (!["'", '"', "`"].includes(text[valueStart])) return undefined;
    const end = stringEnd(text, valueStart);
    const value = text.slice(valueStart + 1, end - 1);
    // The value must be the string alone, as in `method: "POST",`.
    const next = skipSpace(text, end, close);
    if (!/^[A-Za-z]+$/.test(value) || (next < close && text[next] !== ",")) {
      return undefined;
    }
    method = value.toUpperCase();
    i = next + 1;
  }
  return method;
}

/**
 * Reads the `fetch()` call whose opening parenthesis is at `open` and whose
 * first argument is the string or template literal with its quote at `quote`.
 * Returns `{ url, method }`, where `url` is the literal's text with each
 * `${...}` part as `${}`, or `{ url, error }`: `"url"` when the first argument
 * goes on past the literal, `"escape"` when the literal's text holds an escape
 * such as `\u0026`, which would send other characters than the check reads,
 * `"quoted-substitution"` when a quoted string holds `${`, which JavaScript
 * sends as text, and `"method"` when the method cannot be read.
 */
export function readFetchCall(text, open, quote) {
  const end = stringEnd(text, quote);
  const url = literalText(text, quote + 1, end - 1);
  if (url.includes("\\")) return { url, error: "escape" };
  if (text[quote] !== "`" && url.includes("${")) {
    return { url, error: "quoted-substitution" };
  }
  const callEnd = codeEnd(text, open + 1, ")");
  const afterUrl = skipSpace(text, end, callEnd);
  if (afterUrl < callEnd && text[afterUrl] !== ",") return { url, error: "url" };
  const method = fetchMethod(text, end, callEnd);
  return method ? { url, method } : { url, error: "method" };
}
