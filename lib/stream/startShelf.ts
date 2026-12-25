import { isContractRevert } from "@6529-collections/stream-sdk";
import type { Address, Hex } from "viem";
import { streamAbi, workFactsAbi } from "./abis";
import { getStreamClient, STREAM_CHAIN } from "./clientSource";
import { tokenIdFromStart, type CreateIo } from "./create";
import { CreateRunError } from "./createErrors";
import { getStreamInstance } from "./instances";
import { itemHashOf, mediaMatchesItem } from "./item";
import { mediaStored } from "./mediaStored";
import { hasCanonicalBlock } from "./receiptBlock";
import { startCallOf, type PendingStart } from "./startFile";
import { saleIntent } from "./startConfirmation";
import { streamTx, type StreamTxRequest } from "./streamTx";

/**
 * Starting a work that waits on the home page, and publishing its details
 * right after, so one press leaves it on sale and showing its title and art.
 */
/** Starts a waiting work's sale from its stored start and returns the token it minted. */
export async function startFromFile(start: PendingStart, io: CreateIo): Promise<bigint> {
  const receipt = await io.send(startCallOf(start) as unknown as StreamTxRequest, [saleIntent(start.token, start.itemHash)]);
  const tokenId = tokenIdFromStart(receipt, start.token);
  if (tokenId === null) throw new CreateRunError("failed", "no SaleStarted");
  return tokenId;
}

export interface LostStart {
  readonly hash: Hex;
  readonly account: Address;
  readonly target: Address;
}

/** Receipt caches can outlive a reorg. Confirm a refusal against the transaction itself. */
async function confirmedRevert(lost: LostStart): Promise<boolean> {
  const client = getStreamClient();
  const receipt = await client.getTransactionReceipt({ hash: lost.hash });
  if (receipt.status !== "reverted" || receipt.transactionHash !== lost.hash) return false;
  const tx = await client.getTransaction({ hash: lost.hash });
  return tx.hash === lost.hash && tx.chainId === STREAM_CHAIN.id &&
    tx.from.toLowerCase() === lost.account.toLowerCase() && tx.to?.toLowerCase() === lost.target.toLowerCase() &&
    tx.blockHash === receipt.blockHash && tx.blockNumber === receipt.blockNumber &&
    hasCanonicalBlock(client, receipt);
}

/** Anyone may have started this exact work, including a wallet speedup with another hash.
 * This check never sends or signs, and makes no claim about who started the sale. */
export async function recoverStart(start: PendingStart, lost: LostStart): Promise<bigint | "reverted" | null> {
  const client = getStreamClient();
  if ((await client.getChainId()) !== STREAM_CHAIN.id || startCallOf(start).address !== lost.target) return null;
  if (itemHashOf(start.item) !== start.itemHash || !mediaMatchesItem(start.item, start.media)) return null;
  const block = await client.getBlock({ blockTag: "latest" });
  const read = { address: start.token, abi: streamAbi, blockNumber: block.number };
  const tokenId = await client.readContract({ ...read, functionName: "tokenOfContent", args: [start.item.contentHash] });
  if (tokenId === 0n) return (await confirmedRevert(lost)) ? "reverted" : null;
  const hash = await client.readContract({ ...read, functionName: "itemHashOf", args: [tokenId] });
  if (hash.toLowerCase() !== start.itemHash.toLowerCase()) return null;
  const canonical = await client.getBlock({ blockNumber: block.number });
  return canonical.hash === block.hash ? tokenId : null;
}

/**
 * Publishes a started work's details, so wallets and these pages show its title
 * and art: opens its record (an Independent start does not; a curated one
 * through SaleStarter does) and marks its media complete. Each part is skipped
 * when done, and the completion when the contract would refuse it (media only
 * registered, served off chain). Open to anyone.
 */
export async function publishStartedWork(start: PendingStart, tokenId: bigint, io: CreateIo): Promise<boolean> {
  const client = getStreamClient();
  const address = getStreamInstance().addresses.workFacts;
  // A retry may outlive the block which supplied its token ID.
  const hash = await client.readContract({ address: start.token, abi: streamAbi, functionName: "itemHashOf", args: [tokenId] });
  if (hash.toLowerCase() !== start.itemHash.toLowerCase()) {
    throw new CreateRunError("failed", "the started work changed");
  }
  const facts = await client.readContract({ address, abi: workFactsAbi, functionName: "factsOf", args: [start.token, tokenId] });
  let sent = false;
  if (!facts.opened) {
    await io.send(streamTx({ address, abi: workFactsAbi, functionName: "open", args: [start.token, tokenId, start.item, [...start.media]] }));
    sent = true;
  }
  if (facts.onChainComplete) return sent;
  const completable = await client
    .simulateContract({ address, abi: workFactsAbi, functionName: "markOnChainComplete", args: [start.token, tokenId], account: io.account })
    .then(() => true)
    .catch(async (error: unknown) => {
      if (!isContractRevert(error)) throw error;
      const latest = await client.readContract({ address, abi: workFactsAbi, functionName: "factsOf", args: [start.token, tokenId] });
      if (latest.onChainComplete) return false;
      const primary = start.media[0];
      if (latest.opened && primary && !(await mediaStored(primary.fileId))) return false;
      throw error;
    });
  if (!completable) return sent;
  await io.send(streamTx({ address, abi: workFactsAbi, functionName: "markOnChainComplete", args: [start.token, tokenId] }));
  return true;
}
