import type { MessageKey } from "@/i18n/messages";
import type { SquiggleFacts } from "@/lib/museum/squiggle/facts";
import type { SquiggleTokenSet } from "@/lib/museum/squiggle/tokenSet";

/*
 * The Lore room's data, and the source and token shapes the Snowfro room
 * shares with it: the sources each story cites, the museum holdings the
 * table lists, and the chain facts read from the token set at request time.
 * Holdings and sources are copied from each institution's or publisher's
 * own page; every number about the tokens comes from the set.
 */

/**
 * What kind of source a page is, by who publishes it: the artist himself
 * (Artist), Art Blocks, the contract (Chain), a museum's own record or
 * publication (Museum), a publisher (Press), or SquiggleDAO and collectors
 * (Community). One source has one kind in every room; whose words a quote
 * gives is said in the line under the quote.
 */
export type SourceKind =
  | "artist"
  | "artBlocks"
  | "chain"
  | "museum"
  | "press"
  | "community";

/** A cited page: its line ("Publisher, “{title}”, date") and linked title. */
export interface SourceText {
  readonly key: string;
  readonly kind: SourceKind;
  readonly href: string;
  readonly line: MessageKey;
  readonly title: MessageKey;
}

/*
 * Pages only readable through the Internet Archive link the archived
 * capture the Museum read, in the Archive's own viewer.
 */
export const LORE_SOURCES = {
  /** CoinDesk's article as Yahoo Finance syndicated it; coindesk.com refused the read. */
  coindesk: {
    key: "coindesk",
    kind: "press",
    href: "https://ca.finance.yahoo.com/news/81-recipients-snowfro-latest-squiggle-205712502.html",
    line: "museum.squiggle.lore.source.coindesk.line",
    title: "museum.squiggle.lore.source.coindesk.title",
  },
  /** The podcast's machine transcript, cited as a transcript. */
  podcast: {
    key: "podcast",
    kind: "community",
    href: "https://www.buzzsprout.com/2244679/episodes/15791550",
    line: "museum.squiggle.lore.source.podcast.line",
    title: "museum.squiggle.lore.source.podcast.title",
  },
  daoPodcast: {
    key: "daoPodcast",
    kind: "community",
    href: "https://www.buzzsprout.com/2244679/episodes/15791550",
    line: "museum.squiggle.lore.source.daoPodcast.line",
    title: "museum.squiggle.lore.source.daoPodcast.title",
  },
  daoAbout: {
    key: "daoAbout",
    kind: "community",
    href: "https://www.squiggledao.com/en/about",
    line: "museum.squiggle.lore.source.daoAbout.line",
    title: "museum.squiggle.lore.source.daoAbout.title",
  },
  daoTreasury: {
    key: "daoTreasury",
    kind: "community",
    href: "https://web.archive.org/web/20230329095812/https://squiggledao.mirror.xyz/s5qbSYLsAfgfzn4xA2nNfiAXhsliYt7PNZuUADY2LAM",
    line: "museum.squiggle.lore.source.daoTreasury.line",
    title: "museum.squiggle.lore.source.daoTreasury.title",
  },
  daoTimes: {
    key: "daoTimes",
    kind: "community",
    href: "https://squiggledao1.substack.com/",
    line: "museum.squiggle.lore.source.daoTimes.line",
    title: "museum.squiggle.lore.source.daoTimes.title",
  },
  /** The Mirror post as stored on Arweave; its Mirror address now redirects. */
  curatedTraits: {
    key: "curatedTraits",
    kind: "community",
    href: "https://arweave.net/qaiE_UPXnVNyoq10Jf3GArarUclJYrw6WQGhxxT2O94",
    line: "museum.squiggle.lore.source.curatedTraits.line",
    title: "museum.squiggle.lore.source.curatedTraits.title",
  },
  times015: {
    key: "times015",
    kind: "community",
    href: "https://squiggledao1.substack.com/p/the-squiggledao-times-015",
    line: "museum.squiggle.lore.source.times015.line",
    title: "museum.squiggle.lore.source.times015.title",
  },
} as const satisfies Record<string, SourceText>;

/**
 * squiggledao.eth: the treasury address SquiggleDAO publishes for donations
 * (Mirror, Contribution Round 3), which the ENS name resolves to.
 */
export const SQUIGGLEDAO_TREASURY =
  "0x56fcb471a9dde74045830439ad6612c9aad53c19";

/** The Museum's work page for #6529. */
export const MUSEUM_WORK_ID = "6529NM-W-0060";

/** One token as a story shows it. */
export interface LoreToken {
  readonly id: number;
  readonly hash: string;
  readonly type: string;
  readonly spectrum: string;
  readonly mintUnix: number;
  readonly mintBlock: number;
  readonly mintTransaction: string;
  readonly recipient: string;
}

export function loreToken(
  facts: readonly SquiggleFacts[],
  id: number
): LoreToken {
  const fact = facts[id]!;
  const { mint } = fact.token;
  return {
    id,
    hash: fact.token.hash,
    type: fact.traits.type,
    spectrum: fact.traits.spectrum,
    mintUnix: mint.unix,
    mintBlock: mint.block,
    mintTransaction: mint.transaction,
    recipient: mint.recipient,
  };
}

/** The pause transaction, and the mints on either side of it. */
export interface PauseFacts {
  readonly transaction: string;
  readonly block: number;
  readonly unix: number;
  readonly total: number;
  /** Minted before the pause transaction. */
  readonly publicCount: number;
  /** Minted after it. */
  readonly reservedCount: number;
  /** The latest mint of the whole set. */
  readonly lastMintUnix: number;
}

export function pauseFacts(set: SquiggleTokenSet): PauseFacts {
  let publicCount = 0;
  let lastMintUnix = 0;
  for (const token of set.tokens) {
    if (token.phase === "public") publicCount += 1;
    if (token.mint.unix > lastMintUnix) lastMintUnix = token.mint.unix;
  }
  return {
    transaction: set.pause.transaction,
    block: set.pause.block,
    unix: set.pause.unix,
    total: set.tokens.length,
    publicCount,
    reservedCount: set.tokens.length - publicCount,
    lastMintUnix,
  };
}

/** SquiggleDAO's Hyper Bold, minted into its treasury. */
const DAO_TOKEN = 9139;

/** Hyper Pipes drawn beside their story, earliest minted first. */
const HYPER_PIPES_SHOWN = 6;

/** What the Lore room reads from the token set. */
export interface LoreChain {
  readonly pause: PauseFacts;
  readonly dao: LoreToken;
  /** Every Pipe with the HyperRainbow spectrum. */
  readonly hyperPipeCount: number;
  /** The first of them by mint time, up to six. */
  readonly hyperPipes: readonly LoreToken[];
}

export function loreChain(
  set: SquiggleTokenSet,
  facts: readonly SquiggleFacts[]
): LoreChain {
  const hyperPipes = facts
    .filter(
      (fact) =>
        fact.traits.type === "Pipe" && fact.traits.spectrum === "HyperRainbow"
    )
    .sort(
      (left, right) =>
        left.token.mint.unix - right.token.mint.unix ||
        left.token.tokenId - right.token.tokenId
    );
  return {
    pause: pauseFacts(set),
    dao: loreToken(facts, DAO_TOKEN),
    hyperPipeCount: hyperPipes.length,
    hyperPipes: hyperPipes
      .slice(0, HYPER_PIPES_SHOWN)
      .map((fact) => loreToken(facts, fact.token.tokenId)),
  };
}

/** Museums with a readable record of the Squiggles they hold. */
export type HoldingMuseum = "ica" | "lacma" | "moma" | "toledo";

/** One accession: its number, its tokens and where its record is. */
interface HoldingRow {
  /** Null when the record gives only the year of accession. */
  readonly accession: string | null;
  readonly year: number;
  readonly tokens: readonly number[];
  /** The credit line as the museum catalogues it. */
  readonly credit: MessageKey;
  readonly href: string;
}

interface Holding {
  readonly museum: HoldingMuseum;
  readonly rows: readonly HoldingRow[];
}

const moma = (
  accession: string,
  token: number,
  work: number,
  credit: MessageKey
): HoldingRow => ({
  accession,
  year: 2025,
  tokens: [token],
  credit,
  href: `https://www.moma.org/collection/works/${work}`,
});

/*
 * In order of accession year, then museum. MoMA's rows are from its
 * published collection data (Artworks.csv), each with the moma.org page the
 * data names; the others from each museum's own page.
 */
export const HOLDINGS: readonly Holding[] = [
  {
    museum: "ica",
    rows: [
      {
        accession: null,
        year: 2024,
        tokens: [3650],
        credit: "museum.squiggle.lore.museums.ica.credit",
        href: "https://web.archive.org/web/20260410124938/https://icamiami.org/artwork/erick-calderon-snowfro-chromie-squiggle-3650/",
      },
    ],
  },
  {
    museum: "lacma",
    rows: [
      {
        accession: "M.2024.109",
        year: 2024,
        tokens: [9999],
        credit: "museum.squiggle.lore.museums.lacma.credit",
        href: "https://collections.lacma.org/object/278760",
      },
    ],
  },
  {
    museum: "moma",
    rows: [
      moma(
        "412.2025",
        292,
        505098,
        "museum.squiggle.lore.museums.moma.credit292"
      ),
      moma(
        "413.2025",
        1047,
        505097,
        "museum.squiggle.lore.museums.moma.credit1047"
      ),
      moma(
        "414.2025",
        2022,
        505094,
        "museum.squiggle.lore.museums.moma.credit2022"
      ),
      moma(
        "415.2025",
        4436,
        505096,
        "museum.squiggle.lore.museums.moma.credit4436"
      ),
      moma(
        "416.2025",
        5465,
        505099,
        "museum.squiggle.lore.museums.moma.credit5465"
      ),
      moma(
        "417.2025",
        6887,
        505093,
        "museum.squiggle.lore.museums.moma.credit6887"
      ),
      moma(
        "418.2025",
        8107,
        505095,
        "museum.squiggle.lore.museums.moma.credit8107"
      ),
      moma(
        "419.2025",
        9681,
        503617,
        "museum.squiggle.lore.museums.moma.credit9681"
      ),
    ],
  },
  {
    museum: "toledo",
    rows: [
      {
        accession: "2025.18",
        year: 2025,
        tokens: [1458, 1698, 2394, 2557, 2685, 4697, 7583, 8064, 8929],
        credit: "museum.squiggle.lore.museums.toledo.credit",
        href: "https://infiniteimages.toledomuseum.org/collection/chromie-squiggle",
      },
    ],
  },
];
