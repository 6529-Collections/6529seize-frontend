"use client";

import { useQuery } from "@tanstack/react-query";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import type { EditionDetail, OneOfOneDetail } from "@/lib/stream/reads";
import { AUCTION_STATE } from "@/lib/stream/state";
import type {
  Json,
  StreamEditionsResponse,
  StreamHomeResponse,
  StreamWorkResponse,
  StreamWorksResponse,
} from "@/lib/stream-server/wire";

/**
 * The /stream pages read 6529 Stream only through the site's API, which caches
 * the chain on the server; the browser never reads a public RPC. The keys sit
 * under STREAM_SEPOLIA, so a wallet transaction (useStreamTx) refetches them.
 */
const KEY = [QueryKey.STREAM_SEPOLIA, "api"] as const;
/** While a sale is live the page asks again every 10 s; the server answers from its cache. */
const LIVE_POLL_MS = 10_000;
const QUIET_POLL_MS = 60_000;

/** A failed API read: 404 (no such work here) or anything else (Sepolia is not answering). */
export class StreamApiError extends Error {
  constructor(readonly status: number) {
    super(`Stream API answered ${status}`);
    this.name = "StreamApiError";
  }
}

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) throw new StreamApiError(response.status);
  return (await response.json()) as T;
}

/** A failed read is asked again while the page shows its loading state: 2, 4, 8, then 15 s apart. */
const RETRIES = 4;
/** After the retries, a page with nothing to show asks again this often, by itself. */
const FAILED_POLL_MS = 20_000;

function retryUnlessMissing(failures: number, error: Error): boolean {
  return !(error instanceof StreamApiError && error.status === 404) && failures < RETRIES;
}

function retryDelay(attempt: number): number {
  return Math.min(2_000 * 2 ** attempt, 15_000);
}

function failedWithoutData(state: { readonly status: string; readonly data: unknown }): boolean {
  return state.status === "error" && state.data === undefined;
}

/** /stream/editions: every work with editions, newest first. */
export function useStreamEditions() {
  return useQuery({
    queryKey: [...KEY, "editions"],
    queryFn: () => getJson<StreamEditionsResponse>("/api/stream/editions"),
    refetchInterval: (query) => {
      if (failedWithoutData(query.state)) return FAILED_POLL_MS;
      return query.state.data?.editions.some((entry) => entry.state === "open") ? LIVE_POLL_MS : QUIET_POLL_MS;
    },
    retry: retryUnlessMissing,
    retryDelay,
  });
}

/** /stream/works: every work once, newest first. */
export function useStreamWorks() {
  return useQuery({
    queryKey: [...KEY, "works"],
    queryFn: () => getJson<StreamWorksResponse>("/api/stream/works"),
    refetchInterval: (query) => {
      if (failedWithoutData(query.state)) return FAILED_POLL_MS;
      return query.state.data?.works.some((work) => work.phase === "live") ? LIVE_POLL_MS : QUIET_POLL_MS;
    },
    retry: retryUnlessMissing,
    retryDelay,
  });
}

export function useStreamHome() {
  return useQuery({
    queryKey: [...KEY, "home"],
    queryFn: () => getJson<StreamHomeResponse>("/api/stream/home"),
    refetchInterval: (query) => {
      if (failedWithoutData(query.state)) return FAILED_POLL_MS;
      return query.state.data && (query.state.data.featured?.phase === "live" || query.state.data.upNext.length > 0)
        ? LIVE_POLL_MS
        : QUIET_POLL_MS;
    },
    retry: retryUnlessMissing,
    retryDelay,
  });
}

export interface StreamWork extends Omit<StreamWorkResponse, "oneOfOne" | "edition"> {
  readonly oneOfOne: OneOfOneDetail;
  readonly edition: EditionDetail | null;
}

export function useStreamWork(token: string, tokenId: string) {
  return useQuery({
    queryKey: [...KEY, "work", token.toLowerCase(), tokenId],
    queryFn: async (): Promise<StreamWork> => {
      const json = await getJson<StreamWorkResponse>(
        `/api/stream/works/${encodeURIComponent(token)}/${encodeURIComponent(tokenId)}`
      );
      return {
        ...json,
        oneOfOne: reviveOneOfOne(json.oneOfOne),
        edition: json.edition ? reviveEdition(json.edition) : null,
      };
    },
    refetchInterval: (query) => {
      if (failedWithoutData(query.state)) return FAILED_POLL_MS;
      const work = query.state.data;
      if (work?.finished) return false;
      const moving =
        work !== undefined &&
        (work.oneOfOne.auction.state === AUCTION_STATE.ACTIVE || work.endedUnsettled || work.edition?.endTimes.biddingOpen === true);
      return moving
        ? LIVE_POLL_MS
        : QUIET_POLL_MS;
    },
    retry: retryUnlessMissing,
    retryDelay,
  });
}

// The API sends bigints as decimal strings (and small integers as numbers); these
// rebuild the lib/stream shapes the existing bid and settle panels take.

function big(value: string | number): bigint {
  return BigInt(value);
}

function bigOrNull(value: string | number | null): bigint | null {
  return value === null ? null : BigInt(value);
}

function reviveOneOfOne(json: Json<OneOfOneDetail>): OneOfOneDetail {
  const { auction } = json;
  return {
    ...json,
    saleId: big(json.saleId),
    auction: {
      ...auction,
      tokenId: big(auction.tokenId),
      feeShare: big(auction.feeShare),
      bid: big(auction.bid),
      endTime: big(auction.endTime),
      pausedAt: big(auction.pausedAt),
      state: Number(auction.state),
    },
    restartedAt: big(json.restartedAt),
    minimumBid: bigOrNull(json.minimumBid),
    refusableAt: big(json.refusableAt),
    bids: json.bids.map((bid) => ({
      ...bid,
      amount: big(bid.amount),
      endTime: big(bid.endTime),
      blockNumber: big(bid.blockNumber),
    })),
    settlement: json.settlement ? { ...json.settlement, price: big(json.settlement.price) } : null,
    firstStartTx: json.firstStartTx,
  };
}

function reviveEdition(json: Json<EditionDetail>): EditionDetail {
  return {
    ...json,
    auctionAddress: json.auctionAddress,
    editionsToken: json.editionsToken,
    saleId: big(json.saleId),
    sale: {
      ...json.sale,
      status: Number(json.sale.status),
      maxCount: Number(json.sale.maxCount),
      terms: {
        basePrice: big(json.sale.terms.basePrice),
        marginShare: Number(json.sale.terms.marginShare),
        softWindow: Number(json.sale.terms.softWindow),
      },
      feeShare: Number(json.sale.feeShare),
      bidCount: Number(json.sale.bidCount),
      liveUnits: Number(json.sale.liveUnits),
    },
    endTimes: {
      oneOfOneEnd: big(json.endTimes.oneOfOneEnd),
      closeAt: big(json.endTimes.closeAt),
      softEnd: big(json.endTimes.softEnd),
      endTime: big(json.endTimes.endTime),
      backstop: big(json.endTimes.backstop),
      oneOfOneState: Number(json.endTimes.oneOfOneState),
      biddingOpen: json.endTimes.biddingOpen,
    },
    clearing: json.clearing
      ? {
          count: big(json.clearing.count),
          step: big(json.clearing.step),
          price: big(json.clearing.price),
          revenue: big(json.clearing.revenue),
          networkFee: big(json.clearing.networkFee),
          rationed: json.clearing.rationed,
        }
      : null,
    prices: json.prices.map(big),
    unitsByStep: json.unitsByStep.map(big),
    bids: json.bids.map((bid) => ({
      ...bid,
      bidId: big(bid.bidId),
      step: Number(bid.step),
      quantity: Number(bid.quantity),
      unitsWon: bigOrNull(bid.unitsWon),
      refund: bigOrNull(bid.refund),
    })),
    minted: big(json.minted),
  };
}
