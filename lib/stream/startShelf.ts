import { workFactsAbi } from "./abis";
import { getStreamClient } from "./clientSource";
import { tokenIdFromStart, type CreateIo } from "./create";
import { CreateRunError } from "./createErrors";
import { getStreamInstance } from "./instances";
import { startCallOf, type PendingStart } from "./startFile";
import { streamTx, type StreamTxRequest } from "./streamTx";

/**
 * Starting a work that waits on the home page, and publishing its details
 * right after, so one press leaves it on sale and showing its title and art.
 */
/** Starts a waiting work's sale from its stored start and returns the token it minted. */
export async function startFromFile(start: PendingStart, io: CreateIo): Promise<bigint> {
  const receipt = await io.send(startCallOf(start) as unknown as StreamTxRequest);
  const tokenId = tokenIdFromStart(receipt, start.token);
  if (tokenId === null) throw new CreateRunError("failed", "no SaleStarted");
  return tokenId;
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
    .catch(() => false);
  if (!completable) return sent;
  await io.send(streamTx({ address, abi: workFactsAbi, functionName: "markOnChainComplete", args: [start.token, tokenId] }));
  return true;
}
