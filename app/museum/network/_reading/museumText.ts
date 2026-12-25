import { isoDay, museumDate } from "@/components/museum/catalogue/museumDate";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { layoutOnchainText } from "@/lib/museum/onchain/textLayout";
import { splitLeadingFields } from "./editorialFields";

const locale = DEFAULT_LOCALE;

export { isoDay, museumDate };

/** Newer first; a missing or invalid date sorts last. */
export function compareDatesNewestFirst(
  left: string | null | undefined,
  right: string | null | undefined
): number {
  const a = isoDay(left);
  const b = isoDay(right);
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a < b ? 1 : -1;
}

const DESCRIPTION_MIN_LENGTH = 110;
const DESCRIPTION_MAX_LENGTH = 160;

/** Cuts text at a word boundary so it fits `maxLength`, ending with "…". */
export function truncateAtWord(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength - 1);
  const space = cut.lastIndexOf(" ");
  const base = space > maxLength / 2 ? cut.slice(0, space) : cut;
  return `${base.replace(/[\s,;:.–—-]+$/u, "")}…`;
}

/**
 * A meta description of 110 to 160 characters: the first candidate that
 * fits, else the longest one short enough, else the first cut to length.
 */
export function fitDescription(
  candidates: readonly (string | null | undefined)[]
): string {
  const clean = candidates
    .map((candidate) => candidate?.replaceAll(/\s+/gu, " ").trim() ?? "")
    .filter((candidate) => candidate !== "");
  const fit = clean.find(
    (candidate) =>
      candidate.length >= DESCRIPTION_MIN_LENGTH &&
      candidate.length <= DESCRIPTION_MAX_LENGTH
  );
  if (fit !== undefined) return fit;
  const short = clean
    .filter((candidate) => candidate.length <= DESCRIPTION_MAX_LENGTH)
    .sort((left, right) => right.length - left.length)[0];
  if (short !== undefined) return short;
  return truncateAtWord(clean[0] ?? "", DESCRIPTION_MAX_LENGTH);
}

/** One segment of a list of items formatted as prose ("A, B and C"). */
type ListSegment<T> =
  | { readonly kind: "item"; readonly item: T; readonly index: number }
  | { readonly kind: "text"; readonly text: string };

/**
 * The locale's list ("A, B and C") as segments, so each item can be
 * rendered as a link between the locale's separators.
 */
export function listSegments<T>(
  items: readonly T[],
  language: MessageLocale = DEFAULT_LOCALE,
  label: (item: T) => string = String
): ListSegment<T>[] {
  // Some conjunctions depend on the next word, e.g. Spanish “e” before “Iris”.
  const parts = new Intl.ListFormat(language, {
    type: "conjunction",
    style: "long",
  }).formatToParts(items.map(label));
  const segments: ListSegment<T>[] = [];
  let index = 0;
  for (const part of parts) {
    if (part.type === "literal") {
      segments.push({ kind: "text", text: part.value });
    } else {
      const item = items[index];
      if (item !== undefined) segments.push({ kind: "item", item, index });
      index++;
    }
  }
  return segments;
}

const EXCERPT_NOTE = "#excerpt-note";
const EXCERPT_MAX_LENGTH = 200;

/** A paragraph that is not prose: a heading, list, table, quote, code or HTML. */
const NOT_PROSE = /^\s*(?:#|[-*+]\s|\d+[.)]\s|>|\||`{3}|~{3}|<|!\[)/u;
/** "**Author:** …", "Status: draft": a field line, not a sentence. */
const FIELD_LINE =
  /^\s*[*_]{0,2}[A-Z][\w ()/-]{0,40}[*_]{0,2}\s*:[*_]{0,2}(?:\s|$)/u;
/** A short byline paragraph ("By Jane Doe"). */
const BYLINE = /^\s*[*_]{0,2}by\s/iu;
/** Words whose final period does not end a sentence. */
const ABBREVIATIONS = new Set([
  "c",
  "ca",
  "cf",
  "dr",
  "e.g",
  "etc",
  "i.e",
  "jr",
  "mr",
  "mrs",
  "ms",
  "no",
  "nos",
  "p",
  "pp",
  "sr",
  "st",
  "u.s",
  "vol",
  "vs",
]);

/**
 * Removes HTML tags until none is left, so a tag split around another
 * ("<scr<b>ipt>") cannot survive one pass.
 */
function withoutTags(text: string): string {
  let current = text;
  for (;;) {
    const next = current.replaceAll(/<[^<>]*>/gu, "");
    if (next === current) return next.replaceAll(/[<>]/gu, "");
    current = next;
  }
}

/** Inline Markdown as plain text: links, emphasis, code and notes unwrapped. */
function plainInline(markdown: string): string {
  return withoutTags(markdown)
    .replaceAll(`](${EXCERPT_NOTE})`, "]()")
    .replaceAll(/\[\d+\]\(\)/gu, "")
    .replaceAll(/\[\^[^\]\s]+\]/gu, "")
    .replaceAll(/!\[[^\]]*\]\([^)]*\)/gu, "")
    .replaceAll(/\[([^\]]+)\]\([^)]*\)/gu, "$1")
    .replaceAll(/\[([^\]]+)\]\[[^\]]*\]/gu, "$1")
    .replaceAll(/`([^`]*)`/gu, "$1")
    .replaceAll(/(\*\*|__)(.+?)\1/gu, "$2")
    .replaceAll(/(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])/gu, "$1")
    .replaceAll(/(?<![\w_])_(?!\s)(.+?)(?<!\s)_(?![\w_])/gu, "$1")
    .replaceAll(/~~(.+?)~~/gu, "$1")
    .replaceAll(/\\([\\`*_{}[\]()#+\-.!])/gu, "$1")
    .replaceAll(/\s+/gu, " ")
    .trim();
}

/** A Markdown heading or subtitle as plain text. */
export function plainHeading(markdown: string): string {
  return plainInline(markdown);
}

/** A Markdown paragraph as plain text, or null when it is not prose. */
function plainParagraph(paragraph: string): string | null {
  const lines = paragraph.split("\n").filter((line) => line.trim() !== "");
  const first = lines[0];
  if (first === undefined || NOT_PROSE.test(first)) return null;
  if (lines.every((line) => FIELD_LINE.test(line))) return null;
  if (BYLINE.test(first) && paragraph.length < 120) return null;
  const text = plainInline(lines.join(" "));
  // "Overview · Selection method · Sources": a contents line, not a sentence.
  if (/ · .+ · /u.test(text) && !/[.!?]/u.test(text)) return null;
  // "… · Edition 1.0.0 · Published 9 August 2026 · …": a publication line,
  // whose version number has full stops but is no sentence.
  if (/ · (?:Edition|Published|Research through) /u.test(text)) return null;
  return text === "" ? null : text;
}

/** The text up to the end of its first sentence. */
export function firstSentence(text: string): string {
  const ending = /[.!?]["'”’)\]]*(?=\s+["'“‘([]?[A-Z0-9])/gu;
  for (const match of text.matchAll(ending)) {
    const end = match.index + match[0].length;
    if (match[0].startsWith(".")) {
      const word = /(\S+)$/u.exec(text.slice(0, match.index))?.[1] ?? "";
      const bare = word.replace(/^["'“‘(]+/u, "");
      if (/^[A-Z]$/u.test(bare)) continue;
      if (ABBREVIATIONS.has(bare.toLocaleLowerCase(locale))) continue;
    }
    return text.slice(0, end);
  }
  return text;
}

/**
 * The first sentence of a text's first prose paragraph, as plain text: no
 * title, headings, field lines, note numbers or Markdown. Null when the text
 * has no prose. Long sentences are cut at a word.
 */
export function markdownExcerpt(
  markdown: string,
  maxLength = EXCERPT_MAX_LENGTH
): string | null {
  const layout = layoutOnchainText(markdown, () => EXCERPT_NOTE);
  const { body } = splitLeadingFields(layout.body);
  for (const paragraph of body.split(/\n\s*\n/u)) {
    const text = plainParagraph(paragraph);
    if (text !== null) return truncateAtWord(firstSentence(text), maxLength);
  }
  return null;
}
