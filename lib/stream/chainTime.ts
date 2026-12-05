import { getStreamClient } from "./clientSource";
import { CreateRunError } from "./createErrors";

/**
 * A signature deadline on the chain's clock: the latest block's timestamp plus
 * `lifetimeSeconds`. Contracts compare deadlines with block.timestamp, so a
 * visitor's slow or fast computer clock must not decide them.
 */
export async function chainDeadline(lifetimeSeconds: number): Promise<bigint> {
  const block = await getStreamClient().getBlock({ blockTag: "latest" });
  // The chain's clock decides, but an RPC answer far from this computer's clock is refused
  // (a wrong one would make a published signature valid far longer than the page says).
  const local = BigInt(Math.floor(Date.now() / 1000));
  const gap = block.timestamp > local ? block.timestamp - local : local - block.timestamp;
  if (gap > MAX_CLOCK_GAP_S) throw new CreateRunError("clockMismatch", "the network's time and this computer's differ by more than a day");
  return block.timestamp + BigInt(lifetimeSeconds);
}

/** A chain time this far from the browser's clock is not trusted for a signature deadline. */
const MAX_CLOCK_GAP_S = 86_400n;

/** A kept signature is reused only while at least this much of its life is left. */
const MIN_REUSE_LIFE_S = 300n;

/**
 * Whether a signature made earlier in this run (kept after a failed send) can
 * still be sent: its deadline is at least five minutes past the latest block.
 */
export async function deadlineStillUsable(deadline: bigint): Promise<boolean> {
  const block = await getStreamClient().getBlock({ blockTag: "latest" });
  return deadline >= block.timestamp + MIN_REUSE_LIFE_S;
}
