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

/**
 * What a text on the Collection is: an essay on the works, or the story of
 * how works were given to the Museum or bought for it.
 */
export type EssayKind = "essay" | "acquisition";

/** One entry on the Essays page. No entry shows a date. */
export interface EssayEntry {
  /** The text's subject ID: one entry per text. */
  readonly key: string;
  readonly title: string;
  /** The essay's own page, or the place on an acquisition or series page that holds it. */
  readonly href: string;
  /** The record's written summary, else the text's first sentence. */
  readonly summary: string | null;
  /**
   * The page an essay kept on an acquisition or series page belongs to, when
   * its title does not already name that page.
   */
  readonly within: string | null;
  /** For a text on the Collection, which kind of text it is. */
  readonly kind: EssayKind | null;
}

interface EssaySections {
  /** Essays on works in the Collection, and stories of how works were given or bought. */
  readonly collection: readonly EssayEntry[];
  /** The rights guides and the Collection in museum standards. */
  readonly guides: readonly EssayEntry[];
  readonly research: {
    /** *A field of practice*, which introduces the studies. */
    readonly intro: EssayEntry | null;
    /** One study per institution, A to Z, titled "Study: <institution>". */
    readonly studies: readonly EssayEntry[];
    /** The rest of the research, listed after the intro: adjacent practice. */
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
/** The Collection's texts that tell how a work came to it, not essays on it. */
const ACQUISITION_STORY_PATHS: readonly RegExp[] = [
  /\/acquisition-narrative\.md$/u,
  /\/community-funded-acquisition\.md$/u,
  /\/gift-and-acquisition\.md$/u,
];
/** A document-type label before a title, which the entry's kind now gives. */
const STORY_TITLE_LABEL = /^Acquisition narrative:\s+/u;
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

/**
 * A Collection text's kind, from its place in the Museum's repository: a gift
 * or acquisition story, or an acquisition narrative, tells how the work came;
 * any other text is an essay on the works.
 */
export function essayKindOf(path: string | null): EssayKind {
  return matches(path, ACQUISITION_STORY_PATHS) ? "acquisition" : "essay";
}

/**
 * A Collection text's title on the list, without a document-type label the
 * kind already gives: "Acquisition narrative: Conflict at Its Edges" is
 * listed as "Conflict at Its Edges", an acquisition story.
 */
function collectionTitle(title: string, kind: EssayKind): string {
  if (kind !== "acquisition") return title;
  const bare = title.replace(STORY_TITLE_LABEL, "");
  return bare === "" ? title : bare;
}

/** Words that say nothing about which page a title names. */
const FILLER_WORDS: ReadonlySet<string> = new Set(["a", "an", "the", "of"]);

function titleWords(title: string): string[] {
  return title.toLocaleLowerCase(locale).match(/[\p{L}\p{N}]+/gu) ?? [];
}

/**
 * The page an essay is part of, or null when the essay's title already names
 * it: every word of the page's title, other than "a", "an", "the" and "of",
 * is in the essay's own. "A Gift of the Assembly Collection" is not marked
 * part of "The Assembly Collection"; "Access, Control, and Exit" is part of
 * "Keys and Gates".
 */
export function withinUnlessNamed(title: string, page: string): string | null {
  const words = new Set(titleWords(title));
  const named = titleWords(page).every(
    (word) => FILLER_WORDS.has(word) || words.has(word)
  );
  return named ? null : page;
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

/** Where an essay with its own page goes on the Essays page. */
type Bucket = "collection" | "guide" | "intro" | "study" | "more";

function ownPageBucket(text: CatalogueText): Bucket {
  const section = essaySectionOf(text);
  if (section !== "research") return section;
  if (text.path !== null && RESEARCH_INTRO_PATH.test(text.path)) return "intro";
  if (text.path !== null && STUDY_PATH.test(text.path)) return "study";
  return "more";
}

/** The entry for an essay with its own page, in the bucket it goes to. */
function ownPageEntry(essay: CatalogueEssay, bucket: Bucket): EssayEntry {
  const { text } = essay;
  const kind = bucket === "collection" ? essayKindOf(text.path) : null;
  let title = essay.title;
  if (bucket === "study") title = studyTitle(essay.title);
  else if (kind !== null) title = collectionTitle(essay.title, kind);
  return {
    key: text.proof.subjectId,
    title,
    href: essay.href,
    summary: summaryOf(text),
    within: null,
    kind,
  };
}

interface KeptText {
  readonly text: CatalogueText;
  /** The place on its page that holds it. */
  readonly href: string;
  /** That page's title. */
  readonly within: string;
}

/** Texts kept on acquisition and series pages, each with the place that holds it. */
function textsKeptElsewhere(
  catalogue: Pick<Catalogue, "acquisitions" | "series">
): KeptText[] {
  const kept: KeptText[] = [];
  for (const acquisition of catalogue.acquisitions) {
    const within = acquisition.title;
    acquisition.texts.forEach((text, index) =>
      kept.push({ text, href: `${acquisition.href}#text-${index + 1}`, within })
    );
    acquisition.records.forEach((line, index) => {
      if (line.text === null) return;
      kept.push({
        text: line.text,
        href: `${acquisition.href}#record-${index + 1}`,
        within,
      });
    });
  }
  for (const series of catalogue.series) {
    if (series.essay === null) continue;
    kept.push({
      text: series.essay,
      href: `${series.href}#about`,
      within: series.title,
    });
  }
  return kept;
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
  const buckets: Record<
    Bucket,
    { readonly entry: EssayEntry; readonly path: string | null }[]
  > = { collection: [], guide: [], intro: [], study: [], more: [] };

  for (const essay of sortEssays(catalogue.essays)) {
    const { text } = essay;
    if (seen.has(text.proof.subjectId)) continue;
    seen.add(text.proof.subjectId);
    const bucket = ownPageBucket(text);
    buckets[bucket].push({
      entry: ownPageEntry(essay, bucket),
      path: text.path,
    });
  }

  for (const { text, href, within } of textsKeptElsewhere(catalogue)) {
    if (!isCollectionEssay(text) || seen.has(text.proof.subjectId)) continue;
    seen.add(text.proof.subjectId);
    const kind = essayKindOf(text.path);
    const title = collectionTitle(text.title, kind);
    buckets.collection.push({
      entry: {
        key: text.proof.subjectId,
        title,
        href,
        summary: summaryOf(text),
        within: withinUnlessNamed(title, within),
        kind,
      },
      path: text.path,
    });
  }

  const byTitle = (left: EssayEntry, right: EssayEntry) =>
    compareLocalized(locale, left.title, right.title);
  const entries = (bucket: Bucket) => buckets[bucket].map((item) => item.entry);
  return {
    // A to Z by title, so the order can be read from the page itself.
    collection: entries("collection").sort(byTitle),
    guides: [...buckets.guide]
      .sort(
        (left, right) =>
          guideRank(left.path) - guideRank(right.path) ||
          byTitle(left.entry, right.entry)
      )
      .map((guide) => guide.entry),
    research: {
      intro: buckets.intro[0]?.entry ?? null,
      studies: entries("study").sort(byTitle),
      more: entries("more"),
    },
  };
}
