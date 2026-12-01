import type { Metadata } from "next";
import {
  DEFAULT_TWITTER_CARD,
  getAppMetadata,
  LARGE_IMAGE_TWITTER_CARD,
} from "@/components/providers/metadata";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";

interface MuseumMetadataInput {
  /** Without the site name: "CENTURY #31, Casey Reas" or "Collection". */
  readonly title: string;
  /** 110 to 160 characters, written for this page. */
  readonly description: string;
  /** The page's own address, such as `/museum/network/works/6529NM-W-0001`. */
  readonly path: string;
  /** A display image for social cards, when the page has one. */
  readonly imageUrl?: string | null;
  /** What the social-card image shows, when `imageUrl` is given. */
  readonly imageAlt?: string | null;
  /**
   * Use `title` as the whole title, without " · 6529 Network Museum": for
   * the home page, whose title is the Museum's name.
   */
  readonly bareTitle?: boolean;
  /** Robots directives, such as `{ index: false }` for search results. */
  readonly robots?: Metadata["robots"];
}

/** "Title · 6529 Network Museum", or the title alone when it is the Museum's name. */
export function museumTitle(title: string, bareTitle = false): string {
  const name = t(DEFAULT_LOCALE, "museum.catalogue.shell.name");
  if (bareTitle || title === name) return title;
  return t(DEFAULT_LOCALE, "museum.catalogue.shell.title", { title });
}

/**
 * `<title>` as "Title · 6529 Network Museum", the meta description,
 * canonical URL, Open Graph and social card, through the app's
 * `getAppMetadata()` so the staging domain, version and defaults match the
 * rest of the site.
 */
export function museumMetadata(input: MuseumMetadataInput): Metadata {
  const imageUrl = input.imageUrl ?? null;
  return getAppMetadata(
    {
      title: museumTitle(input.title, input.bareTitle ?? false),
      description: input.description,
      ...(imageUrl === null
        ? { twitterCard: DEFAULT_TWITTER_CARD }
        : {
            ogImage: imageUrl,
            ogImageAlt: input.imageAlt ?? undefined,
            twitterCard: LARGE_IMAGE_TWITTER_CARD,
          }),
    },
    { canonicalPath: input.path, robots: input.robots ?? undefined }
  );
}
