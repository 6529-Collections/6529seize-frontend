import { saleId } from "@6529-collections/stream-sdk";
import { parseEventLogs, type Address, type Hex, type TransactionReceipt } from "viem";

import { englishAuctionAbi } from "./abis";
import { getStreamClient } from "./clientSource";
import { CreateRunError } from "./createErrors";
import { getStreamInstance } from "./instances";
import type { CreateIo } from "./create";
import type { StreamTxRequest } from "./streamTx";

interface StartedWork {
  readonly context: object;
  readonly callId: string;
  readonly itemHash: Hex;
}

interface Evidence {
  readonly receipt: TransactionReceipt;
  readonly token: Address;
  readonly auction: Address;
  readonly chainId: number;
  readonly itemHash: Hex;
  readonly position: number;
  readonly count: number;
}

// Retain the receipt across Continue attempts for the same draft. A fresh
// session recovers from the contract's own content and item lookup.
const pending = new WeakMap<object, Evidence>();

function unconfirmed(): never {
  throw new CreateRunError("pendingStart", "the sale start could not be confirmed for this work");
}

export function saleIntent(token: Address, itemHash: Hex): string {
  return "start:" + token.toLowerCase() + ":" + itemHash;
}

/** Each mandatory start emits one English auction event, in call order. */
export function startSender(io: CreateIo, token: Address, works: readonly StartedWork[]) {
  const { addresses, sdk } = getStreamInstance();
  return async (request: StreamTxRequest, calls: readonly string[]) => {
    const starts = calls.filter((id) => id.startsWith("start:")).map((id) => works.find((work) => work.callId === id) ?? unconfirmed());
    if (new Set(starts.map((work) => work.itemHash)).size !== starts.length) unconfirmed();
    // Grouping, a signature, the order of works or a fresh nonce can change
    // between two plans. The logical start belongs to the token and item.
    const identities = calls.map((id) => {
      const work = starts.find((entry) => entry.callId === id);
      return work ? saleIntent(token, work.itemHash) : id;
    });
    const receipt = await io.send(request, identities);
    starts.forEach(({ context, itemHash }, position) => {
      pending.set(context, { receipt, token, auction: addresses.englishAuction, chainId: sdk.chainId, itemHash, position, count: starts.length });
    });
    return receipt;
  };
}

/**
 * The caller obtained minted from the token's content lookup and checked
 * itemHashOf against the exact prepared item. Require the receipt to agree
 * before building any subsequent call or asking for another signature.
 */
export async function confirmStart(context: object, token: Address, itemHash: Hex, minted: bigint): Promise<void> {
  const evidence = pending.get(context);
  if (!evidence) return;
  const { receipt, auction, chainId, count, position } = evidence;
  const instance = getStreamInstance();
  if (
    evidence.token !== token || evidence.itemHash !== itemHash || minted <= 0n ||
    instance.addresses.englishAuction !== auction || instance.sdk.chainId !== chainId ||
    receipt.status !== "success" || !/^0x[0-9a-f]{64}$/i.test(receipt.blockHash) || !/^0x[0-9a-f]{64}$/i.test(receipt.transactionHash)
  ) unconfirmed();

  const logs = parseEventLogs({ abi: englishAuctionAbi, eventName: "SaleStarted", logs: receipt.logs, strict: true })
    .filter((log) => log.address.toLowerCase() === auction.toLowerCase());
  if (logs.length !== count || new Set(logs.map((log) => log.args.tokenId)).size !== count) unconfirmed();
  let previous = -1;
  for (const log of logs) {
    if (
      log.removed || log.blockHash !== receipt.blockHash || log.blockNumber !== receipt.blockNumber ||
      log.transactionHash !== receipt.transactionHash || log.args.token.toLowerCase() !== token.toLowerCase() ||
      log.args.saleId !== saleId(token, log.args.tokenId) || !Number.isSafeInteger(log.logIndex) || log.logIndex <= previous
    ) unconfirmed();
    previous = log.logIndex;
  }
  if (logs[position]?.args.tokenId !== minted) unconfirmed();

  const client = getStreamClient();
  // The relay caches receipts and limits block lookups to the latest 64 blocks.
  // Look up the transaction itself so Continue can safely resume later as well.
  const [network, transaction] = await Promise.all([
    client.getChainId(),
    client.getTransaction({ hash: receipt.transactionHash }),
  ]).catch(unconfirmed);
  if (
    network !== chainId || transaction.chainId !== chainId ||
    transaction.hash !== receipt.transactionHash || transaction.blockHash !== receipt.blockHash ||
    transaction.blockNumber !== receipt.blockNumber
  ) unconfirmed();
}
