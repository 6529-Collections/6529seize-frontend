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

/**
 * The layout with the text's leading editorial fields moved from above its
 * first paragraph into the collapsed history at the foot.
 */
export function withEditorialFieldsAtFoot(
  layout: OnchainTextLayout
): OnchainTextLayout {
  const { fields, body } = splitLeadingFields(layout.body);
  if (fields === null) return layout;
  return {
    ...layout,
    body,
    history:
      layout.history === null ? fields : `${fields}\n\n${layout.history}`,
  };
}
