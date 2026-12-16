import {
  editionAuctionAbi,
  englishAuctionAbi,
  independentDeployerAbi,
  independentRegistryAbi,
  streamAbi,
  streamEditionsAbi,
} from "./abis";
import { getAbiItem, type Address, type Hash } from "viem";

import { artistIdFor } from "./accounts";
import { getStreamClient, getStreamLogClient } from "./clientSource";
import { getStreamInstance } from "./instances";
import {
  AUCTION_OPENED,
  EDITION_BID_CLAIMED,
  EDITION_BID_PLACED,
  EDITION_BID_RAISED,
  listSales,
  ONE_BID_PLACED,
  scanLogs,
  type SaleSummary,
} from "./reads";
import { isZeroAddress, sameAddress } from "./state";

const WORK_MINTED = getAbiItem({ abi: streamAbi, name: "WorkMinted" });

/** Curated 6529 Stream works whose lead artist is this artist ID. */
async function readMyCuratedTokenIds(artistId: bigint): Promise<Set<bigint>> {
  const logs = await scanLogs({ address: getStreamInstance().addresses.stream, event: WORK_MINTED, args: { artistId } });
  return new Set(logs.map((log) => log.args.tokenId));
}

const DEPLOYED = getAbiItem({ abi: independentDeployerAbi, name: "Deployed" });

export interface IndependentContract {
  readonly token: Address;
  readonly editions: boolean;
  readonly name: string;
  /** IndependentStreamRegistry listing status (IIndependentStreamRegistry.Status): 0 none, 1 active, 2 delisted. */
  readonly status: number;
  /** For a 1/1 contract, its listed editions partner; for editions, its 1/1 contract. */
  readonly partner: Address | null;
}

/**
 * The Independent Stream contracts a wallet deployed, with their listing.
 * Each token's own reads (name, stream) go through the unbatched client: the
 * relay refuses a token register would not list, and inside a multicall batch
 * that refusal would fail every read sharing the batch, this page's other
 * reads included. Unbatched, a refused token only loses its name or partner.
 */
export async function readMyCollections(viewer: Address): Promise<IndependentContract[]> {
  const instance = getStreamInstance();
  const client = getStreamClient();
  const tokenClient = getStreamLogClient();
  const [one, editions] = await Promise.all([
    scanLogs({ address: instance.addresses.independent721Deployer, event: DEPLOYED, args: { caller: viewer } }),
    scanLogs({ address: instance.addresses.independentEditionsDeployer, event: DEPLOYED, args: { caller: viewer } }),
  ]);
  const all = [
    ...one.map((log) => ({ token: log.args.token, editions: false })),
    ...editions.map((log) => ({ token: log.args.token, editions: true })),
  ];
  return Promise.all(
    all.map(async (entry) => {
      const [listing, name] = await Promise.all([
        client.readContract({
          address: instance.addresses.independentRegistry,
          abi: independentRegistryAbi,
          functionName: "listingOf",
          args: [entry.token],
        }),
        tokenClient
          .readContract({ address: entry.token, abi: streamAbi, functionName: "name" })
          .catch(() => ""),
      ]);
      let partner: Address | null = isZeroAddress(listing.partner) ? null : listing.partner;
      if (entry.editions && !partner) {
        partner = await tokenClient
          .readContract({ address: entry.token, abi: streamEditionsAbi, functionName: "stream" })
          .catch(() => null);
      }
      return { ...entry, name, status: listing.status, partner };
    })
  );
}


export interface MyOneOfOneBid {
  readonly saleId: bigint;
  readonly token: Address;
  readonly tokenId: bigint;
  readonly highest: bigint;
  readonly state: number;
  readonly leading: boolean;
  readonly endTime: bigint;
}

export interface MyEditionBid {
  readonly master: Address;
  readonly tokenId: bigint;
  readonly auction: Address;
  readonly saleId: bigint;
  readonly bidId: bigint;
  readonly quantity: number;
  /** The bid's price for each unit now, after any raise. */
  readonly priceEach: bigint;
  /** What the bid gets: from the claim when claimed, else the contract's live or final answer. */
  readonly unitsWon: bigint | null;
  readonly refund: bigint | null;
  /** The sale is settled (or void), so the bid can be claimed. */
  readonly final: boolean;
  readonly claimed: boolean;
  readonly claimHash: Hash | null;
}

interface MyActivity {
  readonly oneOfOneBids: readonly MyOneOfOneBid[];
  /** ETH from outbid 1/1 bids waiting to be withdrawn. */
  readonly oneOfOneCredit: bigint;
  readonly editionBids: readonly MyEditionBid[];
  readonly works: readonly SaleSummary[];
}

async function readEditionBids(viewer: Address): Promise<MyEditionBid[]> {
  const instance = getStreamInstance();
  const client = getStreamClient();
  const bids: MyEditionBid[] = [];
  for (const auction of [instance.addresses.editionAuction, instance.addresses.independentEditionAuction]) {
    const [placed, raised, opened, claimed] = await Promise.all([
      scanLogs({ address: auction, event: EDITION_BID_PLACED, args: { bidder: viewer } }),
      scanLogs({ address: auction, event: EDITION_BID_RAISED, args: { bidder: viewer } }),
      scanLogs({ address: auction, event: AUCTION_OPENED }),
      scanLogs({ address: auction, event: EDITION_BID_CLAIMED, args: { bidder: viewer } }),
    ]);
    const openedBySale = new Map(opened.map((log) => [log.args.saleId, log.args]));
    const claims = new Map(claimed.map((log) => [`${log.args.saleId}:${log.args.bidId}`, log]));
    const steps = new Map(placed.map((log) => [`${log.args.saleId}:${log.args.bidId}`, log.args.step]));
    for (const log of raised) steps.set(`${log.args.saleId}:${log.args.bidId}`, log.args.toStep);
    const rows = await Promise.all(
      placed.map(async (log) => {
        const open = openedBySale.get(log.args.saleId);
        if (!open) return null;
        const key = `${log.args.saleId}:${log.args.bidId}`;
        const claimLog = claims.get(key);
        const claim = claimLog?.args;
        const [priceEach, sale, outcome] = await Promise.all([
          client.readContract({
            address: auction,
            abi: editionAuctionAbi,
            functionName: "stepPrice",
            args: [log.args.saleId, steps.get(key) ?? log.args.step],
          }),
          client.readContract({ address: auction, abi: editionAuctionAbi, functionName: "auction", args: [log.args.saleId] }),
          claim
            ? Promise.resolve(null)
            : client
                .readContract({
                  address: auction,
                  abi: editionAuctionAbi,
                  functionName: "bidOutcome",
                  args: [log.args.saleId, log.args.bidId],
                })
                .catch(() => null),
        ]);
        return {
          master: open.master,
          tokenId: open.id,
          auction,
          saleId: log.args.saleId,
          bidId: log.args.bidId,
          quantity: Number(log.args.quantity),
          priceEach,
          unitsWon: claim ? claim.unitsWon : (outcome?.unitsWon ?? null),
          refund: claim ? claim.refund : (outcome?.refund ?? null),
          final: sale.status >= 4,
          claimed: !!claim,
          claimHash: claimLog?.transactionHash ?? null,
        };
      })
    );
    bids.push(...rows.filter((row): row is MyEditionBid => row !== null));
  }
  return bids;
}

/** A wallet's own Stream activity: its bids, works and proceeds. */
export async function readMyActivity(viewer: Address): Promise<MyActivity> {
  const instance = getStreamInstance();
  const client = getStreamClient();
  const sales = await listSales();
  const bySale = new Map(sales.map((sale) => [sale.saleId, sale]));

  const myBids = await scanLogs({
    address: instance.addresses.englishAuction,
    event: ONE_BID_PLACED,
    args: { bidder: viewer },
  });
  const highest = new Map<bigint, bigint>();
  for (const log of myBids) {
    const previous = highest.get(log.args.saleId) ?? 0n;
    if (log.args.amount > previous) highest.set(log.args.saleId, log.args.amount);
  }
  const oneOfOneBids = [...highest.entries()].flatMap(([saleId, amount]) => {
    const sale = bySale.get(saleId);
    if (!sale) return [];
    return [
      {
        saleId,
        token: sale.token,
        tokenId: sale.tokenId,
        highest: amount,
        state: sale.state,
        leading: sameAddress(sale.bidder, viewer),
        endTime: sale.endTime,
      },
    ];
  });
  const [oneOfOneCredit, editionBids, collections, curatedWorks] = await Promise.all([
    client.readContract({
      address: instance.addresses.englishAuction,
      abi: englishAuctionAbi,
      functionName: "claimable",
      args: [viewer],
    }),
    readEditionBids(viewer),
    readMyCollections(viewer),
    artistIdFor(viewer).then(async (artistId) => ({ artistId, tokens: await readMyCuratedTokenIds(artistId) })),
  ]);

  const myTokens = collections.filter((c) => !c.editions).map((c) => c.token);
  const works = sales.filter(
    (sale) =>
      myTokens.some((token) => sameAddress(token, sale.token)) ||
      (sale.curated && curatedWorks.tokens.has(sale.tokenId))
  );
  return { oneOfOneBids, oneOfOneCredit, editionBids, works };
}
