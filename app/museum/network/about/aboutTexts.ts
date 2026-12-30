import {
  type DisplayLink,
  museumText,
} from "@/components/museum/catalogue/museumText";
import { compareLocalized } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import { nameKey } from "@/lib/museum/catalogue/recordFields";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import type {
  AboutTextClass,
  Catalogue,
  CatalogueAboutText,
  CatalogueLink,
} from "@/lib/museum/catalogue/types";
import { fitDescription, markdownExcerpt } from "../_reading/museumText";
import { termLines } from "./aboutStatement";

const locale = DEFAULT_LOCALE;

/**
 * The About statement's path in the Museum's repository, and the address
 * segment its file name gives it under About.
 */
const STATEMENT_PATH = "docs/the-museum-of-the-network.md";
const STATEMENT_SLUG = "the-museum-of-the-network";

function isAboutStatement(text: CatalogueAboutText): boolean {
  return text.text.path === STATEMENT_PATH || text.slug === STATEMENT_SLUG;
}

/** The About statement, the words of the About page, when the records file it under About. */
export function aboutStatement(
  texts: readonly CatalogueAboutText[]
): CatalogueAboutText | null {
  return texts.find(isAboutStatement) ?? null;
}

/** A 110 to 160 character description of an About text, from its opening. */
export function aboutTextDescription(text: CatalogueAboutText): string {
  const lead = t(locale, "museum.catalogue.about.text.meta", {
    title: text.title,
  });
  const excerpt = markdownExcerpt(text.text.markdown);
  return fitDescription([
    excerpt === null ? null : `${lead} ${excerpt}`,
    excerpt,
    lead,
  ]);
}

/** One line of "How the Museum works": a kind of text, what it holds, its links. */
interface WorksGroup {
  readonly key:
    | "foundingNote"
    | "policies"
    | "statements"
    | "standards"
    | "questions";
  readonly term: MessageKey;
  readonly body: MessageKey;
  readonly links: readonly DisplayLink[];
}

const byTitle = (left: { title: string }, right: { title: string }) =>
  compareLocalized(locale, left.title, right.title);

function linksOf(
  texts: readonly CatalogueAboutText[],
  documentClass: AboutTextClass
): CatalogueLink[] {
  return texts
    .filter((text) => text.documentClass === documentClass)
    .sort(byTitle)
    .map((text) => ({ label: text.title, href: text.href }));
}

/** The kinds of text the Standards page lists, in its order. */
const STANDARDS_CLASSES = [
  "adoptedStandard",
  "museumStandard",
  "report",
] as const satisfies readonly AboutTextClass[];

/** One group on the Standards page: a kind of text, and its texts A to Z. */
interface StandardsGroup {
  readonly key: (typeof STANDARDS_CLASSES)[number];
  readonly links: readonly CatalogueLink[];
}

/**
 * The Standards page's groups: the outside standards the Museum adopted,
 * the standards it wrote, and the reports that measure records against
 * them, each A to Z by
 * title. A kind with no text is left out.
 */
export function standardsGroups(
  texts: readonly CatalogueAboutText[]
): StandardsGroup[] {
  return STANDARDS_CLASSES.map((key) => ({
    key,
    links: linksOf(texts, key),
  })).filter((group) => group.links.length > 0);
}

/**
 * Whether the Standards page shows its groups under headings: only once
 * the records class a text as an adopted standard or a report. Until then
 * every text reads as one of the Museum's standards, and the page lists
 * them as one list.
 */
export function standardsAreGrouped(
  groups: readonly StandardsGroup[]
): boolean {
  return groups.some((group) => group.key !== "museumStandard");
}

/**
 * "How the Museum works", one line per kind of text: the founding note, the
 * policies a decision adopted, the statements, the standards, which are
 * listed with the reports on a page of their own, and the Questions page,
 * which is always there. A kind
 * with no text is left out. The About
 * statement is the About page itself, so it is not among the statements.
 */
export function howTheMuseumWorks(
  catalogue: Pick<Catalogue, "aboutTexts" | "policies">
): WorksGroup[] {
  const texts = catalogue.aboutTexts.filter((text) => !isAboutStatement(text));
  const standards = standardsGroups(texts);
  const groups: WorksGroup[] = [
    {
      key: "foundingNote",
      term: "museum.catalogue.about.page.works.foundingNote.term",
      body: "museum.catalogue.about.page.works.foundingNote.body",
      links: linksOf(texts, "foundingNote"),
    },
    {
      key: "policies",
      term: "museum.catalogue.about.page.works.policies.term",
      body: "museum.catalogue.about.page.works.policies.body",
      links: [...catalogue.policies]
        .sort(byTitle)
        .map((policy) => ({ label: policy.title, href: policy.href })),
    },
    {
      key: "statements",
      term: "museum.catalogue.about.page.works.statements.term",
      body: "museum.catalogue.about.page.works.statements.body",
      links: linksOf(texts, "institutionalStatement"),
    },
    {
      key: "standards",
      term: "museum.catalogue.about.page.works.standards.term",
      body: "museum.catalogue.about.page.works.standards.body",
      links:
        standards.length === 0
          ? []
          : [
              {
                label: museumText("museum.catalogue.about.standards.link"),
                href: museumRoutes.aboutStandards,
              },
            ],
    },
    {
      key: "questions",
      term: "museum.catalogue.about.page.works.questions.term",
      body: "museum.catalogue.about.page.works.questions.body",
      links: [
        {
          label: museumText("museum.catalogue.about.page.works.questions.link"),
          href: museumRoutes.faq,
        },
      ],
    },
  ];
  return groups.filter((group) => group.links.length > 0);
}

/** A line of "How the Museum works" in the statement's words, with its links. */
interface WorksLine {
  readonly term: string;
  readonly markdown: string;
  readonly links: readonly DisplayLink[];
}

/**
 * "How the Museum works" in the statement's words: each line with the links
 * of the kind of text its term names ("Policies." the policies), then the
 * kinds no line names. Null when the section is not a list of such lines.
 */
export function statementWorks(
  markdown: string,
  groups: readonly WorksGroup[]
): { readonly lines: WorksLine[]; readonly rest: WorksGroup[] } | null {
  const lines = termLines(markdown);
  if (lines === null) return null;
  const termOf = (group: WorksGroup) => nameKey(t(locale, group.term));
  const named = new Set(lines.map((line) => nameKey(line.term)));
  return {
    lines: lines.map((line) => ({
      ...line,
      links:
        groups.find((group) => termOf(group) === nameKey(line.term))?.links ??
        [],
    })),
    rest: groups.filter((group) => !named.has(termOf(group))),
  };
}
