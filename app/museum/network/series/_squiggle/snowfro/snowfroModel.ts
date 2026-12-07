import type { SquiggleFacts } from "@/lib/museum/squiggle/facts";
import type { SquiggleTokenSet } from "@/lib/museum/squiggle/tokenSet";
import {
  loreToken,
  pauseFacts,
  type LoreToken,
  type PauseFacts,
  type SourceText,
} from "../lore/loreModel";

/*
 * The Snowfro room's data: the pages that carry Erick Calderon's published
 * words, and the chain facts for the Squiggles he names. Each quote on the
 * page is copied exactly from the Museum's transcript of its source
 * (`evidence/chromie-squiggle-series-sources/derived/` in the Museum's
 * repository); the podcast's transcript is the publisher's machine
 * transcript and is cited as one.
 */

/** The Museum's artist page for Snowfro. */
export const SNOWFRO_ARTIST_SLUG = "snowfro";

export const SNOWFRO_SOURCES = {
  /** The Link on Medium, read through the Internet Archive's capture of 26 March 2022. */
  link: {
    key: "link",
    kind: "artBlocks",
    href: "https://web.archive.org/web/20220326174302/https://medium.com/the-link-art-blocks/a-home-for-generative-art-f5e224e4b11",
    line: "museum.squiggle.snowfro.source.link.line",
    title: "museum.squiggle.snowfro.source.link.title",
  },
  /** Art Blocks' Q&A, read through the Internet Archive's capture of 1 March 2024. */
  threeYear: {
    key: "threeYear",
    kind: "artist",
    href: "https://web.archive.org/web/20240301194124/https://www.artblocks.io/info/spectrum/art-blocks-3-year-anniversary-q-a-with-snowfro",
    line: "museum.squiggle.snowfro.source.threeYear.line",
    title: "museum.squiggle.snowfro.source.threeYear.title",
  },
  lacmaUnframed: {
    key: "lacmaUnframed",
    kind: "artist",
    href: "https://unframed.lacma.org/2024/08/21/erick-calderon%E2%80%99s-chromie-squiggle-9999",
    line: "museum.squiggle.snowfro.source.lacmaUnframed.line",
    title: "museum.squiggle.snowfro.source.lacmaUnframed.title",
  },
  lacmaRecord: {
    key: "lacmaRecord",
    kind: "museumRecord",
    href: "https://collections.lacma.org/object/278760",
    line: "museum.squiggle.snowfro.source.lacmaRecord.line",
    title: "museum.squiggle.snowfro.source.lacmaRecord.title",
  },
  /** The moma.org page MoMA's published collection data names for #8107. */
  momaRecord: {
    key: "momaRecord",
    kind: "museumRecord",
    href: "https://www.moma.org/collection/works/505095",
    line: "museum.squiggle.snowfro.source.momaRecord.line",
    title: "museum.squiggle.snowfro.source.momaRecord.title",
  },
  nftEvening: {
    key: "nftEvening",
    kind: "artist",
    href: "https://nftevening.com/snowfro-speaks-the-art-blocks-founder-on-his-journey-as-a-web3-artist/",
    line: "museum.squiggle.snowfro.source.nftEvening.line",
    title: "museum.squiggle.snowfro.source.nftEvening.title",
  },
  /** The publisher's machine transcript of the episode. */
  podcast: {
    key: "podcast",
    kind: "artist",
    href: "https://www.buzzsprout.com/2244679/episodes/15791550",
    line: "museum.squiggle.snowfro.source.podcast.line",
    title: "museum.squiggle.snowfro.source.podcast.title",
  },
  /** CoinDesk's article as Yahoo Finance syndicated it; coindesk.com refused the read. */
  coindesk: {
    key: "coindesk",
    kind: "artist",
    href: "https://ca.finance.yahoo.com/news/81-recipients-snowfro-latest-squiggle-205712502.html",
    line: "museum.squiggle.snowfro.source.coindesk.line",
    title: "museum.squiggle.snowfro.source.coindesk.title",
  },
  metaversalist: {
    key: "metaversalist",
    kind: "artist",
    href: "https://themetaversalist.beehiiv.com/p/erick-calderon-snowfro-mints-last-chromie-squiggles",
    line: "museum.squiggle.snowfro.source.metaversalist.line",
    title: "museum.squiggle.snowfro.source.metaversalist.title",
  },
  brightMoments: {
    key: "brightMoments",
    kind: "artist",
    href: "https://www.brightmoments.io/quarterly/snowfro",
    line: "museum.squiggle.snowfro.source.brightMoments.line",
    title: "museum.squiggle.snowfro.source.brightMoments.title",
  },
} as const satisfies Record<string, SourceText>;

/** The Squiggles the room draws, each beside the story that names it. */
export const SNOWFRO_TOKENS = [0, 9998, 9999, 8107, 6529, 1981] as const;
export type SnowfroToken = (typeof SNOWFRO_TOKENS)[number];

/** What the Snowfro room reads from the token set. */
export interface SnowfroChain {
  readonly pause: PauseFacts;
  readonly ribbedCount: number;
  readonly tokens: Readonly<Record<SnowfroToken, LoreToken>>;
}

export function snowfroChain(
  set: SquiggleTokenSet,
  facts: readonly SquiggleFacts[]
): SnowfroChain {
  return {
    pause: pauseFacts(set),
    ribbedCount: facts.filter((fact) => fact.traits.type === "Ribbed").length,
    tokens: {
      0: loreToken(facts, 0),
      9998: loreToken(facts, 9998),
      9999: loreToken(facts, 9999),
      8107: loreToken(facts, 8107),
      6529: loreToken(facts, 6529),
      1981: loreToken(facts, 1981),
    },
  };
}
