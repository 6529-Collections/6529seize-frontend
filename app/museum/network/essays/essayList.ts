import { compareLocalized } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { CatalogueEssay } from "@/lib/museum/catalogue/types";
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
