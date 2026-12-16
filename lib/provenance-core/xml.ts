// Copied from 6529-Collections/6529-provenance-app src/xml.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
//
// A small XML writer for the LIDO and PREMIS exports. It builds a tree and serializes it with
// two-space indentation, so the same input always gives the same bytes. Text and attribute values are
// escaped, and characters XML 1.0 cannot carry are removed, so any record text gives well-formed
// output. Names are never escaped: `el` refuses an element or attribute name that is not an ASCII
// XML name, and a child that is neither text nor an element `el` made, so a value read from a
// record can only ever be text.

/** An element: its qualified name, its attributes in order, and its children. */
export interface XmlElement {
  name: string;
  attrs: [string, string][];
  children: XmlNode[];
}

/** A child node: an element, or text. */
export type XmlNode = XmlElement | string;

// An ASCII XML qualified name: a name, or a prefix and a local name joined by one colon. Every
// name the exports write is one; a name from anywhere else is refused, never escaped.
const XML_NAME = /^[A-Za-z_][A-Za-z0-9._-]*(?::[A-Za-z_][A-Za-z0-9._-]*)?$/;

/** The elements `el` made. Any other object given as a child is refused. */
const MADE = new WeakSet<XmlElement>();

function checkName(name: unknown, what: string): string {
  if (typeof name !== "string" || !XML_NAME.test(name))
    throw new TypeError(
      `An XML ${what} name is an ASCII XML name, not ${JSON.stringify(String(name).slice(0, 60))}.`,
    );
  return name;
}

function checkChild(c: unknown): XmlNode {
  if (typeof c === "string") return c;
  if (typeof c === "object" && c !== null && MADE.has(c as XmlElement)) return c as XmlElement;
  throw new TypeError(`An XML child is text or an element el() made, not a ${typeof c}.`);
}

/**
 * An element. Attributes whose value is `undefined` are left out, and children that are
 * `undefined`, `false` or `null`, alone or in an array, are skipped, so optional parts can be
 * written inline. Throws a TypeError for an element or attribute name that is not an ASCII XML
 * name, an attribute value that is not a string or a number, and a child that is not text or an
 * element `el` made. The element is frozen.
 */
export function el(
  name: string,
  attrs: Record<string, string | number | undefined> | undefined,
  ...children: (XmlNode | (XmlNode | undefined | false | null)[] | undefined | false | null)[]
): XmlElement {
  checkName(name, "element");
  const list: [string, string][] = [];
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === undefined) continue;
    checkName(k, "attribute");
    if (typeof v !== "string" && typeof v !== "number")
      throw new TypeError(`The XML attribute ${k} has a ${typeof v} value; it takes a string or a number.`);
    list.push(Object.freeze([k, String(v)]) as [string, string]);
  }
  const kids: XmlNode[] = [];
  for (const c of children) {
    if (c === undefined || c === false || c === null) continue;
    if (Array.isArray(c)) {
      for (const k of c) if (k !== undefined && k !== false && k !== null) kids.push(checkChild(k));
    } else kids.push(checkChild(c));
  }
  const element: XmlElement = Object.freeze({
    name,
    attrs: Object.freeze(list) as [string, string][],
    children: Object.freeze(kids) as XmlNode[],
  });
  MADE.add(element);
  return element;
}

/** An element holding only text, or `undefined` when the text is missing or empty. */
export function textEl(
  name: string,
  text: string | number | undefined,
  attrs?: Record<string, string | number | undefined>,
): XmlElement | undefined {
  if (text === undefined) return undefined;
  if (typeof text !== "string" && typeof text !== "number")
    throw new TypeError(`The text of an XML element is a string or a number, not a ${typeof text}.`);
  const value = String(text);
  if (value === "") return undefined;
  return el(name, attrs, value);
}

// XML 1.0 allows tab, newline, carriage return and U+0020 up, less the surrogates and U+FFFE/U+FFFF.
const NOT_XML_CHAR = /[^\t\n\r -퟿-�\u{10000}-\u{10FFFF}]/gu;

/**
 * Text for an element, with `&`, `<`, `>` and carriage returns escaped and non-XML characters
 * removed. A parser turns a raw carriage return in text into a line feed, so only `&#13;` keeps it.
 */
export function escapeText(text: string): string {
  return text
    .replace(NOT_XML_CHAR, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\r/g, "&#13;");
}

/** An attribute value, with quotes, `&`, `<`, `>` and line breaks escaped. */
export function escapeAttr(text: string): string {
  return escapeText(text)
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    .replace(/\t/g, "&#9;")
    .replace(/\n/g, "&#10;");
}

function serialize(node: XmlElement, depth: number, out: string[]): void {
  if (!MADE.has(node)) throw new TypeError("An XML element to serialize is one el() made.");
  const pad = "  ".repeat(depth);
  const attrs = node.attrs.map(([k, v]) => ` ${k}="${escapeAttr(v)}"`).join("");
  if (node.children.length === 0) {
    out.push(`${pad}<${node.name}${attrs}/>`);
    return;
  }
  // An element whose children are all text keeps them on its own line, so no whitespace is added
  // to the value.
  if (node.children.every((c) => typeof c === "string")) {
    out.push(
      `${pad}<${node.name}${attrs}>${(node.children as string[]).map(escapeText).join("")}</${node.name}>`,
    );
    return;
  }
  out.push(`${pad}<${node.name}${attrs}>`);
  for (const c of node.children) {
    if (typeof c === "string") out.push(`${pad}  ${escapeText(c)}`);
    else serialize(c, depth + 1, out);
  }
  out.push(`${pad}</${node.name}>`);
}

/** A whole document: the XML declaration, the root element, and a final newline. */
export function xmlDocument(root: XmlElement): string {
  const out = ['<?xml version="1.0" encoding="UTF-8"?>'];
  serialize(root, 0, out);
  return out.join("\n") + "\n";
}
