import type { PublicClient, TransactionReceipt } from "viem";

/** Both the receipt and transaction may still describe an orphaned block.
 * An older block beyond the relay's read window cannot authorize a retry.
 */
export async function hasCanonicalBlock(
  client: PublicClient,
  { blockHash, blockNumber }: Pick<TransactionReceipt, "blockHash" | "blockNumber">,
): Promise<boolean> {
  if (typeof blockNumber !== "bigint" || blockNumber < 0n || !/^0x[0-9a-f]{64}$/i.test(blockHash)) return false;
  const block = await client.getBlock({ blockNumber }).catch(() => null);
  return block?.number === blockNumber && block.hash === blockHash;
}
