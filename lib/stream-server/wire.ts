import type { EditionDetail, OneOfOneDetail } from "@/lib/stream/reads";

/**
 * The JSON the /api/stream routes answer, shared by the route handlers and the
 * /stream pages. Types only: nothing here runs, so the browser may import it.
 * Every bigint travels as a decimal string.
 */
export type Json<T> = T extends bigint
  ? string
  : T extends readonly (infer U)[]
    ? readonly Json<U>[]
    : T extends object
      ? { readonly [K in keyof T]: Json<T[K]> }
      : T;

/** One work on the home page. */
export interface StreamSaleCard {
  readonly token: string;
  readonly tokenId: string;
  /** A curated 6529 Stream work (else an Independent Stream work). */
  readonly curated: boolean;
  readonly title: string | null;
  /** The artist account's root wallet; the page resolves it to a 6529 profile. */
  readonly artist: string;
  /** The name the artist typed into the record, if any (not verified). */
  readonly artistName: string | null;
  /** Our art URL, or null when the work has no on-chain image. */
  readonly art: string | null;
  /** The art is kept on IPFS (its artist linked an address): the page reads it there and checks it. */
  readonly artOnIpfs?: boolean | undefined;
  /** Where the sale stands: live, ended with a winning bid (waiting to be finished), or sold. */
  /** live: on sale; ended: bidding over, not finished; sold: finished with a buyer; unsold: finished with no bid. */
  readonly phase: "live" | "ended" | "sold" | "unsold";
  /** Unix seconds. */
  readonly endTime: string;
  /** The standing bid in wei, or null when nobody has bid. */
  readonly bid: string | null;
  readonly bidder: string | null;
  /** The cleared edition sale: copies sold and the price each. */
  readonly edition: { readonly count: string; readonly price: string } | null;
}

/** Where a work's edition sale stands: not opened yet, taking bids, closed but not finished, finished, or void. */
export type StreamEditionState = "notOpened" | "open" | "closed" | "finished" | "void";

/** One work with editions: its 1/1 card and its edition sale. */
export interface StreamEditionCard {
  readonly work: StreamSaleCard;
  readonly state: StreamEditionState;
  /** Editions sold and the price each: final once finished, else what closing now would give. */
  readonly count: string | null;
  readonly price: string | null;
  /** When the edition sale closes or closed, in Unix seconds; null before it opens. */
  readonly closesAt: string | null;
}

/** /api/stream/editions: every work with editions, newest first. */
export interface StreamEditionsResponse {
  readonly instance: string;
  readonly chainNow: number;
  readonly editions: readonly StreamEditionCard[];
}

/** /api/stream/works: every work once, as its latest sale, newest first. */
export interface StreamWorksResponse {
  readonly instance: string;
  /** Chain time in Unix seconds when the response was sent. */
  readonly chainNow: number;
  readonly works: readonly StreamSaleCard[];
}

export interface StreamHomeResponse {
  /** The contract instance the server reads (lib/stream/instances.ts). */
  readonly instance: string;
  /** Chain time in Unix seconds when the response was sent. */
  readonly chainNow: number;
  /** The work shown large: the live sale with the highest bid, else the most recent sale. */
  readonly featured: StreamSaleCard | null;
  /** Other live sales, ending soonest first. */
  readonly upNext: readonly StreamSaleCard[];
  /** Sold works and ended sales with a winning bid, newest first. */
  readonly recent: readonly StreamSaleCard[];
}

export interface StreamWorkResponse {
  readonly instance: string;
  readonly chainNow: number;
  readonly work: {
    readonly token: string;
    readonly tokenId: string;
    readonly curated: boolean;
    readonly title: string | null;
    readonly description: string | null;
    readonly artist: string;
    readonly artistName: string | null;
    readonly owner: string | null;
    readonly kind: number;
    readonly art: string | null;
    /** The art is kept on IPFS: `art` is then the work's small preview, or null, and the page reads the art itself. */
    readonly artOnIpfs?: boolean | undefined;
  };
  /** The 1/1 auction, its latest run's bids (newest first) and settlement. */
  readonly oneOfOne: Json<OneOfOneDetail>;
  /** Block time (Unix seconds) of each bid, by transaction hash. */
  readonly bidTimes: Readonly<Record<string, number>>;
  /** The edition sale, once it has opened; else null. */
  readonly edition: Json<EditionDetail> | null;
  /** The sale ended and nobody has finished it yet: anyone may settle it. */
  readonly endedUnsettled: boolean;
  /** Nothing about this work will change on its own: the page stops polling. */
  readonly finished: boolean;
}
