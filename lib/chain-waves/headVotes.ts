import type { Hex } from "viem";
import {
  chainGateway,
  chainGatewayGetAtHead,
} from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { entryGateway } from "./entryGateway";
import type { ChainDecision } from "./gateway";
import { resolveWave } from "./ids";

/**
 * The viewer's own votes as the head of the 6529 Network has them, read
 * when an open wave's lists load: a vote cast in another browser or on
 * another device shows at the next read, not only once 6529.io's index has
 * read its final block. Three reads: the viewer's identity (once), the
 * wave's decisions (once per wave), and the viewer's votes in each open
 * decision (each time).
 */

/** A vote at the head: its amount, and the height of the block that set it. */
export interface HeadVote {
  readonly amount: number;
  readonly version: number;
}

/** One read of the viewer's votes in a decision. */
export interface DecisionRead {
  readonly decisionId: Hex;
  /** The height the answering node read at; null when it didn't say. */
  readonly height: number | null;
  /**
   * Whether the answer listed the voter's votes (or said the voter has
   * none): only then does a missing vote mean no vote.
   */
  readonly listed: boolean;
  /** The viewer's votes by entry id, lowercase. */
  readonly votes: ReadonlyMap<string, HeadVote>;
}

const lower = (value: string): string => value.toLowerCase();

/** A vote as the gateway lists it, unchecked. */
interface VoteRow {
  readonly entryId?: unknown;
  readonly value?: unknown;
  readonly updatedHeight?: unknown;
}

const asAmount = (value: unknown): number | null => {
  const amount =
    typeof value === "string" || typeof value === "number"
      ? Number(value)
      : Number.NaN;
  return Number.isSafeInteger(amount) ? amount : null;
};

/** The identity `wallet` is bound to on the 6529 Network, or null. */
export async function readPrincipal(
  wallet: string,
  signal?: AbortSignal
): Promise<Hex | null> {
  const identity = await chainGateway.getIdentityByWallet(
    wallet as Hex,
    signal
  );
  return identity?.principalId ?? null;
}

/**
 * The decisions of 6529.io wave `waveId` on the 6529 Network that take
 * votes now (published) and are the wave's own, by id. Empty when the wave
 * isn't on the network, or has more decisions than a page reads; any other
 * failure (the gateway unreachable or slow, or answering for another
 * object) is thrown.
 */
export async function readOpenDecisions(
  waveId: string,
  signal?: AbortSignal
): Promise<readonly Hex[]> {
  let chainWaveId: Hex;
  try {
    chainWaveId = (await resolveWave(waveId, signal)).waveId;
  } catch (error) {
    if (error instanceof ChainOperationError && error.reason === "rejected") {
      return [];
    }
    throw error;
  }
  let decisions: readonly ChainDecision[];
  try {
    decisions = await entryGateway.getWaveDecisions(chainWaveId, signal);
  } catch (error) {
    if (error instanceof ChainOperationError && error.reason === "rejected") {
      return [];
    }
    throw error;
  }
  return decisions
    .filter(
      (decision) =>
        decision.status === "published" &&
        lower(decision.waveId) === lower(chainWaveId)
    )
    .map((decision) => decision.decisionId);
}

/** `principal`'s votes in `decisionId` at the head, with the read's height. */
export async function readDecisionVotes(
  decisionId: Hex,
  principal: Hex,
  signal?: AbortSignal
): Promise<DecisionRead> {
  const { data, height } = await chainGatewayGetAtHead(
    `/v1/decisions/${lower(decisionId)}/voters/${lower(principal)}`,
    signal
  );
  const rows = (data as { readonly votes?: unknown } | null)?.votes;
  const votes = new Map<string, HeadVote>();
  for (const vote of Array.isArray(rows) ? (rows as VoteRow[]) : []) {
    const amount = asAmount(vote.value);
    if (
      typeof vote.entryId === "string" &&
      amount !== null &&
      typeof vote.updatedHeight === "number" &&
      Number.isSafeInteger(vote.updatedHeight)
    ) {
      votes.set(lower(vote.entryId), {
        amount,
        version: vote.updatedHeight,
      });
    }
  }
  // A 404 says the voter has no votes there; an answer without a list
  // says nothing.
  return {
    decisionId,
    height,
    votes,
    listed: Array.isArray(rows) || data === null,
  };
}
