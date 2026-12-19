import type { Hex } from "viem";
import { chainGatewayGet } from "@/lib/chain-identity/gateway";

/**
 * Rule version 7's reads on the public chain gateway (its waves routes:
 * waves, decisions, entries, votes, polls, wave REP), at the head, so a
 * write is drafted against the state its block will run on.
 */

export interface ChainWave {
  readonly waveId: Hex;
  readonly legacyId: string | null;
  readonly version: number;
  readonly controller: Hex;
  readonly status: "open" | "closed";
  readonly policyVersion: number;
  readonly readGroup?: { readonly groupId: Hex; readonly version: number };
  /**
   * The wave's open polls (PollCount.open), which POLL_CREATE checks.
   * Absent from gateways that don't say.
   */
  readonly openPolls?: number;
}

export interface ChainDecision {
  readonly decisionId: Hex;
  readonly legacyId: string | null;
  readonly waveId: Hex;
  readonly configVersion: number;
  readonly status: "draft" | "published" | "ended" | "archived";
  /**
   * "settling" for a decision archived while a result was due, until that
   * result is counted. Absent from gateways that don't say.
   */
  readonly phase?: "open" | "settling";
  readonly kind: "rank" | "approve";
  /** DecisionConfig by field name; 64-bit values as decimal strings. */
  readonly config: Readonly<Record<string, unknown>>;
  readonly due: boolean;
  /** When a counted decision next counts its result (ms). */
  readonly nextResultTime?: number;
  /**
   * A RANK decision with a result time, the only kind a pause can be added
   * to (P61 1.16 `counted`). Absent from gateways that don't say.
   */
  readonly counted?: boolean;
  /** 0 (NONE) unless the decision is designated, which can't be archived. */
  readonly designation?: number;
}

/**
 * One pause of a decision (`Pause[(decisionId, pauseId)]`), its times in
 * ms. `end` 0 runs until it is removed. A pause removed before it started
 * is "removed"; one that ended keeps "active" with its end.
 */
export interface ChainPause {
  readonly pauseId: number;
  readonly start: number;
  readonly end: number;
  /** 1 to 6; 6 (OTHER) for every pause 6529.io's export brought over. */
  readonly reason: number;
  readonly version: number;
  readonly status: "active" | "removed";
  /**
   * Listed in the decision's `PauseAt` at the head, which keeps an ended
   * pause until the next pause added sweeps it out. Not whether it has
   * ended: decisionPauses.ts reads that from `end`.
   */
  readonly live: boolean;
}

interface ChainDecisionPauses {
  readonly livePauses: number;
  readonly pauseSeq: number;
  readonly pauses: readonly ChainPause[];
}

export interface ChainEntry {
  readonly entryId: Hex;
  readonly legacyId: string | null;
  readonly decisionId: Hex;
  readonly author: Hex;
  readonly version: number;
  /** "edited" from rule version 17: an edit replaced it (status 5). */
  readonly status:
    | "active"
    | "winner"
    | "withdrawn"
    | "disqualified"
    | "edited";
  readonly total: string;
  /** "native" for one submitted on the chain, "legacy" for an imported one. */
  readonly origin?: "native" | "legacy" | "unknown";
  /**
   * The block time of its first submission (ms), which an edit carries to
   * the entry that replaces it. The edit window counts from it.
   */
  readonly createdMs?: number;
  /**
   * Where the gateway's document store keeps its content (its manifest):
   * a CID over the bytes, so they can be checked.
   */
  readonly contentCid?: Hex;
}

interface ChainVoterVotes {
  readonly decisionId: Hex;
  readonly voter: Hex;
  readonly votes: readonly {
    readonly entryId: Hex;
    readonly value: string;
    readonly updatedHeight: number;
  }[];
}

export interface ChainPoll {
  readonly pollId: Hex;
  readonly legacyId: string | null;
  readonly waveId: Hex;
  readonly optionCount: number;
  readonly maxChoices: number;
  readonly closeTime: number;
  readonly snapshotDay: number;
  readonly status: "open" | "closed";
  /** The least TDH a ballot's cluster needs, a decimal string. */
  readonly minTdh?: string;
}

/** What a principal may do in a wave, as the chain reads it (`isManager`). */
interface ChainWaveRights {
  readonly waveId: Hex;
  readonly principalId: Hex;
  readonly active: boolean;
  readonly waveOpen: boolean;
  readonly isManager: boolean;
  /**
   * A manager, or the holder of a live MODERATOR grant in the wave: who
   * may disqualify its entries. Absent from gateways that don't say.
   */
  readonly isModerator?: boolean;
}

/** A group on the 6529 Network: its id and current version. */
export interface ChainGroup {
  readonly groupId: Hex;
  readonly legacyId: string | null;
  readonly version: number;
}

/** A clause of a group's current definition, as the gateway spells it. */
export interface ChainGroupRecordClause {
  /** "tdh", "rep" or "nic". */
  readonly metric: string;
  readonly category?:
    | { readonly id?: string | null }
    | string
    | null
    | undefined;
  readonly rater?: string | null | undefined;
  /** A decimal string or a safe integer. */
  readonly min: string | number;
  readonly max: string | number;
}

/** A person a group lists, as the gateway spells it. */
export interface ChainGroupRecordMember {
  /** "principal" (a 32-byte id) or "address" (a wallet). */
  readonly kind: string | number;
  readonly value: string;
}

/** A group with what a GROUP_REPLACE checks: its controller and lists. */
export interface ChainGroupRecord extends ChainGroup {
  readonly controller: Hex;
  readonly definition: {
    /** People listed in the chain's stored list, not inline: import only. */
    readonly storedIncludes: number;
    readonly storedExcludes: number;
    /** "LIST_ONLY" or "ALL_CLAUSES", or the mode's number. */
    readonly predicateMode?: string | number | undefined;
    readonly clauses?: readonly ChainGroupRecordClause[] | undefined;
    readonly includes?: readonly ChainGroupRecordMember[] | undefined;
    readonly excludes?: readonly ChainGroupRecordMember[] | undefined;
  };
}

interface ChainPollBallot {
  readonly cid: Hex;
  readonly selection: number;
  readonly version: number;
}

interface ChainTdhLeaf {
  readonly wallet: Hex;
  readonly cid: Hex;
  readonly identityTdh: string;
  /** The wallet's own TDH, which a cluster above 16 wallets is read by. */
  readonly walletTdh?: string;
  readonly walletCount: number;
}

interface ChainTdhWallet {
  readonly day: number;
  readonly wallet: Hex;
  readonly leaf: ChainTdhLeaf | null;
  readonly principalId: Hex | null;
}

interface ChainWaveRating {
  readonly rater: Hex;
  readonly target: Hex;
  readonly category: { readonly id: Hex; readonly name: string | null };
  readonly value: number | string;
  readonly updatedHeight: number;
}

const HEAD = { at: "head" } as const;
const lower = (value: string): string => value.toLowerCase();
// chain-state `family::POLL_BALLOT`, as a ballots page's cursor starts.
const POLL_BALLOT_FAMILY = "060c";
/** A wave's polls a page of GET /v1/waves/{id}/polls holds, at most. */
const WAVE_POLL_PAGE = 100;
/** Pages read for a wave's open polls, at most. */
const WAVE_POLL_PAGES = 50;

export const wavesGateway = {
  getWave: (waveId: Hex, signal?: AbortSignal) =>
    chainGatewayGet<ChainWave | null>(`/v1/waves/${lower(waveId)}`, {
      signal,
      query: HEAD,
      nullOn404: true,
    }),

  getWaveByLegacy: (uuid: string, signal?: AbortSignal) =>
    chainGatewayGet<ChainWave | null>(
      `/v1/waves/by-legacy/${encodeURIComponent(lower(uuid))}`,
      { signal, query: HEAD, nullOn404: true }
    ),

  getWaveRights: (waveId: Hex, principalId: Hex, signal?: AbortSignal) =>
    chainGatewayGet<ChainWaveRights | null>(
      `/v1/waves/${lower(waveId)}/rights/${lower(principalId)}`,
      { signal, query: HEAD, nullOn404: true }
    ),

  getGroup: (groupId: Hex, signal?: AbortSignal) =>
    chainGatewayGet<ChainGroup | null>(`/v1/groups/${lower(groupId)}`, {
      signal,
      query: HEAD,
      nullOn404: true,
    }),

  getGroupRecord: (groupId: Hex, signal?: AbortSignal) =>
    chainGatewayGet<ChainGroupRecord | null>(`/v1/groups/${lower(groupId)}`, {
      signal,
      query: HEAD,
      nullOn404: true,
    }),

  getDecision: (decisionId: Hex, signal?: AbortSignal) =>
    chainGatewayGet<ChainDecision | null>(
      `/v1/decisions/${lower(decisionId)}`,
      { signal, query: HEAD, nullOn404: true }
    ),

  /** The decision's pauses, or null when the decision isn't on the chain. */
  getDecisionPauses: (decisionId: Hex, signal?: AbortSignal) =>
    chainGatewayGet<ChainDecisionPauses | null>(
      `/v1/decisions/${lower(decisionId)}/pauses`,
      { signal, query: HEAD, nullOn404: true }
    ),

  getEntry: (entryId: Hex, signal?: AbortSignal) =>
    chainGatewayGet<ChainEntry | null>(`/v1/entries/${lower(entryId)}`, {
      signal,
      query: HEAD,
      nullOn404: true,
    }),

  getEntryByLegacy: (uuid: string, signal?: AbortSignal) =>
    chainGatewayGet<ChainEntry | null>(
      `/v1/entries/by-legacy/${encodeURIComponent(lower(uuid))}`,
      { signal, query: HEAD, nullOn404: true }
    ),

  getVoterVotes: (decisionId: Hex, voter: Hex, signal?: AbortSignal) =>
    chainGatewayGet<ChainVoterVotes | null>(
      `/v1/decisions/${lower(decisionId)}/voters/${lower(voter)}`,
      { signal, query: HEAD, nullOn404: true }
    ),

  getPoll: (pollId: Hex, signal?: AbortSignal) =>
    chainGatewayGet<ChainPoll | null>(`/v1/polls/${lower(pollId)}`, {
      signal,
      query: HEAD,
      nullOn404: true,
    }),

  getPollByLegacy: (uuid: string, signal?: AbortSignal) =>
    chainGatewayGet<ChainPoll | null>(
      `/v1/polls/by-legacy/${encodeURIComponent(lower(uuid))}`,
      { signal, query: HEAD, nullOn404: true }
    ),

  /**
   * How many of the wave's polls are open, counting up to `limit`: the
   * chain takes a new poll only while fewer than 16 are. The wave's polls
   * page by poll id, a hundred at a time, open and closed alike.
   * A full last page at the read cap leaves the count unknown.
   */
  countOpenWavePolls: async (
    waveId: Hex,
    limit: number,
    signal?: AbortSignal
  ): Promise<number | null> => {
    let open = 0;
    let after: string | undefined;
    for (let page = 0; page < WAVE_POLL_PAGES; page++) {
      const rows = await chainGatewayGet<readonly ChainPoll[]>(
        `/v1/waves/${lower(waveId)}/polls`,
        { signal, query: { ...HEAD, limit: WAVE_POLL_PAGE, after } }
      );
      open += rows.filter((poll) => poll.status === "open").length;
      const last = rows.at(-1);
      if (open >= limit || rows.length < WAVE_POLL_PAGE || !last) {
        return open;
      }
      after = lower(last.pollId);
    }
    return null;
  },

  /**
   * The TDH day in force on the chain (its Meta.tdhCycleCurrent), which a
   * new poll names; null before the first.
   */
  getTdhDay: async (signal?: AbortSignal): Promise<number | null> => {
    const day = await chainGatewayGet<{ readonly day: number } | null>(
      "/v1/tdh",
      { signal, query: HEAD, nullOn404: true }
    );
    return day?.day ?? null;
  },

  /**
   * The cluster's ballot in the poll, or null when it has none yet. The
   * ballots page by state key, `PollBallot[(pollId, cid)]` (family 0x060c,
   * then the poll id, then the cid), so a cursor just below the cid's key
   * lands on its ballot, however many the poll holds.
   */
  findPollBallot: async (
    pollId: Hex,
    cid: Hex,
    signal?: AbortSignal
  ): Promise<ChainPollBallot | null> => {
    const before = BigInt(cid) - 1n;
    const after =
      before < 0n
        ? undefined
        : `0x${POLL_BALLOT_FAMILY}${lower(pollId).slice(2)}${before
            .toString(16)
            .padStart(64, "0")}`;
    const rows = await chainGatewayGet<readonly ChainPollBallot[]>(
      `/v1/polls/${lower(pollId)}/ballots`,
      { signal, query: { ...HEAD, limit: 1, after } }
    );
    const row = rows[0];
    return row && lower(row.cid) === lower(cid) ? row : null;
  },

  /**
   * The wallet's leaf on one TDH day, or null when the day's list doesn't
   * hold it; undefined when this node no longer keeps that day (it keeps
   * the latest two).
   */
  getTdhDayWallet: async (
    day: number,
    wallet: Hex,
    signal?: AbortSignal
  ): Promise<ChainTdhLeaf | null | undefined> => {
    const before = BigInt(wallet) - 1n;
    const after = `0x${before.toString(16).padStart(40, "0")}`;
    const page = await chainGatewayGet<{
      readonly rows: readonly ChainTdhLeaf[];
    } | null>(`/v1/tdh/days/${day}/wallets`, {
      signal,
      query: { ...HEAD, after: before < 0n ? undefined : after, limit: 1 },
      nullOn404: true,
    });
    if (page === null) {
      return undefined;
    }
    const row = page.rows[0];
    return row && lower(row.wallet) === lower(wallet) ? row : null;
  },

  getTdhWallet: (wallet: Hex, signal?: AbortSignal) =>
    chainGatewayGet<ChainTdhWallet | null>(`/v1/tdh/wallets/${lower(wallet)}`, {
      signal,
      query: HEAD,
      nullOn404: true,
    }),

  /** The wave REP a principal gave (state matter 3). */
  getWaveRatingsByRater: (rater: Hex, signal?: AbortSignal) =>
    chainGatewayGet<readonly ChainWaveRating[]>(
      `/v1/ratings/by-rater/${lower(rater)}`,
      { signal, query: { ...HEAD, matter: "wave", limit: 1000 } }
    ),
};
