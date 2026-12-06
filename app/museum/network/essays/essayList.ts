import { compareLocalized } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type {
  Catalogue,
  CatalogueEssay,
  CatalogueText,
  EssaySection,
} from "@/lib/museum/catalogue/types";
import {
  compareDatesNewestFirst,
  fitDescription,
  markdownExcerpt,
  museumDate,
} from "../_reading/museumText";

const locale = DEFAULT_LOCALE;

/** Dated essays newest first, then undated ones A to Z by title. */
export function sortEssays(
  essays: readonly CatalogueEssay[]
): CatalogueEssay[] {
  return [...essays].sort(
    (left, right) =>
      compareDatesNewestFirst(left.text.published, right.text.published) ||
      compareLocalized(locale, left.title, right.title)
  );
}

/** "Publication date: 2026-08-04" in the essay's own front matter. */
const OWN_PUBLICATION_DATE =
  /Publication date\s*[*_]{0,2}\s*:\s*[*_]{0,2}\s*(\d{4}-\d{2}-\d{2})/iu;

/**
 * The date the essay was first published: the date the essay itself gives,
 * else the date of its record's first version. A later version's date is
 * when it was revised, so it is not printed as the publication date.
 */
export function essayPublishedOn(essay: CatalogueEssay): string | null {
  const own = OWN_PUBLICATION_DATE.exec(essay.text.markdown)?.[1];
  if (own !== undefined) return museumDate(own);
  return essay.text.proof.versionCount === 1
    ? museumDate(essay.text.published)
    : null;
}

/** The essay's first sentence, as plain text, for lists and descriptions. */
export function essayExcerpt(essay: CatalogueEssay): string | null {
  return markdownExcerpt(essay.text.markdown);
}

/** A 110 to 160 character description of an essay page. */
export function essayDescription(essay: CatalogueEssay): string {
  const date = essayPublishedOn(essay);
  const lead =
    date === null
      ? t(locale, "museum.catalogue.essays.meta.plain", { title: essay.title })
      : t(locale, "museum.catalogue.essays.meta.published", {
          title: essay.title,
          date,
        });
  const excerpt = essayExcerpt(essay);
  return fitDescription([
    excerpt === null ? null : `${lead} ${excerpt}`,
    excerpt,
    lead,
  ]);
}

/* ------------------------------------------------- the page's sections */

/** One entry on the Essays page. */
export interface EssayEntry {
  /** The text's subject ID: one entry per text. */
  readonly key: string;
  readonly title: string;
  /** The essay's own page, or the place on an acquisition or series page that holds it. */
  readonly href: string;
  /** The record's written summary, else the text's first sentence. */
  readonly summary: string | null;
  /** The page an essay kept on an acquisition or series page belongs to. */
  readonly within: string | null;
  /** The publication date of an essay with its own page, for display. */
  readonly published: string | null;
}

export interface EssaySections {
  /** Why works and groups of works are in the Museum. */
  readonly collection: readonly EssayEntry[];
  /** The rights guides and the Collection in museum standards. */
  readonly guides: readonly EssayEntry[];
  readonly research: {
    /** *A field of practice*, which introduces the studies. */
    readonly intro: EssayEntry | null;
    /** One study per institution, A to Z, titled "Study: <institution>". */
    readonly studies: readonly EssayEntry[];
    /** The rest of the research: adjacent practice, the source register. */
    readonly more: readonly EssayEntry[];
  };
}

/*
 * Until a release marks each text with `essay_section`, the section comes
 * from where the text sits in the Museum's repository. These are the
 * patterns of the texts that say why works are in the Collection.
 */
const COLLECTION_PATHS: readonly RegExp[] = [
  /-collection-essay\.md$/u,
  /\/scholarship\/essays\/[^/]+\.md$/u,
  /\/curatorial-essay\.md$/u,
  /\/acquisition-narrative\.md$/u,
  /\/community-funded-acquisition\.md$/u,
  /\/gift-and-acquisition\.md$/u,
];
const GUIDE_PATHS: readonly RegExp[] = [
  /\/institutional-practice\/rights-[^/]+\.md$/u,
  /\/the-collection-in-museum-standards\.md$/u,
];
const STUDY_PATH = /\/institutional-practice\/profiles\/[^/]+\.md$/u;
const RESEARCH_INTRO_PATH =
  /\/institutional-practice\/a-field-of-practice\.md$/u;
const RESEARCH_PATH = /\/institutional-practice\//u;
/** The rights guides first, in this order, then the other guides A to Z. */
const GUIDE_ORDER: readonly RegExp[] = [
  /\/rights-for-artists\.md$/u,
  /\/rights-for-collectors\.md$/u,
  /\/rights-and-licenses\.md$/u,
];

const matches = (path: string | null, patterns: readonly RegExp[]) =>
  path !== null && patterns.some((pattern) => pattern.test(path));

/**
 * The section of an essay with its own page: the one its record names,
 * else the one its place in the repository implies. Every essay lands in
 * a section, so none drops off the page.
 */
export function essaySectionOf(text: CatalogueText): EssaySection {
  if (text.essaySection !== null) return text.essaySection;
  if (matches(text.path, COLLECTION_PATHS)) return "collection";
  if (text.path !== null && RESEARCH_PATH.test(text.path)) {
    return matches(text.path, GUIDE_PATHS) ? "guide" : "research";
  }
  return "guide";
}

/** True for a text on an acquisition or series page that belongs among the essays. */
function isCollectionEssay(text: CatalogueText): boolean {
  return text.essaySection === null
    ? matches(text.path, COLLECTION_PATHS)
    : text.essaySection === "collection";
}

/** A study's title on the list: "Study: ACMI" for "ACMI — Collecting and …". */
export function studyTitle(title: string): string {
  const before = title.split(" — ")[0]?.trim() ?? "";
  const institution = before === "" ? title : before;
  return t(locale, "museum.catalogue.essays.studyTitle", { institution });
}

function summaryOf(text: CatalogueText): string | null {
  return text.summary ?? markdownExcerpt(text.markdown);
}

function guideRank(path: string | null): number {
  const rank = GUIDE_ORDER.findIndex(
    (pattern) => path !== null && pattern.test(path)
  );
  return rank === -1 ? GUIDE_ORDER.length : rank;
}

/**
 * The Essays page in three sections: essays on the Collection (including
 * those kept on acquisition and series pages, linked where they are),
 * guides, and research on other institutions.
 */
export function essaySections(
  catalogue: Pick<Catalogue, "essays" | "acquisitions" | "series">
): EssaySections {
  const seen = new Set<string>();
  const once = (key: string) => {
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  };
  const collection: EssayEntry[] = [];
  const guides: { readonly entry: EssayEntry; readonly path: string | null }[] =
    [];
  const studies: EssayEntry[] = [];
  const more: EssayEntry[] = [];
  let intro: EssayEntry | null = null;

  for (const essay of sortEssays(catalogue.essays)) {
    const { text } = essay;
    if (!once(text.proof.subjectId)) continue;
    const entry: EssayEntry = {
      key: text.proof.subjectId,
      title: essay.title,
      href: essay.href,
      summary: summaryOf(text),
      within: null,
      published: essayPublishedOn(essay),
    };
    const section = essaySectionOf(text);
    if (section === "collection") collection.push(entry);
    else if (section === "guide") guides.push({ entry, path: text.path });
    else if (text.path !== null && RESEARCH_INTRO_PATH.test(text.path))
      intro = entry;
    else if (text.path !== null && STUDY_PATH.test(text.path))
      studies.push({ ...entry, title: studyTitle(essay.title) });
    else more.push(entry);
  }

  for (const acquisition of catalogue.acquisitions) {
    const kept = (text: CatalogueText, anchor: string) => {
      if (!isCollectionEssay(text) || !once(text.proof.subjectId)) return;
      collection.push({
        key: text.proof.subjectId,
        title: text.title,
        href: `${acquisition.href}#${anchor}`,
        summary: summaryOf(text),
        within: acquisition.title,
        published: null,
      });
    };
    acquisition.texts.forEach((text, index) => kept(text, `text-${index + 1}`));
    acquisition.records.forEach((line, index) => {
      if (line.text !== null) kept(line.text, `record-${index + 1}`);
    });
  }

  for (const series of catalogue.series) {
    const text = series.essay;
    if (text === null || !isCollectionEssay(text)) continue;
    if (!once(text.proof.subjectId)) continue;
    collection.push({
      key: text.proof.subjectId,
      title: text.title,
      href: `${series.href}#about`,
      summary: summaryOf(text),
      within: series.title,
      published: null,
    });
  }

  const byTitle = (left: EssayEntry, right: EssayEntry) =>
    compareLocalized(locale, left.title, right.title);
  return {
    collection,
    guides: guides
      .sort(
        (left, right) =>
          guideRank(left.path) - guideRank(right.path) ||
          byTitle(left.entry, right.entry)
      )
      .map((guide) => guide.entry),
    research: { intro, studies: studies.sort(byTitle), more },
  };
}
