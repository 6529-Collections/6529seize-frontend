import type { MetadataRoute } from "next";
import {
  SQUIGGLE_ROOMS,
  SQUIGGLE_SERIES_SLUG,
  squiggleRoutes,
} from "@/lib/museum/squiggle/exhibition";
import { SQUIGGLE_COUNT } from "@/lib/museum/squiggle/tokenSet";
import { museumRoutes } from "./routes";
import type { Catalogue } from "./types";

/** The Museum's pages that exist whatever the registry holds. */
const MUSEUM_SITEMAP_INDEX_PATHS = [
  museumRoutes.home,
  museumRoutes.alexandria,
  museumRoutes.collection,
  museumRoutes.artists,
  museumRoutes.acquisitions,
  museumRoutes.decisions,
  museumRoutes.essays,
  museumRoutes.about,
  museumRoutes.faq,
] as const;

type SitemapCatalogue = Pick<
  Catalogue,
  | "works"
  | "artists"
  | "acquisitions"
  | "series"
  | "decisions"
  | "policies"
  | "essays"
  | "aboutTexts"
>;

/**
 * The Museum's sitemap: its fixed pages, then one entry per work, artist,
 * organization, acquisition, series, decision, policy, essay and About text
 * the catalogue computes from the registry, then the Chromie Squiggle
 * exhibition's rooms and token pages when the series is in the catalogue.
 * Without a catalogue it lists the fixed pages.
 */
export function museumSitemapEntries(
  siteUrl: string,
  catalogue: SitemapCatalogue | null
): MetadataRoute.Sitemap {
  const origin = siteUrl.replace(/\/+$/u, "");
  const itemPaths =
    catalogue === null
      ? []
      : [
          ...catalogue.works,
          ...catalogue.artists,
          ...catalogue.acquisitions,
          ...catalogue.series,
          ...catalogue.decisions,
          ...catalogue.policies,
          ...catalogue.essays,
          ...catalogue.aboutTexts,
        ].map((item) => item.href);
  // The Chromie Squiggle series is an exhibition: its rooms and a page for
  // every one of the 10,000 tokens.
  const exhibitionPaths = catalogue?.series.some(
    (series) => series.slug === SQUIGGLE_SERIES_SLUG
  )
    ? [
        ...SQUIGGLE_ROOMS.map((room) => squiggleRoutes.room(room)),
        ...Array.from({ length: SQUIGGLE_COUNT }, (_, id) =>
          squiggleRoutes.token(id)
        ),
      ]
    : [];
  const seen = new Set<string>();
  const entries: MetadataRoute.Sitemap = [];
  for (const path of [
    ...MUSEUM_SITEMAP_INDEX_PATHS,
    ...itemPaths,
    ...exhibitionPaths,
  ]) {
    if (
      !path.startsWith(`${museumRoutes.home}/`) &&
      path !== museumRoutes.home
    ) {
      continue;
    }
    if (seen.has(path)) continue;
    seen.add(path);
    entries.push({
      url: `${origin}${path}`,
      changeFrequency: path === museumRoutes.home ? "weekly" : "monthly",
      priority: path === museumRoutes.home ? 0.75 : 0.6,
    });
  }
  return entries;
}
