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

interface ViewerBid extends EventPosition {
  readonly args: { readonly amount: bigint };
}

export interface RoundBid {
  readonly round: number;
  readonly highest: bigint;
  readonly current: boolean;
}

function before(a: EventPosition, b: EventPosition): boolean {
  return a.blockNumber < b.blockNumber || (a.blockNumber === b.blockNumber && a.logIndex < b.logIndex);
}

/** Each log scan is oldest first. Reject duplicate positions and different forks of the same block. */
function consistentEvents(starts: readonly StartEvent[], bids: readonly ViewerBid[]): boolean {
  const hashes = new Map<bigint, Hex>();
  const positions = new Set<string>();
  for (const event of [...starts, ...bids]) {
    const hash = hashes.get(event.blockNumber);
    const key = `${event.blockNumber}:${event.logIndex}`;
    if ((hash && hash !== event.blockHash) || positions.has(key)) return false;
    hashes.set(event.blockNumber, event.blockHash);
    positions.add(key);
  }
  for (const [i, start] of starts.entries()) {
    const previous = starts[i - 1];
    if (previous && (!before(previous, start) || previous.args.startTime >= start.args.startTime)) return false;
  }
  return bids.every((bid, i) => i === 0 || before(bids[i - 1]!, bid));
}

/** Never attach this auction's state to an earlier bid. A missing restart can look like an initial sale. */
export function bidsByRound(
  starts: readonly StartEvent[],
  bids: readonly ViewerBid[],
  restartedAt: bigint | null
): RoundBid[] | null {
  if (!starts.length || restartedAt === null) return null;
  if (restartedAt === 0n && starts.length !== 1) return null;
  if (restartedAt !== 0n && (starts.length < 2 || starts.at(-1)?.args.startTime !== restartedAt)) return null;
  if (!consistentEvents(starts, bids)) return null;
  const highest = new Map<number, bigint>();
  let index = -1;
  for (const bid of bids) {
    while (index + 1 < starts.length && before(starts[index + 1]!, bid)) index++;
    if (index < 0) return null;
    if (bid.args.amount > (highest.get(index) ?? 0n)) highest.set(index, bid.args.amount);
  }
  return [...highest].reverse().map(([i, amount]) => ({ round: i + 1, highest: amount, current: i === starts.length - 1 }));
}
