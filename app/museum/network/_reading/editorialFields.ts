import type { OnchainTextLayout } from "@/lib/museum/onchain/textLayout";

/** A list item's marker and the space after it. */
const LIST_MARKER = /^[-*+]\s+/u;
/** "Version: 1.5.0", "**Publication status:** Published": a field. */
const FIELD =
  /^[*_]{0,2}\p{Lu}[\p{L}\d ()/'’-]{0,40}[*_]{0,2}\s*:[*_]{0,2}(?:\s|$)/u;

/** Labels of a manuscript's editorial apparatus, not of its subject. */
const EDITORIAL_LABELS =
  /\b(?:version|status|research cutoff|publication|published|institutional author|author|accession|subtitle|series|record id|citation|edition|licen[cs]e|drop uuid|wave serial|governance decision)\s*[*_]{0,2}\s*:/giu;

/** Leading blocks this far into a text can still be its front matter. */
const MAX_LEADING_BLOCKS = 3;

/** "Version: 1.5.0", "- **Publication status:** Published": a field line. */
function isFieldLine(line: string): boolean {
  return FIELD.test(line.trimStart().replace(LIST_MARKER, ""));
}

function isFieldBlock(block: string): boolean {
  const lines = block.split("\n").filter((line) => line.trim() !== "");
  if (lines.length === 0 || /^\s*#/u.test(lines[0] ?? "")) return false;
  // String#match with a global pattern returns every label, or null.
  const labels = block.match(EDITORIAL_LABELS);
  if (labels === null) return false;
  if (lines.every(isFieldLine)) return true;
  // Fields whose line breaks were lost run together in one paragraph.
  return labels.length >= 2;
}

/** Each field on its own line: hard breaks between lines that are not list items. */
function fieldsOnTheirOwnLines(block: string): string {
  const lines = block.split("\n").filter((line) => line.trim() !== "");
  if (lines.every((line) => /^\s*[-*+]\s/u.test(line))) return lines.join("\n");
  return lines.map((line) => line.trimEnd()).join("  \n");
}

/**
 * Splits the editorial fields that open a text body ("Version: 1.5.0",
 * "Publication status: …", "Research cutoff: …"), as a list, as field
 * lines or run together in one paragraph, from the text that follows.
 */
export function splitLeadingFields(body: string): {
  readonly fields: string | null;
  readonly body: string;
} {
  const blocks = body.split(/\n\s*\n/u);
  const fields: string[] = [];
  let index = 0;
  while (index < blocks.length && index < MAX_LEADING_BLOCKS) {
    const block = blocks[index] ?? "";
    if (block.trim() === "") {
      index += 1;
      continue;
    }
    if (!isFieldBlock(block)) break;
    fields.push(fieldsOnTheirOwnLines(block));
    index += 1;
  }
  if (fields.length === 0) return { fields: null, body };
  return {
    fields: fields.join("\n\n"),
    body: blocks.slice(index).join("\n\n").trim(),
  };
}

/** "**Source alias:** OUT-001": a bold label and its value, not a list item. */
const BOLD_FIELD_LINE = /^\s{0,3}\*\*[^*\n]{1,60}?\*\*\s/u;
/** A line that already ends in a Markdown hard break. */
const HARD_BREAK = /(?: {2,}|\\)$/u;
const FENCE_MARKER = /^\s{0,3}(`{3,}|~{3,})/u;

/**
 * Each "**Field:** value" line on its own line: a hard break between two
 * consecutive field lines, which Markdown would otherwise run together in
 * one paragraph. Lines inside fenced code are left alone.
 */
export function separateFieldLines(markdown: string): string {
  const lines = markdown.split("\n");
  let fence: string | null = null;
  return lines
    .map((line, index) => {
      const marker = FENCE_MARKER.exec(line)?.[1];
      if (marker !== undefined) {
        if (fence === null) fence = marker.charAt(0);
        else if (marker.startsWith(fence)) fence = null;
        return line;
      }
      const next = lines[index + 1];
      if (
        fence !== null ||
        next === undefined ||
        HARD_BREAK.test(line) ||
        !BOLD_FIELD_LINE.test(line) ||
        !BOLD_FIELD_LINE.test(next)
      ) {
        return line;
      }
      return `${line.trimEnd()}  `;
    })
    .join("\n");
}

/** "## Contents", "## Table of contents": a text's own contents heading. */
const CONTENTS_HEADING = /^\s{0,3}#{1,6}\s+(?:table of )?contents\s*#*\s*$/iu;
const ANY_HEADING = /^\s{0,3}#{1,6}\s/u;
const TOP_HEADING = /^\s{0,3}#{1,2}\s/u;
/** Pages list the contents of a text with more sections than this. */
const PAGE_CONTENTS_MIN_EXCLUSIVE = 3;

/**
 * The text without its own contents section (the heading and the links
 * under it, up to the next heading) when the page lists the text's
 * contents itself, so the page says "Contents" once.
 */
export function withoutOwnContents(body: string): string {
  const lines = body.split("\n");
  const start = lines.findIndex((line) => CONTENTS_HEADING.test(line));
  if (start === -1) return body;
  const next = lines.findIndex(
    (line, index) => index > start && ANY_HEADING.test(line)
  );
  const rest = [
    ...lines.slice(0, start),
    ...(next === -1 ? [] : lines.slice(next)),
  ];
  const sections = rest.filter((line) => TOP_HEADING.test(line)).length;
  if (sections <= PAGE_CONTENTS_MIN_EXCLUSIVE) return body;
  return rest.join("\n").trim();
}

/**
 * The layout read as a catalogue text: its leading editorial fields moved
 * from above its first paragraph into the collapsed history at the foot,
 * its own contents section dropped when the page lists the contents, and
 * each "**Field:** value" line on its own line.
 */
export function withEditorialFieldsAtFoot(
  layout: OnchainTextLayout
): OnchainTextLayout {
  const { fields, body } = splitLeadingFields(layout.body);
  let history = layout.history;
  if (fields !== null) {
    history = history === null ? fields : `${fields}\n\n${history}`;
  }
  return {
    ...layout,
    body: separateFieldLines(withoutOwnContents(body)),
    after: separateFieldLines(layout.after),
    history,
  };
}
