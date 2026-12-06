import type { Hex } from "viem";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { wavesGateway } from "./gateway";
import { chainIdOf, LegacyObjectKind, resolveEntry } from "./ids";

/**
 * The viewer's own votes as the head of the 6529 Network has them, read
 * when a wave's drops load: a vote cast in another browser or on another
 * device shows at once, not only once 6529.io's index has read its final
 * block.
 */

/** A vote at the head: its amount, and the height of the block that set it. */
export interface HeadVote {
  readonly amount: number;
  readonly version: number;
}

const lower = (value: string): string => value.toLowerCase();

const asAmount = (value: unknown): number | null => {
  const amount =
    typeof value === "string" || typeof value === "number"
      ? Number(value)
      : Number.NaN;
  return Number.isSafeInteger(amount) ? amount : null;
};

/**
 * `wallet`'s identity's votes at the head on `dropIds`, the drops of one
 * wave, by drop id: the wave's decision is the one the first drop's entry
 * is in, and its voter's votes are matched back to the drops by entry id.
 * A drop with no vote there is left out. Empty when the wallet has no
 * identity or the first drop no entry; a gateway that can't be reached
 * throws.
 */
export async function readHeadVotes(
  wallet: string,
  dropIds: readonly string[],
  signal?: AbortSignal
): Promise<Map<string, HeadVote>> {
  const votes = new Map<string, HeadVote>();
  const first = dropIds[0];
  if (first === undefined) {
    return votes;
  }
  const identity = await chainGateway.getIdentityByWallet(
    wallet as Hex,
    signal
  );
  if (!identity) {
    return votes;
  }
  let decisionId: Hex;
  try {
    decisionId = (await resolveEntry(first, signal)).decisionId;
  } catch {
    // Not an entry on the 6529 Network.
    return votes;
  }
  const voter = await wavesGateway.getVoterVotes(
    decisionId,
    identity.principalId,
    signal
  );
  const byEntry = new Map(
    (voter?.votes ?? []).map((vote) => [lower(vote.entryId), vote])
  );
  for (const dropId of dropIds) {
    const entryId = chainIdOf(dropId, LegacyObjectKind.ENTRY);
    const vote = entryId === null ? undefined : byEntry.get(entryId);
    const amount = asAmount(vote?.value);
    if (vote !== undefined && amount !== null) {
      votes.set(dropId, { amount, version: vote.updatedHeight });
    }
  }
  return votes;
}
