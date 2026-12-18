import type { PublicClient, TransactionReceipt } from "viem";

/** Both the receipt and transaction may still describe an orphaned block.
 * An older block beyond the relay's read window cannot authorize a retry.
 */
export async function hasCanonicalBlock(
  client: PublicClient,
  { blockHash, blockNumber }: Pick<TransactionReceipt, "blockHash" | "blockNumber">,
  onUnavailable?: (() => Promise<boolean>) | undefined,
): Promise<boolean> {
  if (typeof blockNumber !== "bigint" || blockNumber < 0n || !/^0x[0-9a-f]{64}$/i.test(blockHash)) return false;
  try {
    const block: unknown = await client.getBlock({ blockNumber });
    return typeof block === "object" && block !== null &&
      "number" in block && block.number === blockNumber && "hash" in block && block.hash === blockHash;
  } catch {
    // A conflicting header must never fall through to historical evidence.
    return onUnavailable?.() ?? false;
  }
}
