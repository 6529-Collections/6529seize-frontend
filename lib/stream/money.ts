import { BaseError, ContractFunctionRevertedError, getAbiItem, isAddressEqual, zeroAddress, type Address } from "viem";

import { accountsAbi, revenueEscrowAbi, splitLedgerAbi, streamAbi, streamEditionsAbi } from "./abis";
import { getStreamClient } from "./client";
import { HistoryUnavailableError, unlessHistory } from "./history";
import { getStreamInstance } from "./instances";
import { CURRENCY_ETH, itemHashOf, ZERO_HASH, type PackageItem } from "./item";
import { listSales, readStartItem, scanLogs } from "./reads";

/**
 * Money reads for a work and a wallet, in the shape and with the names of the
 * 6529 Stream SDK (`readRoyalty`, `readSplit`, `readRoyaltyVault`, `readEscrow`
 * in 6529-stream-sdk `src/reads/`). The site does not install the SDK, so this
 * file copies those reads; with the SDK installed, each becomes a re-export
 * with the site's client and instance passed in.
 */

/** Shares are out of 100,000. */
const DENOMINATOR = 100_000;

type Payee = PackageItem["payees"][number];

/**
 * One payee of a split wallet, with what it can take out now. Same names and
 * meaning as the SDK's `SplitPayee`.
 */
export interface SplitPayee {
  readonly index: number;
  /** "artist": named by an artist ID, paid at that account's payout address; "address": one fixed address. */
  readonly kind: "artist" | "address";
  /** The artist ID for an "artist" payee; zero for an "address" payee. */
  readonly artistId: bigint;
  /** The fixed address of an "address" payee; null for an "artist" payee (the item holds the zero address there). */
  readonly account: Address | null;
  /** The payee exactly as the item lists it, for building release calls; never for display. */
  readonly listed: Payee;
  readonly share: number;
  readonly percent: number;
  /** Where the money goes now: the payout address (null if the account does not exist yet) or the fixed address. */
  readonly paidTo: Address | null;
  /**
   * Why an "artist" payee is paid to nobody right now, or null: "changing" while the
   * account has a change waiting that moves its payout address (Accounts.payoutAddress
   * answers zero until it is applied or cancelled), "frozen" while the account is frozen.
   * Its share stays in the vault while the payee is paused.
   */
  readonly paused: "changing" | "frozen" | null;
  /** For a paused payee, the payout address on record (paid again once the pause ends). */
  readonly heldFor: Address | null;
  /** Who can send the plain release: only the payout address, or anyone (an "address" payee). */
  readonly releasableBy: "payoutAddress" | "anyone";
  /** ETH this payee can release now. */
  readonly releasable: bigint;
  /** ETH this payee has released so far. */
  readonly released: bigint;
}

/**
 * Whether `viewer` can send the plain release for this payee: for an "artist"
 * payee only the wallet that is its payout address (the artist's other wallets
 * need a signed authorization); for an "address" payee anyone, and the money
 * still goes only to that address.
 */
export function canRelease(payee: Pick<SplitPayee, "releasableBy" | "paidTo">, viewer: Address | null | undefined): boolean {
  if (!viewer || !payee.paidTo) return false;
  return payee.releasableBy === "anyone" || isAddressEqual(viewer, payee.paidTo);
}

export interface Split {
  /** The vault's address. ETH sent to it is held even before its wallet contract exists. */
  readonly wallet: Address;
  readonly payees: readonly SplitPayee[];
}

/** Who a payee is paid to now: the artist account's payout address (null if none yet), or its fixed address. */
export async function payoutOf(payee: Payee): Promise<Address | null> {
  if (payee.artistId === 0n) return payee.account;
  return getStreamClient()
    .readContract({
      address: getStreamInstance().addresses.accounts,
      abi: accountsAbi,
      functionName: "payoutAddress",
      args: [payee.artistId],
    })
    .then((address) => (isAddressEqual(address, zeroAddress) ? null : address))
    .catch(() => null);
}

/**
 * The vault of a payee list: its address, and what each payee has released and
 * can release now. SplitLedger `walletFor`, `releasable`, `released` (salt zero,
 * as the terms module derives a work's seller vault).
 */
export async function readSplit(payees: readonly Payee[]): Promise<Split> {
  const client = getStreamClient();
  const ledger = { address: getStreamInstance().addresses.splitLedger, abi: splitLedgerAbi } as const;
  const wallet = await client.readContract({ ...ledger, functionName: "walletFor", args: [payees, ZERO_HASH] });
  const rows = await Promise.all(
    payees.map(async (payee, index): Promise<SplitPayee> => {
      const [releasable, released, { paidTo, paused, heldFor }] = await Promise.all([
        client.readContract({ ...ledger, functionName: "releasable", args: [payees, ZERO_HASH, zeroAddress, BigInt(index)] }),
        client.readContract({ ...ledger, functionName: "released", args: [wallet, zeroAddress, BigInt(index)] }),
        payeeNow(payee),
      ]);
      const artist = payee.artistId !== 0n;
      return {
        paused,
        heldFor,
        index,
        kind: artist ? "artist" : "address",
        artistId: payee.artistId,
        account: artist ? null : payee.account,
        listed: payee,
        paidTo,
        releasableBy: artist ? "payoutAddress" : "anyone",
        share: payee.share,
        percent: (payee.share / DENOMINATOR) * 100,
        releasable,
        released,
      };
    })
  );
  return { wallet, payees: rows };
}

/**
 * Who a payee is paid to now and, when an existing account's payout address
 * answers zero (a change moving it, or a freeze), whose share it is and why it
 * waits. The zero address is never shown as paid to.
 */
export async function payeeNow(payee: Payee): Promise<Pick<SplitPayee, "paidTo" | "paused" | "heldFor">> {
  const paidTo = await payoutOf(payee);
  if (paidTo || payee.artistId === 0n) return { paidTo, paused: null, heldFor: null };
  return { paidTo, ...(await payoutPause(payee.artistId)) };
}

function isRevertError(error: unknown): boolean {
  return error instanceof BaseError && !!error.walk((cause) => cause instanceof ContractFunctionRevertedError);
}

/** Why an existing account's payout address answers zero now: a change moving it, or a freeze. */
async function payoutPause(artistId: bigint): Promise<{ paused: SplitPayee["paused"]; heldFor: Address | null }> {
  const client = getStreamClient();
  const accounts = { address: getStreamInstance().addresses.accounts, abi: accountsAbi } as const;
  // artist() reverts (UnknownArtist) for an ID with no account yet: that payee is not paid yet.
  // A read that fails for another reason throws, so the page retries instead of guessing.
  const artist = await client
    .readContract({ ...accounts, functionName: "artist", args: [artistId] })
    .catch((error: unknown) => (isRevertError(error) ? null : Promise.reject(error)));
  if (!artist) return { paused: null, heldFor: null };
  const [identity, frozenUntil] = artist;
  const [pending, block] = await Promise.all([
    client.readContract({ ...accounts, functionName: "pendingChange", args: [artistId] }),
    client.getBlock({ blockTag: "latest" }),
  ]);
  if (isAddressEqual(identity.root, zeroAddress)) return { paused: null, heldFor: null };
  if (BigInt(frozenUntil) > block.timestamp) return { paused: "frozen", heldFor: identity.payout };
  if (pending.kind !== 0 && !isAddressEqual(pending.next.payout, identity.payout)) return { paused: "changing", heldFor: identity.payout };
  return { paused: null, heldFor: null };
}

/** The ERC-2981 royalty for a sale of `salePrice` (`royaltyInfo`). */
export async function readRoyalty(token: Address, tokenId: bigint, salePrice: bigint): Promise<{ receiver: Address; amount: bigint }> {
  const [receiver, amount] = await getStreamClient().readContract({
    address: token,
    abi: streamAbi,
    functionName: "royaltyInfo",
    args: [tokenId, salePrice],
  });
  return { receiver, amount };
}

const WALLET_CREATED = getAbiItem({ abi: splitLedgerAbi, name: "WalletCreated" });

/**
 * A vault by its address, from the event the ledger emitted when it was
 * created; the payee list must derive the address. Null for a vault nobody has
 * created yet.
 */
async function readVault(wallet: Address): Promise<Split | null> {
  const logs = await scanLogs({ address: getStreamInstance().addresses.splitLedger, event: WALLET_CREATED, args: { wallet } });
  const log = logs[0];
  if (log?.args.salt !== ZERO_HASH) return null;
  const split = await readSplit(log.args.payees);
  return isAddressEqual(split.wallet, wallet) ? split : null;
}

/**
 * Where a work's royalties go. They are not paid to the seller vault: they go to
 * a royalty vault that splits them between the network's fee recipient and the
 * seller vault. Null split when the receiver is the seller vault itself.
 */
export async function readRoyaltyVault(token: Address, tokenId: bigint): Promise<{
  readonly receiver: Address;
  readonly split: Split | null;
  readonly sellerShare: SplitPayee | null;
}> {
  const client = getStreamClient();
  const work = await client.readContract({ address: token, abi: streamAbi, functionName: "workOf", args: [tokenId] });
  const receiver = work.royaltyReceiver;
  if (isAddressEqual(receiver, zeroAddress)) return { receiver, split: null, sellerShare: null };
  // A failed read is an error (the query retries), not "no vault": only a vault never created is null.
  const split = await readVault(receiver);
  let sellerShare: SplitPayee | null = null;
  if (split?.payees.length === 2 && split.payees.every((payee) => payee.artistId === 0n)) {
    for (const payee of split.payees) {
      const isVault = await client.readContract({
        address: getStreamInstance().addresses.splitLedger,
        abi: splitLedgerAbi,
        functionName: "isWallet",
        args: [payee.listed.account],
      });
      if (isVault) sellerShare = payee;
    }
  }
  return { receiver, split: sellerShare ? split : null, sellerShare };
}

/** What the revenue escrow holds for a wallet in ETH: payments that could not be delivered. */
export async function readEscrow(wallet: Address): Promise<{ readonly owed: bigint; readonly expirableNow: bigint } | null> {
  const escrow = getStreamInstance().addresses.revenueEscrow;
  if (!escrow) return null;
  const client = getStreamClient();
  const block = await client.getBlock({ blockTag: "latest" });
  const [owed, expirableNow] = await Promise.all([
    client.readContract({ address: escrow, abi: revenueEscrowAbi, functionName: "owed", args: [wallet, CURRENCY_ETH] }),
    client.readContract({ address: escrow, abi: revenueEscrowAbi, functionName: "expirableAt", args: [wallet, CURRENCY_ETH, block.timestamp] }),
  ]);
  return { owed, expirableNow };
}

const TRANSFER_SINGLE = getAbiItem({ abi: streamEditionsAbi, name: "TransferSingle" });
const TRANSFER_BATCH = getAbiItem({ abi: streamEditionsAbi, name: "TransferBatch" });

/** Editions of a work in circulation and who holds them, from the editions token's transfer events. */
export async function readEditionHolders(editionsToken: Address, tokenId: bigint): Promise<{
  readonly supply: bigint;
  readonly holders: readonly { readonly holder: Address; readonly count: bigint }[];
}> {
  const [singles, batches] = await Promise.all([
    scanLogs({ address: editionsToken, event: TRANSFER_SINGLE }),
    scanLogs({ address: editionsToken, event: TRANSFER_BATCH }),
  ]);
  const moves: { from: Address; to: Address; value: bigint; block: bigint; index: number }[] = [];
  for (const log of singles) {
    if (log.args.id === tokenId) moves.push({ from: log.args.from, to: log.args.to, value: log.args.value, block: log.blockNumber, index: log.logIndex });
  }
  for (const log of batches) {
    log.args.ids.forEach((id, i) => {
      if (id === tokenId) moves.push({ from: log.args.from, to: log.args.to, value: log.args.values[i] ?? 0n, block: log.blockNumber, index: log.logIndex });
    });
  }
  moves.sort((a, b) => {
    if (a.block !== b.block) return a.block < b.block ? -1 : 1;
    return a.index - b.index;
  });
  const balances = new Map<string, { holder: Address; count: bigint }>();
  let supply = 0n;
  const adjust = (holder: Address, delta: bigint) => {
    const key = holder.toLowerCase();
    const entry = balances.get(key) ?? { holder, count: 0n };
    entry.count += delta;
    balances.set(key, entry);
  };
  for (const move of moves) {
    if (isAddressEqual(move.from, zeroAddress)) supply += move.value;
    else adjust(move.from, -move.value);
    if (isAddressEqual(move.to, zeroAddress)) supply -= move.value;
    else adjust(move.to, move.value);
  }
  const holders = [...balances.values()].filter((entry) => entry.count > 0n).sort((a, b) => (a.count > b.count ? -1 : 1));
  return { supply, holders };
}

/** One share the viewer can take out: a vault, the payee index that is the viewer, and the works paying into it. */
interface MyVaultShare {
  readonly vault: Address;
  /** The vault's payee list exactly as listed, for the release call. */
  readonly payees: readonly Payee[];
  readonly index: number;
  readonly percent: number;
  readonly releasable: bigint;
  readonly released: bigint;
  /** Set while the account's payouts are paused (a change waits, or a freeze): nothing can be taken out now. */
  readonly paused: SplitPayee["paused"];
  readonly works: readonly { readonly token: Address; readonly tokenId: bigint }[];
}

/**
 * Every vault share `viewer` can take out itself, across the works on this
 * instance: as an artist payee where `viewer` is the account's payout address,
 * or as an address payee at `viewer`. Payees come from each work's start item,
 * used only when it hashes to the item hash the token stores.
 */
export async function readMyVaultShares(viewer: Address): Promise<MyVaultShare[]> {
  const client = getStreamClient();
  const sales = await listSales();
  const started = await Promise.all(
    sales.map(async (sale) => {
      const [item, work] = await Promise.all([
        readStartItem(sale.firstStartTx, sale.curated).catch(unlessHistory(null)),
        client.readContract({ address: sale.token, abi: streamAbi, functionName: "workOf", args: [sale.tokenId] }).catch(() => null),
      ]);
      if (!item || work?.itemHash !== itemHashOf(item.item)) return null;
      return { sale, payees: item.item.payees };
    })
  );
  const byVault = new Map<string, { payees: readonly Payee[]; works: { token: Address; tokenId: bigint }[] }>();
  for (const entry of started) {
    if (!entry) continue;
    const key = entry.payees.map((payee) => `${payee.artistId}:${payee.account.toLowerCase()}:${payee.share}`).join("|");
    const group = byVault.get(key) ?? { payees: entry.payees, works: [] };
    group.works.push({ token: entry.sale.token, tokenId: entry.sale.tokenId });
    byVault.set(key, group);
  }
  // Settled per vault: one vault that cannot be read does not hide the others.
  const settled = await Promise.allSettled(
    [...byVault.values()].map(async (group) => {
      const split = await readSplit(group.payees);
      return split.payees
        // The wallet paid now, or the one on record while payouts are paused (so the row stays, with why).
        .filter((payee) => {
          const owner = payee.paidTo ?? payee.heldFor;
          return owner !== null && isAddressEqual(owner, viewer);
        })
        .map((payee) => ({
          paused: payee.paused,
          vault: split.wallet,
          payees: group.payees,
          index: payee.index,
          percent: payee.percent,
          releasable: payee.releasable,
          released: payee.released,
          works: group.works,
        }));
    })
  );
  const shares = settled.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
  const failures = settled.flatMap((result) => (result.status === "rejected" ? [result.reason as unknown] : []));
  // A history failure is never a silently missing vault: the page says the provider cannot serve it.
  const history = failures.find((reason) => reason instanceof HistoryUnavailableError);
  if (history) throw history;
  if (shares.length === 0 && failures.length > 0) throw failures[0];
  return shares.flat();
}
