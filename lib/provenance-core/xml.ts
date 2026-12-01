// Copied from 6529-Collections/6529-provenance-app src/xml.ts at commit 87df70feabb864a94a1e2e9d312ef9d3c256e8f9.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
//
// A small XML writer for the LIDO and PREMIS exports. It builds a tree and serializes it with
// two-space indentation, so the same input always gives the same bytes. Text and attribute values are
// escaped, and characters XML 1.0 cannot carry are removed, so any record text gives well-formed
// output.

/** An element: its qualified name, its attributes in order, and its children. */
export interface XmlElement {
  name: string;
  attrs: [string, string][];
  children: XmlNode[];
}

/** A child node: an element, or text. */
export type XmlNode = XmlElement | string;

/**
 * An element. Attributes whose value is `undefined` are left out, and children that are
 * `undefined`, `false` or `null`, alone or in an array, are skipped, so optional parts can be
 * written inline.
 */
export function el(
  name: string,
  attrs: Record<string, string | number | undefined> | undefined,
  ...children: (XmlNode | (XmlNode | undefined)[] | undefined | false | null)[]
): XmlElement {
  const list: [string, string][] = [];
  for (const [k, v] of Object.entries(attrs ?? {})) if (v !== undefined) list.push([k, String(v)]);
  const kids: XmlNode[] = [];
  for (const c of children) {
    if (c === undefined || c === false || c === null) continue;
    if (Array.isArray(c)) {
      for (const k of c) if (k !== undefined) kids.push(k);
    } else kids.push(c);
  }
  return { name, attrs: list, children: kids };
}

/** An element holding only text, or `undefined` when the text is missing or empty. */
export function textEl(
  name: string,
  text: string | number | undefined,
  attrs?: Record<string, string | number | undefined>,
): XmlElement | undefined {
  if (text === undefined) return undefined;
  const value = String(text);
  if (value === "") return undefined;
  return el(name, attrs, value);
}

// XML 1.0 allows tab, newline, carriage return and U+0020 up, less the surrogates and U+FFFE/U+FFFF.
const NOT_XML_CHAR = /[^\t\n\r -퟿-�\u{10000}-\u{10FFFF}]/gu;

/** Text for an element, with `&`, `<` and `>` escaped and non-XML characters removed. */
export function escapeText(text: string): string {
  return text.replace(NOT_XML_CHAR, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** An attribute value, with quotes, `&`, `<`, `>` and line breaks escaped. */
export function escapeAttr(text: string): string {
  return escapeText(text)
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    .replace(/\t/g, "&#9;")
    .replace(/\n/g, "&#10;")
    .replace(/\r/g, "&#13;");
}

function serialize(node: XmlElement, depth: number, out: string[]): void {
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
