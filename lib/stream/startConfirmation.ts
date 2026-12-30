import { saleId } from "@6529-collections/stream-sdk";
import { getAbiItem, parseEventLogs, type Address, type Hex, type PublicClient, type TransactionReceipt } from "viem";

import { englishAuctionAbi } from "./abis";
import { getStreamClient, STREAM_CHAIN } from "./clientSource";
import { CreateRunError } from "./createErrors";
import { getStreamInstance } from "./instances";
import type { CreateIo } from "./create";
import { replacementFor, resolveAttempt, type Attempt } from "./creationStatus";
import { hasCanonicalBlock } from "./receiptBlock";
import { requestDigest, type StreamTxRequest } from "./streamTx";

interface StartedWork {
  readonly context: object;
  readonly callId: string;
  readonly itemHash: Hex;
}

type Submission =
  | { readonly receipt: TransactionReceipt }
  | (Attempt & { readonly hash: Hex; readonly account: Address });

interface Evidence {
  readonly submission: Submission;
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
    function remember(submission: Submission) {
      starts.forEach(({ context, itemHash }, position) => {
        const prior = pending.get(context)?.submission;
        // A read-only retry cannot replace the exact intent with a rebuilt plan.
        if ("hash" in submission && prior && ("receipt" in prior || prior.hash === submission.hash)) return;
        pending.set(context, { submission, token, auction: addresses.englishAuction, chainId: sdk.chainId, itemHash, position, count: starts.length });
      });
    }
    try {
      const receipt = await io.send(request, identities);
      remember({ receipt });
      return receipt;
    } catch (error) {
      if (starts.length > 0 && error instanceof Error && "errorName" in error && error.errorName === "creationUnknown" &&
        "hash" in error && typeof error.hash === "string" && /^0x[0-9a-f]{64}$/i.test(error.hash)) {
        const candidate = replacementFor(error);
        remember({
          hash: error.hash as Hex, account: io.account, digest: requestDigest(request),
          ...(candidate ? { candidate } : {}),
        });
      }
      throw error;
    }
  };
}

// Validate the raw topic count too. The ABI tuple describes a well-formed response.
function sameTopics(actual: readonly Hex[], expected: readonly Hex[]): boolean {
  return actual.length === expected.length && actual.every((topic, index) => topic === expected[index]);
}

// Older numbered headers are unavailable through the relay. Only for a
// successful start, corroborate the exact receipt against this one auction
// block. The normal item, event order and token checks still run below.
async function historicalStart(client: PublicClient, receipt: TransactionReceipt, auction: Address): Promise<boolean> {
  const { blockNumber, blockHash, transactionHash } = receipt;
  const head = await client.getBlockNumber({ cacheTime: 0 });
  if (typeof head !== "bigint" || head <= blockNumber + 64n) return false;
  const expected = parseEventLogs({ abi: englishAuctionAbi, eventName: "SaleStarted", logs: receipt.logs, strict: true })
    .filter((log) => log.address.toLowerCase() === auction.toLowerCase());
  if (!expected.length) return false;
  const logs = await client.getLogs({
    address: auction,
    event: getAbiItem({ abi: englishAuctionAbi, name: "SaleStarted" }),
    fromBlock: blockNumber,
    toBlock: blockNumber,
    strict: true,
  });
  const actual = logs.filter((log) => log.transactionHash === transactionHash);
  return actual.length === expected.length && expected.every((log, index) => {
    const entry = actual[index];
    return entry !== undefined && log.removed === false && Number.isSafeInteger(log.transactionIndex) &&
      log.transactionIndex >= 0 && Number.isSafeInteger(log.logIndex) && log.logIndex >= 0 &&
      entry.removed === false && entry.blockNumber === blockNumber &&
      entry.blockHash === blockHash && entry.address.toLowerCase() === auction.toLowerCase() &&
      entry.transactionIndex === log.transactionIndex && entry.logIndex === log.logIndex &&
      entry.data === log.data && sameTopics(entry.topics, log.topics);
  });
}

function verifyStartLogs(receipt: TransactionReceipt, evidence: Evidence, minted: bigint) {
  const { auction, count, position, token } = evidence;
  if (
    minted <= 0n ||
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
}

/**
 * The caller obtained minted from the token's content lookup and checked
 * itemHashOf against the exact prepared item. Require the receipt to agree
 * before building any subsequent call or asking for another signature.
 */
export async function confirmStart(context: object, token: Address, itemHash: Hex, minted: bigint): Promise<void> {
  const evidence = pending.get(context);
  if (!evidence) return;
  const { submission, auction, chainId } = evidence;
  const instance = getStreamInstance();
  if (
    evidence.token !== token || evidence.itemHash !== itemHash ||
    instance.addresses.englishAuction !== auction || instance.sdk.chainId !== chainId
  ) unconfirmed();

  let receipt: TransactionReceipt;
  if ("receipt" in submission) {
    receipt = submission.receipt;
  } else {
    // A hash alone never passed the sender's receipt validation. No zero
    // lookup may prompt again unless a fresh canonical failure agrees.
    if (chainId !== STREAM_CHAIN.id) unconfirmed();
    const result = await resolveAttempt(submission.account, submission, (client, candidate) =>
      minted > 0n ? historicalStart(client, candidate, auction) : Promise.resolve(false)
    );
    if (!result) unconfirmed();
    if (minted === 0n && (result.outcome === "reverted" || result.outcome === "cancelled")) return;
    if (result.outcome !== "success") unconfirmed();
    receipt = result.receipt;
  }
  verifyStartLogs(receipt, evidence, minted);

  if ("hash" in submission) return; // resolveAttempt already checked the exact transaction and block.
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
    transaction.blockNumber !== receipt.blockNumber ||
    !(await hasCanonicalBlock(client, receipt, () => historicalStart(client, receipt, auction)).catch(unconfirmed))
  ) unconfirmed();
}
