import { formatInteger, formatList } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { yearOf } from "@/app/museum/network/collection/_lib/collectionFilters";
import {
  artistRecordFor,
  compactJsonLd,
  creatorNode,
  fitDescription,
  type ArtistLookup,
  type DescriptionPart,
} from "@/app/museum/network/works/_lib/workFacts";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import type { CatalogueSeries } from "@/lib/museum/catalogue/types";
import { canonicalUrl } from "@/lib/structured-data/utils";

const locale = DEFAULT_LOCALE;

type SeriesFacts = Pick<CatalogueSeries, "title" | "artists" | "works">;

function identitySentence(series: SeriesFacts): string {
  if (series.artists.length === 0) {
    return t(locale, "museum.catalogue.series.description.identityNoArtist", {
      title: series.title,
    });
  }
  return t(locale, "museum.catalogue.series.description.identity", {
    title: series.title,
    artists: formatList(
      locale,
      series.artists.map((artist) => artist.label)
    ),
  });
}

/** The sentence on the works: "holds" only when every one is in the Collection. */
function worksSentence(series: SeriesFacts): string | null {
  const count = series.works.length;
  if (count === 0) return null;
  const held = series.works.every((work) => work.status === "inCollection");
  if (count === 1) {
    return t(
      locale,
      held
        ? "museum.catalogue.series.description.heldOne"
        : "museum.catalogue.series.description.listedOne"
    );
  }
  return t(
    locale,
    held
      ? "museum.catalogue.series.description.held"
      : "museum.catalogue.series.description.listed",
    { count: formatInteger(locale, count) }
  );
}

/** "Dated 2021 to 2023.", from the years the works' dates give. */
function datesSentence(series: SeriesFacts): string | null {
  const years = series.works
    .map((work) => yearOf(work.date))
    .filter((year): year is number => year !== null);
  if (years.length === 0) return null;
  const first = Math.min(...years);
  const last = Math.max(...years);
  if (series.works.length === 1) {
    return t(locale, "museum.catalogue.series.description.datedOne", {
      year: String(first),
    });
  }
  return first === last
    ? t(locale, "museum.catalogue.series.description.datedYear", {
        year: String(first),
      })
    : t(locale, "museum.catalogue.series.description.datedRange", {
        from: String(first),
        to: String(last),
      });
}

/** The meta description of a series page, within 160 characters. */
export function seriesDescription(series: SeriesFacts): string {
  const optional: DescriptionPart[] = [];
  const works = worksSentence(series);
  if (works !== null) optional.push({ text: works, position: 1 });
  const dates = datesSentence(series);
  if (dates !== null) optional.push({ text: dates, position: 2 });
  return fitDescription(
    { text: identitySentence(series), position: 0 },
    optional
  );
}

/** The series as a schema.org Collection of the works the Museum holds from it. */
export function seriesJsonLd(
  series: CatalogueSeries,
  lookup: ArtistLookup
): Record<string, unknown> {
  return compactJsonLd({
    "@context": "https://schema.org",
    "@type": "Collection",
    name: series.title,
    url: canonicalUrl(museumRoutes.series(series.slug)),
    creator: series.artists.map((link) =>
      creatorNode(link, artistRecordFor(lookup, link))
    ),
    hasPart: series.works.map((work) =>
      compactJsonLd({
        "@type": "VisualArtwork",
        name: work.title,
        url: canonicalUrl(museumRoutes.work(work.id)),
        dateCreated: work.date,
        identifier: work.objectNumber,
      })
    ),
  });
}
