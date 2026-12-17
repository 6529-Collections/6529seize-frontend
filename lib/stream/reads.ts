import {
  createLogCache,
  readClaimable as sdkReadClaimable,
  saleId as saleIdOf,
  scanEvents,
  type EventLogs,
  type LogSource,
  type ScannedLogs,
} from "@6529-collections/stream-sdk";
import {
  BaseError,
  ContractFunctionRevertedError,
  getAbiItem,
  getAddress,
  parseEventLogs,
  sha256,
  TransactionNotFoundError,
  toEventSelector,
  type AbiEvent,
  type Address,
  type Hex,
  type Log,
} from "viem";
import { getBlockNumber } from "viem/actions";

import { accountsAbi, editionAuctionAbi, englishAuctionAbi, independentRegistryAbi, streamAbi, streamEditionsAbi, workFactsAbi } from "./abis";
import { getStreamClient, getStreamLogClient } from "./clientSource";
import { HistoryUnavailableError, isHistoryUnavailable, isPrunedHistory, noteHistoryUnavailable } from "./history";
import { mediaDataUrl } from "./content";
import { readVerifiedFile } from "./files";
import { getStreamInstance } from "./instances";
import { IPFS_BLOCK_BYTES } from "./ipfs";
import { readIpfsWorkArt } from "./ipfsArtRead";
import { itemHashOf, startsFromCalldata, type StartedWork } from "./item";
import { isZeroAddress, sameAddress } from "./state";

/** PublicNode can serve this many recent blocks in one request. */
const LOG_WINDOW = 45_000n;
/** Tenderly retains older logs but limits keyless requests to 1,400 blocks. */
const HISTORY_PAGE = 1_400n;
/** Blocks left unscanned at the head (24 s on Sepolia), so every log node has them before they are read. */
const HEAD_MARGIN_BLOCKS = 2n;
/** A pruned start transaction is asked for this many more times before the read gives up. */
const PRUNED_RETRIES = 3;

/**
 * Every event query's logs, kept in memory for the page session and then
 * fetched only for the new blocks (the SDK's `createLogCache`). It never
 * evicts, so its size grows with the history of the events read.
 */
const logCache = createLogCache();

/** What each query answered last, for a scan that stops because the log node is behind the head. */
const lastAnswer = new Map<string, readonly Log[]>();

/** A log node behind the node that answered the head (publicnode does this). */
function isBehindHead(error: unknown): boolean {
  return (
    error instanceof Error &&
    /beyond current head|block range is in the future/i.test(`${error.message} ${(error as { details?: string }).details ?? ""}`)
  );
}

function needsSmallerPages(error: unknown): boolean {
  if (isHistoryUnavailable(error)) return true;
  if (!(error instanceof Error)) return false;
  const details = error instanceof BaseError ? error.details : "";
  return /block range (?:is )?too large/i.test(`${error.message} ${details}`);
}

/** Retry a throttled page once without repeating the earlier pages. */
async function readHistoryPage<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (!(error instanceof Error) || !/rate limit|too many requests|\b429\b/i.test(error.message)) throw error;
    await new Promise((resolve) => setTimeout(resolve, 800));
    return read();
  }
}

/** Keep one head for the whole scan. The cache advances only after every page succeeds. */
async function scanRange<TEvent extends AbiEvent>(
  scan: (range: { fromBlock: bigint; toBlock: bigint }) => Promise<ScannedLogs<TEvent>>,
  fromBlock: bigint,
  toBlock: bigint
): Promise<ScannedLogs<TEvent>> {
  try {
    return await scan({ fromBlock, toBlock });
  } catch (error) {
    if (toBlock - fromBlock < HISTORY_PAGE || !needsSmallerPages(error)) throw error;
  }

  const logs: EventLogs<TEvent> = [];
  for (let start = fromBlock; start <= toBlock; start += HISTORY_PAGE) {
    const end = start + HISTORY_PAGE - 1n;
    const range = { fromBlock: start, toBlock: end < toBlock ? end : toBlock };
    const page = await readHistoryPage(() => scan(range));
    if (page.toBlock !== range.toBlock) throw new Error("Incomplete Stream history page");
    for (const log of page.logs) logs.push(log);
  }
  return { logs, toBlock };
}

/**
 * The log source every scan goes through: the SDK's cache, scanning up to two
 * blocks short of the head. A log node a block or two behind can answer an
 * empty list instead of an error for blocks it has not seen; the cache
 * rescans the newest blocks each time, and the margin keeps them out of the
 * first answer. The SDK asks again up to three times when the node is behind
 * the head or says it pruned the range. A node still behind after that keeps
 * the last answer for the query, and the next read scans again; a pruned range
 * is a HistoryUnavailableError.
 */
const logSource: LogSource = async (query, scan) => {
  const key = `${query.address.toLowerCase()}:${toEventSelector(query.event)}`;
  try {
    const logs = await logCache(query, async (range) => {
      // A fresh read: viem caches the block number, which could hide the newest block.
      const head = await getBlockNumber(getStreamLogClient(), { cacheTime: 0 });
      return scanRange(scan, range?.fromBlock ?? query.fromBlock, range?.toBlock ?? head - HEAD_MARGIN_BLOCKS);
    });
    lastAnswer.set(key, logs);
    return logs;
  } catch (error) {
    const kept = lastAnswer.get(key);
    if (kept && isBehindHead(error)) return kept as typeof kept & Awaited<ReturnType<typeof scan>>["logs"];
    throw error;
  }
};

/**
 * One event's logs from a contract since the instance's start block, through
 * the SDK's `scanEvents` and the shared log source, optionally filtered by
 * arguments. The filter runs here on the decoded logs, so it also matches
 * arguments that are not indexed, and one cached scan per event serves every
 * filter.
 */
export async function scanLogs<TEvent extends AbiEvent>(args: {
  readonly address: Address;
  readonly event: TEvent;
  readonly args?: Record<string, unknown> | undefined;
}): Promise<Log<bigint, number, false, TEvent, true>[]> {
  let logs: readonly Log[];
  try {
    logs = await scanEvents(
      getStreamClient(),
      getStreamInstance().sdk,
      { address: args.address, event: args.event as AbiEvent },
      { logClient: getStreamLogClient(), logSource, blockWindow: LOG_WINDOW }
    );
  } catch (error) {
    if (!isHistoryUnavailable(error)) throw error;
    noteHistoryUnavailable();
    const { fromBlock, toBlock } = error as HistoryUnavailableError;
    throw error instanceof HistoryUnavailableError ? error : new HistoryUnavailableError(fromBlock, toBlock, { cause: error });
  }
  return parseEventLogs({
    abi: [args.event] as readonly AbiEvent[],
    logs: logs as Log[],
    args: args.args as never,
    strict: true,
  }) as unknown as Log<bigint, number, false, TEvent, true>[];
}

const SALE_STARTED = getAbiItem({ abi: englishAuctionAbi, name: "SaleStarted" });
export const ONE_BID_PLACED = getAbiItem({ abi: englishAuctionAbi, name: "BidPlaced" });
const SALE_SETTLED = getAbiItem({ abi: englishAuctionAbi, name: "SaleSettled" });
const SETTLEMENT_REFUSED = getAbiItem({ abi: englishAuctionAbi, name: "SettlementRefused" });
const RESCUED_SALE_CLOSED = getAbiItem({ abi: englishAuctionAbi, name: "RescuedSaleClosed" });
export const EDITION_BID_PLACED = getAbiItem({ abi: editionAuctionAbi, name: "BidPlaced" });
export const EDITION_BID_RAISED = getAbiItem({ abi: editionAuctionAbi, name: "BidRaised" });
export const EDITION_BID_CLAIMED = getAbiItem({ abi: editionAuctionAbi, name: "BidClaimed" });
export const AUCTION_OPENED = getAbiItem({ abi: editionAuctionAbi, name: "AuctionOpened" });
const AUCTION_CLEARED = getAbiItem({ abi: editionAuctionAbi, name: "AuctionCleared" });

export interface SaleSummary {
  readonly saleId: bigint;
  readonly token: Address;
  readonly tokenId: bigint;
  /** A curated 6529 Stream work (else an artist's own Independent Stream contract). */
  readonly curated: boolean;
  readonly state: number;
  readonly endTime: bigint;
  readonly bid: bigint;
  readonly bidder: Address;
  readonly firstStartTx: Hex;
  readonly startedAt: bigint;
  /** The edition sale's result once it cleared: copies sold and the price each. */
  readonly edition: { readonly count: bigint; readonly price: bigint } | null;
}

/** Cleared edition results, keyed by master token and ID. */
async function editionResults(): Promise<Map<string, { count: bigint; price: bigint }>> {
  const instance = getStreamInstance();
  const results = new Map<string, { count: bigint; price: bigint }>();
  for (const address of [instance.addresses.editionAuction, instance.addresses.independentEditionAuction]) {
    const [opened, cleared] = await Promise.all([
      scanLogs({ address, event: AUCTION_OPENED }),
      scanLogs({ address, event: AUCTION_CLEARED }),
    ]);
    const bySale = new Map(opened.map((log) => [log.args.saleId, log.args]));
    for (const log of cleared) {
      const open = bySale.get(log.args.saleId);
      if (!open || log.args.count === 0n) continue;
      results.set(`${open.master.toLowerCase()}:${open.id}`, { count: log.args.count, price: log.args.price });
    }
  }
  return results;
}

export async function listSales(): Promise<SaleSummary[]> {
  const instance = getStreamInstance();
  const client = getStreamClient();
  const logs = await scanLogs({ address: instance.addresses.englishAuction, event: SALE_STARTED });
  const first = new Map<bigint, (typeof logs)[number]>();
  const last = new Map<bigint, (typeof logs)[number]>();
  for (const log of logs) {
    const saleId = log.args.saleId;
    if (!first.has(saleId)) first.set(saleId, log);
    last.set(saleId, log);
  }
  const saleIds = [...first.keys()];
  const editions = await editionResults();
  const auctions = await Promise.all(
    saleIds.map((saleId) =>
      client.readContract({
        address: instance.addresses.englishAuction,
        abi: englishAuctionAbi,
        functionName: "auction",
        args: [saleId],
      })
    )
  );
  return saleIds.map((saleId, index) => {
    const start = first.get(saleId)!;
    const auction = auctions[index]!;
    return {
      saleId,
      token: start.args.token,
      tokenId: start.args.tokenId,
      curated: sameAddress(start.args.token, instance.addresses.stream),
      state: auction.state,
      endTime: auction.endTime,
      bid: auction.bid,
      bidder: auction.bidder,
      firstStartTx: start.transactionHash,
      startedAt: last.get(saleId)?.args.startTime ?? start.args.startTime,
      edition: editions.get(`${start.args.token.toLowerCase()}:${start.args.tokenId}`) ?? null,
    };
  });
}

interface WorkMeta {
  readonly name: string | null;
  readonly description: string | null;
  readonly image: string | null;
  /**
   * The artist's name as the record gives it (its "Artist" attribute), when the
   * artist typed one; null when the record names only a shortened address. Text
   * the artist chose, not verified: shown beside the account's address.
   */
  readonly artistName: string | null;
  readonly artistId: bigint;
  /** The artist account's root wallet (see readArtistWallet). */
  readonly artistWallet: Address;
  readonly kind: number;
  readonly owner: Address | null;
}

function parseWorkUri(uri: string): Record<string, unknown> | null {
  const prefix = "data:application/json;utf8,";
  if (!uri.startsWith(prefix)) return null;
  const body = uri
    .slice(prefix.length)
    .replace(/%2[35]/g, (match) => (match === "%23" ? "#" : "%"));
  try {
    return JSON.parse(body) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function stringField(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function recordArtistName(json: Record<string, unknown>): string | null {
  const attributes = Array.isArray(json["attributes"]) ? (json["attributes"] as unknown[]) : [];
  const entry = attributes.find(
    (item): item is { trait_type: string; value: unknown } =>
      typeof item === "object" && item !== null && (item as { trait_type?: unknown }).trait_type === "Artist"
  );
  const name = stringField(entry?.value)?.trim() ?? null;
  // The pages write a shortened address when the artist gives no name.
  if (!name || /^0x[0-9a-f]{4}(…|\.\.\.)[0-9a-f]{4}$/i.test(name)) return null;
  return name.slice(0, 80);
}

/** A work's facts, metadata and owner. Missing metadata comes back as nulls. */
export async function readWorkMeta(token: Address, tokenId: bigint): Promise<WorkMeta> {
  const client = getStreamClient();
  const [work, uri, owner] = await Promise.all([
    client.readContract({ address: token, abi: streamAbi, functionName: "workOf", args: [tokenId] }),
    client
      .readContract({ address: token, abi: streamAbi, functionName: "tokenURI", args: [tokenId] })
      .catch(() => null),
    client
      .readContract({ address: token, abi: streamAbi, functionName: "ownerOf", args: [tokenId] })
      .catch(() => null),
  ]);
  const json = uri ? parseWorkUri(uri) : null;
  const image = stringField(json?.["image"]);
  // Without a record the renderer answers placeholder text, flagged by record_status.
  const hasRecord = json !== null && json["record_status"] === undefined;
  return {
    name: stringField(json?.["name"]),
    description: hasRecord ? stringField(json["description"]) : null,
    // On-chain art only: an outside image URL would let a work track its viewers.
    image: image?.startsWith("data:image/") ? image : null,
    artistName: hasRecord ? recordArtistName(json) : null,
    artistId: BigInt(work.artistId),
    artistWallet: await readArtistWallet(BigInt(work.artistId)),
    kind: work.kind,
    owner,
  };
}

/**
 * The wallet to show for an artist ID: the root wallet of that account in
 * Accounts. A new account's ID is its address as a number, but an account keeps
 * its ID when its root wallet changes, so the root is read, not derived. Falls
 * back to the ID as an address only if the account cannot be read.
 */
async function readArtistWallet(artistId: bigint): Promise<Address> {
  const fallback = getAddress(`0x${artistId.toString(16).padStart(40, "0")}`);
  const account = await getStreamClient()
    .readContract({ address: getStreamInstance().addresses.accounts, abi: accountsAbi, functionName: "artist", args: [artistId] })
    .catch(() => null);
  const root = account?.[0].root;
  return root && !isZeroAddress(root) ? root : fallback;
}

/**
 * The item and media a work was minted from, read from its first start
 * transaction. A transaction that started several sales at once (a package of
 * several works sent as one batch) holds several items: `work` picks the one
 * whose hash the token stores.
 */
export async function readStartItem(
  startTx: Hex,
  curated: boolean,
  work?: { readonly token: Address; readonly tokenId: bigint }
): Promise<StartedWork | null> {
  // The hash comes from a log, so the transaction exists: a provider that answers "not found" (or
  // EIP-4444 error code 4444) has pruned it. Asked up to three more times, after 0.4 s, 0.8 s and
  // 1.2 s, then a HistoryUnavailableError, never "no item".
  for (let attempt = 0; ; attempt++) {
    try {
      const tx = await getStreamClient().getTransaction({ hash: startTx });
      const starts = startsFromCalldata(tx.input, curated);
      if (starts.length <= 1 || !work) return starts[0] ?? null;
      const stored = await getStreamClient().readContract({ address: work.token, abi: streamAbi, functionName: "itemHashOf", args: [work.tokenId] });
      return starts.find((start) => itemHashOf(start.item) === stored) ?? null;
    } catch (error) {
      const pruned = error instanceof TransactionNotFoundError || isPrunedHistory(error);
      if (!pruned) throw error;
      if (attempt >= PRUNED_RETRIES) {
        noteHistoryUnavailable();
        throw new HistoryUnavailableError(null, null, { cause: error });
      }
      await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
    }
  }
}

export interface OneOfOneBid {
  readonly bidder: Address;
  readonly amount: bigint;
  readonly endTime: bigint;
  readonly blockNumber: bigint;
  readonly transactionHash: Hex;
}

export interface OneOfOneSettlement {
  readonly buyer: Address;
  readonly price: bigint;
  readonly transactionHash: Hex;
}

export interface OneOfOneDetail {
  readonly saleId: bigint;
  readonly auction: {
    readonly token: Address;
    readonly tokenId: bigint;
    readonly seller: Address;
    readonly feeShare: bigint;
    readonly bidder: Address;
    readonly recipient: Address;
    readonly bid: bigint;
    readonly endTime: bigint;
    readonly pausedAt: bigint;
    readonly state: number;
  };
  readonly restartedAt: bigint;
  readonly minimumBid: bigint | null;
  readonly pendingDelivery: Address;
  readonly refusableAt: bigint;
  readonly duration: number;
  readonly extensionWindow: number;
  readonly restartDelay: number;
  readonly contractPaused: boolean;
  readonly bids: readonly OneOfOneBid[];
  readonly settlement: OneOfOneSettlement | null;
  readonly firstStartTx: Hex | null;
  /** How the latest run ended without a buyer, from its events: a refused settlement or a rescued sale; else null. */
  readonly closedHow: "refused" | "rescued" | null;
}

export async function readOneOfOne(token: Address, tokenId: bigint): Promise<OneOfOneDetail> {
  const instance = getStreamInstance();
  const client = getStreamClient();
  const address = instance.addresses.englishAuction;
  const saleId = saleIdOf(token, tokenId);
  const read = <T>(functionName: string, args: readonly unknown[] = []): Promise<T> =>
    client.readContract({
      address,
      abi: englishAuctionAbi,
      functionName: functionName as never,
      args: args as never,
    }) as Promise<T>;
  const [auction, clock, minimumBid, pendingDelivery, refusableAt, config, paused, restartDelay] =
    await Promise.all([
      read<OneOfOneDetail["auction"]>("auction", [saleId]),
      read<readonly [number, bigint, bigint, bigint]>("auctionClock", [saleId]),
      read<bigint>("minimumBid", [saleId]).catch(() => null),
      read<Address>("pendingDelivery", [saleId]),
      read<bigint>("refusableAt", [saleId]).catch(() => 0n),
      read<{ duration: number; extensionWindow: number }>("config"),
      read<boolean>("paused"),
      read<bigint>("RESTART_DELAY"),
    ]);
  const [bidLogs, settleLogs, startLogs, refusedLogs, rescuedLogs] = await Promise.all([
    scanLogs({ address, event: ONE_BID_PLACED, args: { saleId } }),
    scanLogs({ address, event: SALE_SETTLED, args: { saleId } }),
    scanLogs({ address, event: SALE_STARTED, args: { saleId } }),
    scanLogs({ address, event: SETTLEMENT_REFUSED, args: { saleId } }),
    scanLogs({ address, event: RESCUED_SALE_CLOSED, args: { saleId } }),
  ]);
  const lastSettle = settleLogs.at(-1);
  // Bids of the latest run only: a restart starts a fresh sale under the same ID.
  const inRun = auctionRunFilter(startLogs, clock[3]);
  return {
    saleId,
    auction,
    restartedAt: clock[3],
    minimumBid,
    pendingDelivery,
    refusableAt,
    duration: config.duration,
    extensionWindow: config.extensionWindow,
    restartDelay: Number(restartDelay),
    contractPaused: paused,
    bids: bidLogs
      .filter(inRun)
      .map((log) => ({
        bidder: log.args.bidder,
        amount: log.args.amount,
        endTime: log.args.endTime,
        blockNumber: log.blockNumber,
        transactionHash: log.transactionHash,
      }))
      .reverse(),
    settlement:
      lastSettle && inRun(lastSettle)
        ? {
            buyer: lastSettle.args.buyer,
            price: lastSettle.args.price,
            transactionHash: lastSettle.transactionHash,
          }
        : null,
    firstStartTx: startLogs[0]?.transactionHash ?? null,
    closedHow: closedHow(refusedLogs, rescuedLogs, inRun),
  };
}

interface EventPosition {
  readonly blockNumber: bigint;
  readonly logIndex: number;
  readonly blockHash: Hex;
}

interface StartEvent extends EventPosition {
  readonly args: { readonly startTime: bigint };
}

/** A restart reuses the sale ID. Settlement and restart can share a block. */
export function auctionRunFilter(
  starts: readonly StartEvent[],
  restartedAt: bigint
): (event: EventPosition) => boolean {
  const start = starts.at(-1);
  // The log scan can lag the current auction clock. Wait for the matching
  // restart before attributing any bids or a result to this run.
  if (restartedAt !== 0n && start?.args.startTime !== restartedAt) {
    return () => false;
  }
  if (restartedAt === 0n && starts.length > 1) return () => false;
  if (!start) return () => true;
  return (event) =>
    event.blockNumber > start.blockNumber ||
    (event.blockNumber === start.blockNumber &&
      event.blockHash === start.blockHash &&
      event.logIndex > start.logIndex);
}

/** How a sale that ended without a buyer closed, counting only events since its latest start. */
export function closedHow(
  refused: readonly EventPosition[],
  rescued: readonly EventPosition[],
  inRun: (event: EventPosition) => boolean
): "refused" | "rescued" | null {
  if (rescued.some(inRun)) return "rescued";
  if (refused.some(inRun)) return "refused";
  return null;
}

/** The editions contract that partners a 1/1 contract, or null. */
async function editionsTokenFor(token: Address): Promise<Address | null> {
  const instance = getStreamInstance();
  if (sameAddress(token, instance.addresses.stream)) return instance.addresses.streamEditions;
  const listing = await getStreamClient().readContract({
    address: instance.addresses.independentRegistry,
    abi: independentRegistryAbi,
    functionName: "listingOf",
    args: [token],
  });
  return isZeroAddress(listing.partner) ? null : listing.partner;
}

export interface EditionBidRow {
  readonly bidId: bigint;
  readonly bidder: Address;
  readonly step: number;
  readonly quantity: number;
  /** Deleted once claimed. */
  readonly claimed: boolean;
  readonly unitsWon: bigint | null;
  readonly refund: bigint | null;
}

const NOT_OPENED: EditionDetail["sale"] = {
  status: 0,
  maxCount: 0,
  terms: { basePrice: 0n, marginShare: 0, softWindow: 0 },
  feeShare: 0,
  bidCount: 0,
  liveUnits: 0,
};

export interface EditionDetail {
  readonly auctionAddress: Address;
  readonly editionsToken: Address;
  readonly saleId: bigint;
  readonly sale: {
    readonly status: number;
    readonly maxCount: number;
    readonly terms: {
      readonly basePrice: bigint;
      readonly marginShare: number;
      readonly softWindow: number;
    };
    readonly feeShare: number;
    readonly bidCount: number;
    readonly liveUnits: number;
  };
  readonly endTimes: {
    readonly oneOfOneEnd: bigint;
    readonly closeAt: bigint;
    readonly softEnd: bigint;
    readonly endTime: bigint;
    /** The latest the sale can close, however late bids come. */
    readonly backstop: bigint;
    readonly oneOfOneState: number;
    readonly biddingOpen: boolean;
  };
  readonly clearing: {
    readonly count: bigint;
    readonly step: bigint;
    readonly price: bigint;
    readonly revenue: bigint;
    readonly networkFee: bigint;
    readonly rationed: boolean;
  } | null;
  readonly prices: readonly bigint[];
  readonly unitsByStep: readonly bigint[];
  readonly lowStep: number;
  readonly abandonable: boolean;
  readonly contractPaused: boolean;
  readonly bids: readonly EditionBidRow[];
  /** The creator's original cap: `AuctionOpened.maxCount` when the sale opened (0 = no cap). */
  readonly openedCap: number | null;
  /** Copies minted so far, from the editions token's transfer events (mints from the zero address). */
  readonly minted: bigint;
  /**
   * The maximum the supply was sealed at (`EditionSupplySealed`), or null until
   * sealed. It is a maximum, not the number minted: copies can still be minted up to it.
   */
  readonly sealedMaximum: number | null;
}

const EDITION_SUPPLY_SEALED = getAbiItem({ abi: streamEditionsAbi, name: "EditionSupplySealed" });
const EDITIONS_TRANSFER_SINGLE = getAbiItem({ abi: streamEditionsAbi, name: "TransferSingle" });
const EDITIONS_TRANSFER_BATCH = getAbiItem({ abi: streamEditionsAbi, name: "TransferBatch" });

/** Copies of one edition minted so far, and the maximum its supply was sealed at (null until sealed). */
async function readEditionSupply(editionsToken: Address, tokenId: bigint): Promise<{ minted: bigint; sealedMaximum: number | null }> {
  const [singles, batches, sealed] = await Promise.all([
    scanLogs({ address: editionsToken, event: EDITIONS_TRANSFER_SINGLE }),
    scanLogs({ address: editionsToken, event: EDITIONS_TRANSFER_BATCH }),
    scanLogs({ address: editionsToken, event: EDITION_SUPPLY_SEALED, args: { editionId: tokenId } }),
  ]);
  let minted = 0n;
  for (const log of singles) {
    if (log.args.id === tokenId && isZeroAddress(log.args.from)) minted += log.args.value;
  }
  for (const log of batches) {
    if (!isZeroAddress(log.args.from)) continue;
    log.args.ids.forEach((id, index) => {
      if (id === tokenId) minted += log.args.values[index] ?? 0n;
    });
  }
  const last = sealed.at(-1);
  return { minted, sealedMaximum: last ? Number(last.args.supply) : null };
}

/**
 * Whether an edition sale was opened. The lens reverts with UnknownAuction for
 * a sale that does not exist instead of answering status NONE.
 */
export async function editionSaleExists(address: Address, saleId: bigint): Promise<boolean> {
  const sale = await getStreamClient()
    .readContract({ address, abi: editionAuctionAbi, functionName: "auction", args: [saleId] })
    .catch((error: unknown) => {
      if (error instanceof BaseError && error.walk((cause) => cause instanceof ContractFunctionRevertedError)) {
        return null;
      }
      throw error;
    });
  return sale !== null && sale.status !== 0;
}

export async function readEdition(
  oneOfOneToken: Address,
  tokenId: bigint
): Promise<EditionDetail | null> {
  const instance = getStreamInstance();
  const client = getStreamClient();
  const editionsToken = await editionsTokenFor(oneOfOneToken);
  if (!editionsToken) return null;
  const curated = sameAddress(oneOfOneToken, instance.addresses.stream);
  const address = curated
    ? instance.addresses.editionAuction
    : instance.addresses.independentEditionAuction;
  const saleId = saleIdOf(editionsToken, tokenId);
  const read = <T>(functionName: string, args: readonly unknown[] = [saleId]): Promise<T> =>
    client.readContract({
      address,
      abi: editionAuctionAbi,
      functionName: functionName as never,
      args: args as never,
    }) as Promise<T>;
  const sale = await read<EditionDetail["sale"]>("auction").catch((error: unknown) => {
    // Not opened yet: the lens reverts with UnknownAuction.
    if (error instanceof BaseError && error.walk((cause) => cause instanceof ContractFunctionRevertedError)) {
      return NOT_OPENED;
    }
    throw error;
  });
  const base = {
    auctionAddress: address,
    editionsToken,
    saleId,
  };
  if (sale.status === 0) {
    return {
      ...base,
      sale,
      endTimes: {
        oneOfOneEnd: 0n,
        closeAt: 0n,
        softEnd: 0n,
        backstop: 0n,
        endTime: 0n,
        oneOfOneState: 0,
        biddingOpen: false,
      },
      clearing: null,
      prices: [],
      unitsByStep: [],
      lowStep: 0,
      abandonable: false,
      contractPaused: await read<boolean>("paused", []),
      bids: [],
      openedCap: null,
      minted: 0n,
      sealedMaximum: null,
    };
  }
  const [endTimes, clearing, prices, totals, abandonable, paused, placed, raised, claimed, opened, supply] =
    await Promise.all([
      read<EditionDetail["endTimes"]>("endTimes"),
      read<NonNullable<EditionDetail["clearing"]>>("clearing").catch(() => null),
      read<readonly bigint[]>("ladder"),
      read<readonly [bigint, readonly bigint[]]>("stepTotals"),
      read<readonly [boolean, bigint]>("abandonable"),
      read<boolean>("paused", []),
      scanLogs({ address, event: EDITION_BID_PLACED, args: { saleId } }),
      scanLogs({ address, event: EDITION_BID_RAISED, args: { saleId } }),
      scanLogs({ address, event: EDITION_BID_CLAIMED, args: { saleId } }),
      scanLogs({ address, event: AUCTION_OPENED, args: { saleId } }),
      readEditionSupply(editionsToken, tokenId),
    ]);
  const stepOf = new Map<bigint, number>();
  const rows = new Map<bigint, { bidder: Address; step: number; quantity: number }>();
  for (const log of placed) {
    rows.set(log.args.bidId, {
      bidder: log.args.bidder,
      step: Number(log.args.step),
      quantity: Number(log.args.quantity),
    });
  }
  for (const log of raised) stepOf.set(log.args.bidId, Number(log.args.toStep));
  const claims = new Map(claimed.map((log) => [log.args.bidId, log.args]));
  const bids: EditionBidRow[] = [...rows.entries()].map(([bidId, row]) => {
    const claim = claims.get(bidId);
    return {
      bidId,
      bidder: row.bidder,
      step: stepOf.get(bidId) ?? row.step,
      quantity: row.quantity,
      claimed: !!claim,
      unitsWon: claim ? claim.unitsWon : null,
      refund: claim ? claim.refund : null,
    };
  });
  return {
    ...base,
    sale,
    endTimes,
    clearing,
    prices,
    lowStep: Number(totals[0]),
    unitsByStep: totals[1],
    abandonable: abandonable[0],
    contractPaused: paused,
    bids,
    openedCap: opened[0] ? Number(opened[0].args.maxCount) : null,
    minted: supply.minted,
    sealedMaximum: supply.sealedMaximum,
  };
}

/** What a bid would win if placed now, from `quote(saleId, step, quantity)`. */
export function quoteEditionBid(
  address: Address,
  saleId: bigint,
  step: number,
  quantity: number
) {
  return getStreamClient().readContract({
    address,
    abi: editionAuctionAbi,
    functionName: "quote",
    args: [saleId, BigInt(step), BigInt(quantity)],
  });
}

/** ETH the viewer can withdraw now from each auction (the SDK's `readClaimable`). */
export async function readClaimable(viewer: Address) {
  const claimable = await sdkReadClaimable(getStreamClient(), getStreamInstance().sdk, viewer);
  return {
    english: claimable.englishAuction,
    edition: claimable.editionAuction,
    independentEdition: claimable.independentEditionAuction,
  };
}

/**
 * A work's picture as a data URL: the metadata's image when the renderer
 * inlines it, else the primary file read straight from the content store,
 * else, for art kept on IPFS, the file read through 6529's gateways and
 * checked against the work's recorded hash.
 */
export async function readWorkArt(args: {
  readonly token: Address;
  readonly tokenId: bigint;
  readonly meta: WorkMeta;
  readonly firstStartTx: Hex | null;
  readonly curated: boolean;
  /**
   * The largest art read from IPFS. Left out: one IPFS block (262,144 bytes), the bound of art
   * read from the chain, which is what a server reads and serves. A browser passes more.
   */
  readonly ipfsMaxBytes?: number | undefined;
  /**
   * For a page that shows the art large: read the art itself even when the renderer inlines a
   * picture, which for art kept off chain is the work's small preview.
   */
  readonly full?: boolean | undefined;
}): Promise<string | null> {
  const inlined = args.meta.image;
  if (inlined && !args.full) return inlined;
  const instance = getStreamInstance();
  const client = getStreamClient();
  // The work record holds the media list once it is open; before that, the start transaction does.
  // A failed read throws (the query retries it) rather than answering "no art": the home page
  // files a work with no art under "Test tokens".
  const facts = await client.readContract({
    address: instance.addresses.workFacts,
    abi: workFactsAbi,
    functionName: "factsOf",
    args: [args.token, args.tokenId],
  });
  let primary = facts.opened ? facts.media[0] : undefined;
  if (!primary && args.firstStartTx) {
    const started = await readStartItem(args.firstStartTx, args.curated, { token: args.token, tokenId: args.tokenId });
    primary = started?.media[0];
  }
  // Once a work is marked complete on chain, the picture the renderer inlines is the art itself.
  if (!primary || (inlined && facts.onChainComplete)) return inlined;
  // Shown only if the bytes hash to what the store recorded, and that hash is this token's
  // content on its own contract (a content hash mints once), so no other file can stand in.
  const file = await readVerifiedFile({ fileId: primary.fileId, maxBytes: 262_144n, throwOnReadError: true });
  if (file) {
    if (!file.mimeType.startsWith("image/")) return inlined;
    const ownToken = await client.readContract({
      address: args.token,
      abi: streamAbi,
      functionName: "tokenOfContent",
      args: [sha256(file.bytes)],
    });
    return ownToken === args.tokenId ? mediaDataUrl(file.bytes, file.mimeType) : inlined;
  }
  // Not all on chain: the copy on IPFS, if the work has one. Failing that, the inlined preview.
  const onIpfs = await readIpfsWorkArt(args.token, args.tokenId, args.ipfsMaxBytes ?? IPFS_BLOCK_BYTES, primary.fileId);
  return onIpfs ?? inlined;
}
