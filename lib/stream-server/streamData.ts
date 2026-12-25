import "server-only";

import "./register";

import { unstable_cache } from "next/cache";
import { isAddress, type Address, type Hex } from "viem";

import { getStreamClient } from "@/lib/stream/clientSource";
import { isListedIndependent } from "@/lib/stream/independent";
import { getStreamInstance } from "@/lib/stream/instances";
import { artKeptOffChain, IpfsArtUnreadableError, offChainArtOf, type OffChainArt } from "@/lib/stream/ipfsArtRead";
import {
  listSales,
  readEdition,
  readOneOfOne,
  readWorkArt,
  readWorkMeta,
  type EditionDetail,
  type SaleSummary,
} from "@/lib/stream/reads";
import { arrangeShelves, isTestWork, pickFeatured } from "@/lib/stream/showcase";
import { AUCTION_STATE, EDITION_STATUS, isZeroAddress, sameAddress } from "@/lib/stream/state";

import { memo } from "./memo";
import type {
  Json,
  StreamEditionCard,
  StreamEditionState,
  StreamEditionsResponse,
  StreamHomeResponse,
  StreamSaleCard,
  StreamWorkResponse,
  StreamWorksResponse,
} from "./wire";

/**
 * The server's 6529 Stream reads for the /api/stream routes. Each response is
 * kept in Next's data cache (unstable_cache; Cache Components are off in this
 * app): the home page for 15 s, a live work for 10 s, a finished work for
 * 5 minutes, a work's art for an hour. Beneath that, an in-process cache shares
 * a work's metadata (60 s), art (1 hour) and listing check (5 minutes) between
 * the routes, so many visitors cost a handful of RPC calls.
 */
/** Part of every cache key: entries outlive a deployment, so a new shape or instance starts fresh. */
const CACHE_KEY = ["stream-api-v1", getStreamInstance().name];
const HOME_SECONDS = 15;
const LIVE_WORK_SECONDS = 10;
const FINISHED_WORK_SECONDS = 300;
const ART_SECONDS = 3600;

const salesMemo = memo<SalesSnapshot>(10_000, 1);
const metaMemo = memo<WorkMeta>(60_000);
const artMemo = memo<string | null>(3_600_000, 200);
const offChainArtMemo = memo<OffChainArt | null>(300_000);
const listingMemo = memo<boolean>(300_000);
const blockTimeMemo = memo<number>(Number.POSITIVE_INFINITY, 5_000);

/** Works seen finished (sold and fully settled); they are served from the longer cache. */
const finishedWorks = new Set<string>();

/** Chain time when a snapshot was read, and this server's clock then. */
interface Clocked {
  readonly chainTime: number;
  readonly readAt: number;
}

interface SalesSnapshot extends Clocked {
  readonly sales: readonly SaleSummary[];
}

type WorkMeta = Awaited<ReturnType<typeof readWorkMeta>>;

interface WorkMetaJson {
  readonly name: string | null;
  readonly description: string | null;
  readonly artistName: string | null;
  readonly artist: string;
  readonly kind: number;
  readonly owner: string | null;
}

type HomeBody = Omit<StreamHomeResponse, "chainNow"> & Clocked;
type WorksBody = Omit<StreamWorksResponse, "chainNow"> & Clocked;
type EditionsBody = Omit<StreamEditionsResponse, "chainNow"> & Clocked;
type WorkBody = Omit<StreamWorkResponse, "chainNow"> & Clocked;

interface StreamArtFile {
  readonly mimeType: string;
  readonly base64: string;
}

function toJson<T>(value: T): Json<T> {
  return JSON.parse(
    JSON.stringify(value, (_key, item: unknown) => (typeof item === "bigint" ? item.toString() : item))
  ) as Json<T>;
}

/** Chain time now, from a cached snapshot's chain time and its age on this server. */
export function chainNowOf(clocked: Clocked): number {
  return Math.floor(clocked.chainTime + (Date.now() / 1000 - clocked.readAt));
}

async function latestChainTime(): Promise<Clocked> {
  const block = await getStreamClient().getBlock({ blockTag: "latest" });
  return { chainTime: Number(block.timestamp), readAt: Date.now() / 1000 };
}

function workKey(token: string, tokenId: bigint | string): string {
  return `${token.toLowerCase()}:${tokenId.toString()}`;
}

function readSales(): Promise<SalesSnapshot> {
  return salesMemo("sales", async () => {
    const [sales, clock] = await Promise.all([listSales(), latestChainTime()]);
    return { sales, ...clock };
  });
}

/**
 * A work's metadata, cached per sale state: the owner changes when a sale is
 * finished, so a new state reads fresh instead of showing the auction contract.
 */
function readRawMeta(token: Address, tokenId: bigint, saleState = ""): Promise<WorkMeta> {
  return metaMemo(`${workKey(token, tokenId)}:${saleState}`, () => readWorkMeta(token, tokenId));
}

async function readMeta(token: Address, tokenId: bigint, saleState = ""): Promise<WorkMetaJson> {
  const meta = await readRawMeta(token, tokenId, saleState);
  return {
    name: meta.name,
    description: meta.description,
    artistName: meta.artistName,
    artist: meta.artistWallet,
    kind: meta.kind,
    owner: meta.owner,
  };
}

/** Runs `task` over `items` with at most `limit` at a time, so a cold cache does not flood the RPC. */
async function mapLimited<T, R>(items: readonly T[], limit: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/**
 * Works whose art on IPFS no gateway served, and when. A gateway that does not answer takes
 * seconds to give up on, so such a work is not asked for again by every request.
 */
const ipfsArtFailedAt = new Map<string, number>();
const IPFS_ART_RETRY_MS = 60_000;

/** A work's picture as a data URL (null when it has none to show). A failed read throws. */
async function readArt(token: Address, tokenId: bigint, firstStartTx: Hex | null, curated: boolean): Promise<string | null> {
  const key = workKey(token, tokenId);
  if (Date.now() - (ipfsArtFailedAt.get(key) ?? 0) < IPFS_ART_RETRY_MS) throw new IpfsArtUnreadableError();
  try {
    return await artMemo(key, async () => {
      const meta = await readRawMeta(token, tokenId);
      return readWorkArt({ token, tokenId, meta, firstStartTx, curated });
    });
  } catch (error) {
    if (error instanceof IpfsArtUnreadableError) {
      if (ipfsArtFailedAt.size >= 500) ipfsArtFailedAt.clear();
      ipfsArtFailedAt.set(key, Date.now());
    }
    throw error;
  }
}

/** Whether a work has on-chain art: null while unknown (the read failed), as isTestWork expects. */
async function hasArt(token: Address, tokenId: bigint, firstStartTx: Hex | null, curated: boolean): Promise<boolean | null> {
  try {
    return (await readArt(token, tokenId, firstStartTx, curated)) !== null;
  } catch {
    return null;
  }
}

/**
 * What the chain says of a work's art that is not all on chain (null when it is, and when the
 * read fails). The art route serves such art up to one IPFS block; a page reads a larger file
 * through the gateway itself and checks it.
 */
function offChainArt(token: Address, tokenId: bigint, full = false): Promise<OffChainArt | null | undefined> {
  const key = workKey(token, tokenId);
  return offChainArtMemo(full ? "full:" + key : key, () => offChainArtOf(token, tokenId, full)).catch(() => undefined);
}

function artUrl(token: string, tokenId: bigint | string, art: boolean | null): string | null {
  return art === false ? null : `/api/stream/art/${token}/${tokenId.toString()}`;
}

/**
 * A token the Stream pages show: a curated 6529 Stream work, or a token of a
 * listed Independent Stream contract. Any other contract could answer with its
 * own title and art "by" a real artist.
 */
async function isStreamToken(token: Address): Promise<boolean> {
  if (sameAddress(token, getStreamInstance().addresses.stream)) return true;
  return listingMemo(token.toLowerCase(), () => isListedIndependent(token));
}

// ---- Home ----

interface ShownSale {
  readonly sale: SaleSummary;
  readonly meta: WorkMetaJson;
  readonly art: boolean | null;
  /** The art when it is kept off chain; read only for a work with no picture our art route serves. */
  readonly offChain: OffChainArt | null | undefined;
}

function phaseOf(sale: SaleSummary, now: number): StreamSaleCard["phase"] {
  if (sale.state === AUCTION_STATE.ACTIVE && Number(sale.endTime) > now) return "live";
  if (sale.state === AUCTION_STATE.SETTLED) return isZeroAddress(sale.bidder) ? "unsold" : "sold";
  return "ended";
}

function cardOf(entry: ShownSale, now: number): StreamSaleCard {
  const { sale, meta } = entry;
  const hasBid = !isZeroAddress(sale.bidder);
  return {
    token: sale.token,
    tokenId: sale.tokenId.toString(),
    curated: sale.curated,
    title: meta.name,
    artist: meta.artist,
    artistName: meta.artistName,
    art: artUrl(sale.token, sale.tokenId, entry.art),
    artOnIpfs: entry.offChain?.pageReads === true,
    phase: phaseOf(sale, now),
    endTime: sale.endTime.toString(),
    bid: hasBid ? sale.bid.toString() : null,
    bidder: hasBid ? sale.bidder : null,
    edition: sale.edition ? { count: sale.edition.count.toString(), price: sale.edition.price.toString() } : null,
  };
}

/** 6529 Stream works before Independent Stream works, keeping each group's order. */
function curatedFirst(sales: readonly SaleSummary[]): SaleSummary[] {
  return [...sales.filter((sale) => sale.curated), ...sales.filter((sale) => !sale.curated)];
}

const RECENT_SHOWN = 12;
/** Works read at once while the home page fills a cold cache. */
const WORKS_AT_ONCE = 6;

/** Every sale with its work's metadata and art, leaving out the instance's test works. */
async function readShownSales(): Promise<{ readonly snapshot: SalesSnapshot; readonly shown: readonly ShownSale[] }> {
  const snapshot = await readSales();
  const entries = await mapLimited(snapshot.sales, WORKS_AT_ONCE, async (sale): Promise<ShownSale> => {
    const [meta, art] = await Promise.all([
      readMeta(sale.token, sale.tokenId),
      hasArt(sale.token, sale.tokenId, sale.firstStartTx, sale.curated),
    ]);
    const offChain = art === false ? await offChainArt(sale.token, sale.tokenId) : null;
    return { sale, meta, art, offChain };
  });
  // A work with no picture on chain is not a test work when its art is kept off chain: linked
  // on IPFS, or registered for it and waiting for its artist's link.
  const shown = entries.filter(
    (entry) =>
      !isTestWork({
        name: entry.meta.name,
        hasArt: entry.art === false ? artKeptOffChain(entry.offChain) : entry.art,
        artist: entry.meta.artist,
      })
  );
  return { snapshot, shown };
}

async function buildHome(): Promise<HomeBody> {
  const { snapshot, shown } = await readShownSales();
  const now = snapshot.chainTime;
  const bySale = new Map(shown.map((entry) => [entry.sale.saleId, entry]));
  const sales = shown.map((entry) => entry.sale);
  const shelves = arrangeShelves(sales, now);
  const ended = shelves.finish.filter((sale) => !isZeroAddress(sale.bidder));
  const recent = curatedFirst([...shelves.sold, ...ended].sort((a, b) => Number(b.endTime - a.endTime)));
  const featured = pickFeatured(sales, now) ?? recent[0] ?? null;
  const toCard = (sale: SaleSummary) => cardOf(bySale.get(sale.saleId)!, now);
  const notFeatured = (sale: SaleSummary) => sale.saleId !== featured?.saleId;
  return {
    instance: getStreamInstance().name,
    chainTime: snapshot.chainTime,
    readAt: snapshot.readAt,
    featured: featured ? toCard(featured) : null,
    upNext: curatedFirst(shelves.live.filter(notFeatured)).map(toCard),
    recent: recent.filter(notFeatured).slice(0, RECENT_SHOWN).map(toCard),
  };
}

export const readHome = unstable_cache(buildHome, [...CACHE_KEY, "home"], { revalidate: HOME_SECONDS });

// ---- Works ----

/**
 * Every work once, as its latest sale, newest first: a live sale before a
 * finished one, then by when the sale ended (or ends).
 */
/** Each work once, as its latest sale, newest first. */
function latestPerWork(shown: readonly ShownSale[]): ShownSale[] {
  const latest = new Map<string, ShownSale>();
  for (const entry of shown) {
    const key = workKey(entry.sale.token, entry.sale.tokenId);
    const kept = latest.get(key);
    if (!kept || entry.sale.endTime > kept.sale.endTime) latest.set(key, entry);
  }
  return [...latest.values()].sort((a, b) => Number(b.sale.endTime - a.sale.endTime));
}

async function buildWorks(): Promise<WorksBody> {
  const { snapshot, shown } = await readShownSales();
  const now = snapshot.chainTime;
  const works = latestPerWork(shown).map((entry) => cardOf(entry, now));
  return { instance: getStreamInstance().name, chainTime: snapshot.chainTime, readAt: snapshot.readAt, works };
}

export const readWorks = unstable_cache(buildWorks, [...CACHE_KEY, "works"], { revalidate: HOME_SECONDS });

// ---- Editions ----

/** The kind of a work sold with editions beside its 1/1 (ITEM_KIND.EDITION_MASTER). */
const EDITION_MASTER_KIND = 1;
/** Edition sales read at once while the list fills a cold cache. */
const EDITIONS_AT_ONCE = 3;

function editionStateOf(edition: EditionDetail | null): StreamEditionState {
  if (!edition || edition.sale.status === EDITION_STATUS.NONE) return "notOpened";
  if (edition.sale.status === EDITION_STATUS.SETTLED) return "finished";
  if (edition.sale.status === EDITION_STATUS.VOID) return "void";
  return edition.endTimes.biddingOpen ? "open" : "closed";
}

async function buildEditions(): Promise<EditionsBody> {
  const { snapshot, shown } = await readShownSales();
  const now = snapshot.chainTime;
  const withEditions = latestPerWork(shown).filter((entry) => entry.meta.kind === EDITION_MASTER_KIND);
  const editions = await mapLimited(withEditions, EDITIONS_AT_ONCE, async (entry): Promise<StreamEditionCard> => {
    const edition = await readEdition(entry.sale.token, entry.sale.tokenId);
    const state = editionStateOf(edition);
    const clearing = edition?.clearing && edition.clearing.count > 0n ? edition.clearing : null;
    return {
      work: cardOf(entry, now),
      state,
      count: clearing ? clearing.count.toString() : null,
      price: clearing ? clearing.price.toString() : null,
      closesAt: state === "notOpened" || !edition ? null : edition.endTimes.endTime.toString(),
    };
  });
  return { instance: getStreamInstance().name, chainTime: snapshot.chainTime, readAt: snapshot.readAt, editions };
}

export const readEditions = unstable_cache(buildEditions, [...CACHE_KEY, "editions"], { revalidate: HOME_SECONDS });

// ---- Work ----

async function readBidTimes(blockNumbers: readonly bigint[]): Promise<Map<bigint, number>> {
  const unique = [...new Set(blockNumbers)];
  const times = await Promise.all(
    unique.map((blockNumber) =>
      blockTimeMemo(blockNumber.toString(), async () => {
        const block = await getStreamClient().getBlock({ blockNumber });
        return Number(block.timestamp);
      })
    )
  );
  return new Map(unique.map((blockNumber, index) => [blockNumber, times[index]!]));
}

/** An opened edition sale that will not change again: void, or settled with every bid claimed. */
function editionDone(edition: EditionDetail | null): boolean {
  if (!edition) return true;
  if (edition.sale.status === EDITION_STATUS.VOID) return true;
  return edition.sale.status === EDITION_STATUS.SETTLED && edition.bids.every((bid) => bid.claimed);
}

async function buildWork(token: Address, tokenIdText: string): Promise<WorkBody | null> {
  if (!(await isStreamToken(token))) return null;
  const tokenId = BigInt(tokenIdText);
  const curated = sameAddress(token, getStreamInstance().addresses.stream);
  const [oneOfOne, clock] = await Promise.all([readOneOfOne(token, tokenId), latestChainTime()]);
  // No sale was ever started for this token: there is no work to show.
  if (oneOfOne.auction.state === AUCTION_STATE.NONE && oneOfOne.firstStartTx === null) return null;
  const [meta, opened, art, bidTimes, offChain] = await Promise.all([
    readMeta(token, tokenId, String(oneOfOne.auction.state)),
    readEdition(token, tokenId),
    hasArt(token, tokenId, oneOfOne.firstStartTx, curated),
    readBidTimes(oneOfOne.bids.map((bid) => bid.blockNumber)),
    offChainArt(token, tokenId, true),
  ]);
  const edition = opened && opened.sale.status !== EDITION_STATUS.NONE ? opened : null;
  const { state, endTime, bidder } = oneOfOne.auction;
  const finished =
    state === AUCTION_STATE.SETTLED &&
    (!isZeroAddress(bidder) || curated) &&
    isZeroAddress(oneOfOne.pendingDelivery) &&
    editionDone(edition);
  if (finished) finishedWorks.add(workKey(token, tokenId));
  return {
    instance: getStreamInstance().name,
    ...clock,
    work: {
      token,
      tokenId: tokenId.toString(),
      curated,
      title: meta.name,
      description: meta.description,
      artist: meta.artist,
      artistName: meta.artistName,
      owner: meta.owner,
      kind: meta.kind,
      art: artUrl(token, tokenId, art),
      artOnIpfs: offChain?.pageReads === true,
    },
    oneOfOne: toJson(oneOfOne),
    bidTimes: Object.fromEntries(oneOfOne.bids.map((bid) => [bid.transactionHash, bidTimes.get(bid.blockNumber)!])),
    edition: edition ? toJson(edition) : null,
    endedUnsettled:
      state === AUCTION_STATE.ENDED || (state === AUCTION_STATE.ACTIVE && Number(endTime) <= clock.chainTime),
    finished,
  };
}

const readLiveWork = unstable_cache(buildWork, [...CACHE_KEY, "work-live"], { revalidate: LIVE_WORK_SECONDS });
const readFinishedWork = unstable_cache(buildWork, [...CACHE_KEY, "work-finished"], {
  revalidate: FINISHED_WORK_SECONDS,
});

/** A Stream token from route parameters, or null when they do not name one. */
export function parseWorkParams(token: string, tokenId: string): { token: Address; tokenId: string } | null {
  if (!isAddress(token) || !/^\d{1,78}$/.test(tokenId)) return null;
  return { token, tokenId: BigInt(tokenId).toString() };
}

export function readWork(token: Address, tokenId: string): Promise<WorkBody | null> {
  const lower = token.toLowerCase() as Address;
  return finishedWorks.has(workKey(lower, tokenId)) ? readFinishedWork(lower, tokenId) : readLiveWork(lower, tokenId);
}

// ---- Art ----

async function buildArt(token: Address, tokenIdText: string): Promise<StreamArtFile | null> {
  if (!(await isStreamToken(token))) return null;
  const tokenId = BigInt(tokenIdText);
  const sale = (await readSales()).sales.find((entry) => sameAddress(entry.token, token) && entry.tokenId === tokenId);
  const curated = sameAddress(token, getStreamInstance().addresses.stream);
  const dataUrl = await readArt(token, tokenId, sale?.firstStartTx ?? null, curated);
  return dataUrl ? artFileOf(dataUrl) : null;
}

/** The bytes of an image data URL, base64 or percent-encoded; null for anything else. */
function artFileOf(dataUrl: string): StreamArtFile | null {
  if (!dataUrl.toLowerCase().startsWith("data:")) return null;
  const comma = dataUrl.indexOf(",");
  if (comma === -1) return null;
  // Header: "image/<type>" then optional ";param" parts, e.g. "image/svg+xml;base64".
  const [type = "", ...params] = dataUrl.slice(5, comma).toLowerCase().split(";");
  if (!type.startsWith("image/") || !/^image\/[a-z0-9.+-]+$/.test(type)) return null;
  const mimeType = type;
  const payload = dataUrl.slice(comma + 1);
  if (params.at(-1) === "base64") return { mimeType, base64: payload };
  try {
    return { mimeType, base64: Buffer.from(decodeURIComponent(payload), "utf8").toString("base64") };
  } catch {
    return null;
  }
}

const readArtCached = unstable_cache(buildArt, [...CACHE_KEY, "art"], { revalidate: ART_SECONDS });

export function readArtFile(token: Address, tokenId: string): Promise<StreamArtFile | null> {
  return readArtCached(token.toLowerCase() as Address, tokenId);
}
