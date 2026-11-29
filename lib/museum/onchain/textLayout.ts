/**
 * How a verified Museum text is laid out on its record page. The bytes are
 * unchanged and checked before this runs; only their presentation moves:
 *
 * - the leading `#` title is dropped, since the page heading shows the
 *   record's title, and a `##` line directly under it that introduces the
 *   text is returned as its subtitle;
 * - footnote definitions become a numbered list of notes, placed where the
 *   text first defines them, and each reference becomes a link to its note;
 * - revision logs, research-cutoff lines and front matter are returned
 *   separately, to be shown in a collapsed document history.
 */

export interface OnchainTextNote {
  readonly number: number;
  readonly markdown: string;
}

export interface OnchainTextLayout {
  readonly subtitle: string | null;
  /** The text before its notes. */
  readonly body: string;
  /** Whether `body` ends with the text's own heading for the notes. */
  readonly notesHeaded: boolean;
  readonly notes: readonly OnchainTextNote[];
  /** The text after its notes, such as a bibliography. */
  readonly after: string;
  /** Revision history, research cutoff and front matter, as Markdown. */
  readonly history: string | null;
}

/** Section headings whose content is the document's own revision record. */
const HISTORY_HEADING =
  /^(?:publication metadata and )?(?:publication )?(?:revision|version|document) (?:history|notes?|log)$|^change ?log$/iu;
const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/u;
const FENCE = /^\s{0,3}(`{3,}|~{3,})/u;
const DEFINITION = /^\[\^([^\]\s]+)\]:[ \t]?(.*)$/u;
const CUTOFF = /^\s*[*_]*\s*Research cutoff\b/iu;
const NOTES_MARK = "\u0000notes\u0000";

/** A line of three or more `-`, `*` or `_`, spaces allowed between them. */
function isThematicBreak(line: string): boolean {
  if (/^\s{4}/u.test(line)) return false;
  return /^(?:-{3,}|\*{3,}|_{3,})$/u.test(line.replaceAll(/\s/gu, ""));
}

function isBlank(line: string | undefined): boolean {
  return line === undefined || line.trim() === "";
}

/** Indexes of lines inside fenced code blocks, fences included. */
function fencedLines(lines: readonly string[]): Set<number> {
  const fenced = new Set<number>();
  let open: string | null = null;
  lines.forEach((line, index) => {
    const fence = FENCE.exec(line)?.[1];
    if (open === null && fence !== undefined) {
      open = fence.charAt(0).repeat(fence.length);
      fenced.add(index);
    } else if (open !== null) {
      fenced.add(index);
      if (fence?.startsWith(open) === true) open = null;
    }
  });
  return fenced;
}

/** A YAML front-matter block at the very start, and the lines after it. */
function splitFrontMatter(lines: readonly string[]): {
  frontMatter: string | null;
  rest: string[];
} {
  if (lines[0]?.trim() !== "---")
    return { frontMatter: null, rest: [...lines] };
  const end = lines.findIndex(
    (line, index) => index > 0 && line.trim() === "---"
  );
  const inner = end === -1 ? [] : lines.slice(1, end);
  // Front matter opens with a key on the next line; a leading thematic break
  // is followed by a blank line or prose, and stays in the text.
  if (
    inner.length === 0 ||
    !/^[\w-]+:/u.test(inner[0] ?? "") ||
    !inner.every((line) => isBlank(line) || /^[\w-]+:|^\s/u.test(line))
  ) {
    return { frontMatter: null, rest: [...lines] };
  }
  return { frontMatter: inner.join("\n"), rest: lines.slice(end + 1) };
}

function dropLeadingBlank(lines: string[]): string[] {
  const index = lines.findIndex((line) => !isBlank(line));
  return index === -1 ? [] : lines.slice(index);
}

/** A line that starts a block other than a plain paragraph. */
function startsBlock(line: string): boolean {
  return /^\s*(?:#|[-*+]\s|\d+[.)]\s|>|\||\*\*|`{3}|~{3})/u.test(line);
}

/**
 * The `#` title is removed; a following `##` line is a subtitle when it is
 * not numbered and a plain paragraph comes after it.
 */
function splitTitle(lines: string[]): {
  subtitle: string | null;
  rest: string[];
} {
  let rest = dropLeadingBlank(lines);
  if (/^#\s+\S/u.test(rest[0] ?? "")) rest = dropLeadingBlank(rest.slice(1));
  const heading = /^##\s+(.+?)\s*#*\s*$/u.exec(rest[0] ?? "")?.[1];
  const after = dropLeadingBlank(rest.slice(1));
  if (
    heading === undefined ||
    /^(?:\d+|[IVXLC]+)[.)]\s/u.test(heading) ||
    after[0] === undefined ||
    startsBlock(after[0])
  ) {
    return { subtitle: null, rest };
  }
  return { subtitle: heading, rest: after };
}

/** An indented line that continues a footnote definition. */
const CONTINUATION = /^(?: {2,}|\t)\S/u;

/** A footnote label as GFM matches it: references and definitions ignore case. */
function noteKey(label: string): string {
  return label.toLocaleLowerCase("en-US");
}

/** The parts of a text's lines outside fenced and inline code. */
function outsideCode(text: string): string[] {
  const lines = text.split("\n");
  const fenced = fencedLines(lines);
  return lines.flatMap((line, index) =>
    fenced.has(index)
      ? []
      : line.split(/(`+[^`]*`+)/u).filter((part) => !part.startsWith("`"))
  );
}

/**
 * A definition's continuation after line `start`: indented lines, and further
 * paragraphs that follow blank lines when indented. Returns the note's text
 * from `first` on and the index of its last line.
 */
function readContinuation(
  lines: readonly string[],
  start: number,
  first: string,
  fenced: ReadonlySet<number>
): { text: string; end: number } {
  const parts = [first];
  let index = start;
  for (;;) {
    if (CONTINUATION.test(lines[index + 1] ?? "")) {
      index += 1;
      parts.push((lines[index] ?? "").trim());
      continue;
    }
    // Blank lines then an indented line: a further paragraph of the note.
    let ahead = index + 1;
    while (ahead < lines.length && isBlank(lines[ahead])) ahead += 1;
    const further =
      ahead > index + 1 &&
      !fenced.has(ahead) &&
      CONTINUATION.test(lines[ahead] ?? "");
    if (!further) return { text: parts.join("\n"), end: index };
    parts.push("");
    index = ahead - 1;
  }
}

/** Footnote definitions, removed from the lines, with continuation lines. */
function takeDefinitions(lines: string[]): {
  definitions: Map<string, string>;
  rest: string[];
} {
  const fenced = fencedLines(lines);
  const definitions = new Map<string, string>();
  const rest: string[] = [];
  let marked = false;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const match = fenced.has(index) ? null : DEFINITION.exec(line);
    if (match === null) {
      rest.push(line);
      continue;
    }
    const note = readContinuation(lines, index, match[2] ?? "", fenced);
    index = note.end;
    const label = noteKey(match[1] ?? "");
    if (!definitions.has(label)) definitions.set(label, note.text);
    if (!marked) {
      rest.push(NOTES_MARK);
      marked = true;
    }
  }
  return { definitions, rest };
}

/** Revision sections and cutoff paragraphs, moved out of the lines. */
function takeHistory(lines: string[]): { history: string[]; rest: string[] } {
  const fenced = fencedLines(lines);
  const history: string[] = [];
  const rest: string[] = [];
  let sectionLevel: number | null = null;
  lines.forEach((line, index) => {
    const heading = fenced.has(index) ? null : HEADING.exec(line);
    const level = heading?.[1]?.length ?? null;
    if (sectionLevel !== null && level !== null && level <= sectionLevel) {
      sectionLevel = null;
    }
    if (
      sectionLevel === null &&
      level !== null &&
      HISTORY_HEADING.test(heading?.[2] ?? "")
    ) {
      sectionLevel = level;
      return;
    }
    if (sectionLevel !== null && line !== NOTES_MARK) {
      history.push(line);
      return;
    }
    const standalone = isBlank(lines[index - 1]) && isBlank(lines[index + 1]);
    if (!fenced.has(index) && standalone && CUTOFF.test(line)) {
      history.push("", line);
      return;
    }
    rest.push(line);
  });
  return { history, rest };
}

/** Lines without blank or thematic-break lines at either end. */
function trimBreaks(lines: readonly string[]): string[] {
  let start = 0;
  let end = lines.length;
  const skip = (line: string | undefined) =>
    isBlank(line) || isThematicBreak(line ?? "");
  while (start < end && skip(lines[start])) start += 1;
  while (end > start && skip(lines[end - 1])) end -= 1;
  return lines.slice(start, end);
}

/** Replaces `[^label]` outside code with a link to the note's number. */
function linkReferences(
  text: string,
  numberOf: (label: string) => number | null,
  noteHref: (number: number) => string
): string {
  const lines = text.split("\n");
  const fenced = fencedLines(lines);
  return lines
    .map((line, index) =>
      fenced.has(index)
        ? line
        : line
            .split(/(`+[^`]*`+)/u)
            .map((segment) =>
              segment.startsWith("`")
                ? segment
                : segment.replaceAll(/\[\^([^\]\s]+)\]/gu, (whole, label) => {
                    const number = numberOf(noteKey(String(label)));
                    return number === null
                      ? whole
                      : `[${number}](${noteHref(number)})`;
                  })
            )
            .join("")
    )
    .join("\n");
}

/** Footnote labels in order of first reference, outside code as linking is. */
function referenceOrder(texts: readonly string[]): string[] {
  const order: string[] = [];
  for (const part of texts.flatMap(outsideCode)) {
    for (const match of part.matchAll(/\[\^([^\]\s]+)\](?!:)/gu)) {
      const label = noteKey(match[1] ?? "");
      if (!order.includes(label)) order.push(label);
    }
  }
  return order;
}

export function layoutOnchainText(
  markdown: string,
  noteHref: (number: number) => string
): OnchainTextLayout {
  const source = markdown.replace(/^﻿/u, "").split(/\r?\n/u);
  const { frontMatter, rest: afterFrontMatter } = splitFrontMatter(source);
  const { subtitle, rest: afterTitle } = splitTitle(afterFrontMatter);
  const { definitions, rest: afterNotes } = takeDefinitions(afterTitle);
  const { history, rest } = takeHistory(afterNotes);

  const mark = rest.indexOf(NOTES_MARK);
  const before = trimBreaks(mark === -1 ? rest : rest.slice(0, mark));
  const after = trimBreaks(mark === -1 ? [] : rest.slice(mark + 1));
  const historyLines = trimBreaks(history);

  const texts = [before.join("\n"), after.join("\n"), historyLines.join("\n")];
  const order = referenceOrder(texts).filter((label) => definitions.has(label));
  for (const label of definitions.keys()) {
    if (!order.includes(label)) order.push(label);
  }
  const numberOf = (label: string) => {
    const index = order.indexOf(label);
    return index === -1 ? null : index + 1;
  };
  const link = (text: string) => linkReferences(text, numberOf, noteHref);

  const historyParts = [
    ...(historyLines.length === 0 ? [] : [link(historyLines.join("\n"))]),
    ...(frontMatter === null ? [] : [`\`\`\`yaml\n${frontMatter}\n\`\`\``]),
  ];
  const lastLine = before.at(-1) ?? "";
  return {
    subtitle,
    body: link(before.join("\n")),
    notesHeaded: definitions.size > 0 && HEADING.test(lastLine),
    notes: order.map((label, index) => ({
      number: index + 1,
      markdown: link(definitions.get(label) ?? ""),
    })),
    after: link(after.join("\n")),
    history: historyParts.length === 0 ? null : historyParts.join("\n\n"),
  };
}
