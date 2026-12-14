import { headingSlug } from "@/components/museum/MuseumMarkdown";
import { plainHeading } from "../_reading/museumText";

/*
 * The About statement: the Museum's own text of this page, kept in its
 * records as `docs/the-museum-of-the-network.md`. The page reads its words
 * from there and places the live parts (the signers, the counts, the links
 * to the Museum's texts) where the draft has them.
 */

/**
 * The section the signers box follows, by its heading in each release of
 * the statement: "Held for the network, forever" in release 1, "Held for
 * the network" from release 2.
 */
const HELD_SECTIONS: ReadonlySet<string> = new Set([
  "held-for-the-network-forever",
  "held-for-the-network",
]);

/** Whether a section is the one on custody, which the signers box follows. */
export function isHeldSection(id: string): boolean {
  return HELD_SECTIONS.has(id);
}

/** The section the links to the Museum's texts sit in. */
export const WORKS_SECTION = "how-the-museum-works";
/** The section the links to where people take part follow. */
export const TAKE_PART_SECTION = "take-part";
/** The section the link to the rights guides follows. */
export const IMAGES_SECTION = "using-the-images";
/** The section the links to the checks follow. */
export const CHECK_SECTION = "check-it-yourself";

/** 6529.io's own hosts: a link to them compares by its path. */
const SITE_HOSTS: ReadonlySet<string> = new Set(["6529.io", "www.6529.io"]);
const ABSOLUTE_URL = /^https?:\/\/([^/?#]+)([^?#]*)/iu;
/**
 * Link targets in Markdown: any web address (in a link, in angle brackets
 * or bare), a link's `](target`, and a `[label]: target` definition.
 */
const MARKDOWN_TARGETS = [
  /(https?:\/\/[^\s)<>\]"']*[^\s)<>\]"'.,;:!?])/giu,
  /\]\(\s*<?([^\s)>]+)/gu,
  /^ {0,3}\[[^\]]+\]:\s*<?([^\s>]+)/gmu,
] as const;

/**
 * The page a link opens, to compare links by: a 6529.io address as its
 * path, any address without its query, fragment or trailing slash.
 */
export function linkPage(href: string): string {
  const target = href.trim();
  const absolute = ABSOLUTE_URL.exec(target);
  let page = target.replace(/[?#].*$/u, "");
  if (absolute !== null) {
    const host = (absolute[1] ?? "").toLowerCase();
    const path = absolute[2] ?? "";
    page = SITE_HOSTS.has(host) ? path : `https://${host}${path}`;
  }
  return page.replace(/(.)\/+$/u, "$1") || "/";
}

/** The pages a section's own Markdown links, compared by `linkPage`. */
export function linkedPages(markdown: string): ReadonlySet<string> {
  const pages = new Set<string>();
  for (const pattern of MARKDOWN_TARGETS) {
    for (const match of markdown.matchAll(pattern)) {
      if (match[1] !== undefined) pages.add(linkPage(match[1]));
    }
  }
  return pages;
}

/** One `##` section: its heading as words, its anchor and its Markdown. */
export interface StatementSection {
  readonly id: string;
  readonly heading: string;
  readonly markdown: string;
}

/** The statement laid out as the page shows it. */
export interface StatementLayout {
  readonly title: string;
  /** The opening paragraphs, but the last, which closes the opening. */
  readonly lead: string;
  readonly leadClose: string | null;
  /** The idea, up to the rule. */
  readonly idea: readonly StatementSection[];
  /** The quote that closes the idea, and who signs it. */
  readonly invitation: {
    readonly markdown: string;
    readonly by: string | null;
  } | null;
  /** The practical layer, after the rule. */
  readonly practical: readonly StatementSection[];
}

/** "- **Term.** Body": one line of a list that names a kind of text. */
interface TermLine {
  readonly term: string;
  readonly markdown: string;
}

const RULE = /^(?:-{3,}|\*{3,}|_{3,})$/u;
const TERM_LINE = /^[-*+] +\*\*([^*]+)\*\*(.*)$/u;
/** The longest line that can sign the quote. */
const SIGNATURE_MAX_LENGTH = 60;

function paragraphsOf(lines: readonly string[]): string[] {
  return lines
    .join("\n")
    .split(/\n\s*\n/u)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph !== "");
}

/** Where the idea ends: the first rule on a line after a blank one, or -1. */
function ruleIndex(lines: readonly string[]): number {
  return lines.findIndex(
    (line, index) =>
      RULE.test(line.trim()) && (lines[index - 1] ?? "").trim() === ""
  );
}

/** The lines before the first `##` heading, and the sections from it on. */
function sectionsOf(lines: readonly string[]): {
  readonly preamble: readonly string[];
  readonly sections: StatementSection[];
} {
  const preamble: string[] = [];
  const sections: { heading: string; lines: string[] }[] = [];
  for (const line of lines) {
    if (line.startsWith("## ")) {
      sections.push({ heading: plainHeading(line.slice(3)), lines: [] });
    } else {
      (sections.at(-1)?.lines ?? preamble).push(line);
    }
  }
  return {
    preamble,
    sections: sections.map((section) => ({
      id: headingSlug(section.heading),
      heading: section.heading,
      markdown: section.lines.join("\n").trim(),
    })),
  };
}

/** A quote's words and its signature: a last short paragraph of one line. */
function invitationOf(
  lines: readonly string[]
): NonNullable<StatementLayout["invitation"]> {
  const parts = paragraphsOf(lines.map((line) => line.replace(/^> ?/u, "")));
  const last = parts.at(-1);
  if (
    parts.length < 2 ||
    last === undefined ||
    last.includes("\n") ||
    last.length > SIGNATURE_MAX_LENGTH
  ) {
    return { markdown: parts.join("\n\n"), by: null };
  }
  return {
    markdown: parts.slice(0, -1).join("\n\n"),
    by: plainHeading(last).replace(/^[—–-] */u, ""),
  };
}

/** The section without the quote it ends with, and that quote. */
function closingQuote(section: StatementSection): {
  readonly section: StatementSection;
  readonly invitation: StatementLayout["invitation"];
} {
  const lines = section.markdown.split("\n");
  let start = lines.length;
  while (start > 0 && (lines[start - 1] ?? "").startsWith(">")) start -= 1;
  if (start === lines.length) return { section, invitation: null };
  return {
    section: {
      ...section,
      markdown: lines.slice(0, start).join("\n").trim(),
    },
    invitation: invitationOf(lines.slice(start)),
  };
}

/** The opening, its last paragraph apart when there are two or more. */
function leadOf(
  lines: readonly string[]
): Pick<StatementLayout, "lead" | "leadClose"> {
  const parts = paragraphsOf(lines);
  if (parts.length < 2) return { lead: parts.join("\n\n"), leadClose: null };
  return {
    lead: parts.slice(0, -1).join("\n\n"),
    leadClose: parts.at(-1) ?? null,
  };
}

/** Whether the page can place the signers and the links in the statement. */
function hasLiveAnchors(layout: StatementLayout): boolean {
  return (
    layout.idea.some((section) => isHeldSection(section.id)) &&
    layout.practical.some((section) => section.id === WORKS_SECTION)
  );
}

/**
 * The statement as the page lays it out: the `#` title, the opening, the
 * idea's sections up to the rule, the quote that closes them, then the
 * practical layer's sections. Null when the text lacks a part the page
 * needs (the title, the rule, the section on custody or "How the Museum
 * works"), or has words between the rule and the first heading after it;
 * the page then shows its draft.
 */
export function statementLayout(markdown: string): StatementLayout | null {
  const lines = markdown.replace(/^﻿/u, "").split(/\r?\n/u);
  const first = lines.findIndex((line) => line.trim() !== "");
  const titleLine = lines[first] ?? "";
  if (!titleLine.startsWith("# ")) return null;
  const rest = lines.slice(first + 1);
  const rule = ruleIndex(rest);
  if (rule === -1) return null;
  const idea = sectionsOf(rest.slice(0, rule));
  const practical = sectionsOf(rest.slice(rule + 1));
  const last = idea.sections.at(-1);
  const title = plainHeading(titleLine.slice(2));
  if (
    title === "" ||
    last === undefined ||
    paragraphsOf(practical.preamble).length > 0
  ) {
    return null;
  }
  const closing = closingQuote(last);
  const layout: StatementLayout = {
    title,
    ...leadOf(idea.preamble),
    idea: [...idea.sections.slice(0, -1), closing.section],
    invitation: closing.invitation,
    practical: practical.sections,
  };
  return hasLiveAnchors(layout) ? layout : null;
}

/**
 * A section that is only a list of "- **Term.** Body" lines, one line
 * each, as its terms and bodies; null for any other Markdown.
 */
export function termLines(markdown: string): TermLine[] | null {
  const lines: TermLine[] = [];
  for (const line of markdown.split("\n")) {
    if (line.trim() === "") continue;
    const match = TERM_LINE.exec(line);
    if (match === null) return null;
    lines.push({
      term: plainHeading(match[1] ?? ""),
      markdown: (match[2] ?? "").trim(),
    });
  }
  return lines.length === 0 ? null : lines;
}
