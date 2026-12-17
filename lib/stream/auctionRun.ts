import type { Address, Hex } from "viem";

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
