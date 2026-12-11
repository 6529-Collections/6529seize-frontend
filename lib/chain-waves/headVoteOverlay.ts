import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { waveMoveSignal } from "@/lib/waves-move/scope";
import { walletKey } from "./heldWrites";
import type * as headVotes from "./headVotes";
import { chainIdOf, LegacyObjectKind } from "./ids";
import type { InBlockRecord } from "./inBlock";

/**
 * The viewer's votes at the head of the 6529 Network, for the vote overlay
 * (./voteOverlay): read as an open wave's lists load, so a vote cast in
 * another browser or on another device shows at the next read, before
 * 6529.io's index has it.
 */

/**
 * How long a head vote shows at most after its read, and how long a wave's
 * decisions are kept before they are looked up again: the ten minutes the
 * overlay keeps a final vote, which takes its value from this.
 */
export const HEAD_VOTE_MS = 10 * 60 * 1000;

/**
 * How often one wave's head votes are read again as its lists load; a list
 * that loads within it gets one more read when it ends.
 */
const HEAD_READ_MS = 30 * 1000;

/** Waves whose head votes are read at once; the others wait their turn. */
const HEAD_READS_AT_ONCE = 2;

/**
 * The lists of an open wave, whose drops get head votes: its leaderboard,
 * a drop's own page and the wave's drop lists. A feed's or a profile's
 * drops, which span many waves, aren't read.
 */
export const HEAD_READ_KEYS: readonly unknown[] = [
  QueryKey.DROPS_LEADERBOARD,
  QueryKey.DROP,
  QueryKey.DROPS,
];

/** A plain object: not null and not an array. */
export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The viewer's vote a list shows on a drop, if it shows one. */
const listedVote = (value: Record<string, unknown>): number | undefined => {
  const context = value["context_profile_context"];
  return isRecord(context) && typeof context["rating"] === "number"
    ? context["rating"]
    : undefined;
};

/** A vote this browser keeps, as far as its height goes. */
interface KeptHeight {
  readonly dropId: string;
  readonly wallet: string | null;
  readonly height?: number | undefined;
}

/**
 * The drops in `value` whose wave moved to the 6529 Network, by wave id,
 * each with the viewer's vote the list shows. Chat drops stay on 6529.io,
 * so they are left out.
 */
function movedWaveDrops(
  value: unknown,
  out: Map<string, Map<string, number | undefined>>
): void {
  if (Array.isArray(value)) {
    for (const item of value) {
      movedWaveDrops(item, out);
    }
    return;
  }
  if (!isRecord(value)) {
    return;
  }
  for (const item of Object.values(value)) {
    movedWaveDrops(item, out);
  }
  const id = value["id"];
  const wave = value["wave"];
  if (
    typeof id === "string" &&
    value["drop_type"] !== "CHAT" &&
    isRecord(wave) &&
    typeof wave["id"] === "string" &&
    waveMoveSignal(wave) === true
  ) {
    const drops = out.get(wave["id"]) ?? new Map<string, number | undefined>();
    drops.set(id, listedVote(value));
    out.set(wave["id"], drops);
  }
}

/**
 * The newest block height of the viewer's own votes this browser holds, by
 * drop: followed ones a block holds, not refused (one whose block wasn't
 * kept is in none), and kept ones that say their height. A
 * vote kept before kept votes stored their height counts as older than any
 * head read; it goes ten minutes after final at most.
 */
export function ownVersions(
  records: readonly InBlockRecord[],
  kept: readonly KeptHeight[],
  viewer: string
): Map<string, number> {
  const mine = walletKey(viewer);
  const versions = new Map<string, number>();
  const put = (dropId: string, height: number) => {
    versions.set(dropId, Math.max(versions.get(dropId) ?? 0, height));
  };
  for (const record of records) {
    if (
      record.primaryType === "VoteSet" &&
      record.scope !== null &&
      record.phase === "in_block" &&
      record.resultName === null &&
      record.wallet === mine
    ) {
      put(record.scope, record.height);
    }
  }
  for (const vote of kept) {
    if (vote.height !== undefined && walletKey(vote.wallet) === mine) {
      put(vote.dropId, vote.height);
    }
  }
  return versions;
}

/** A vote shown from a head read. */
export interface HeadEntry extends headVotes.HeadVote {
  /** The decision it was read in. */
  readonly decisionId: string;
  /** When it was read (ms): it goes HEAD_VOTE_MS later at the latest. */
  readonly readAt: number;
  /**
   * Read as no vote where an earlier read of its decision had one: removed
   * (a vote of 0 removes it, and so does a block not kept), shown as 0.
   */
  readonly removed: boolean;
  /**
   * The list the read started from showed this amount too: a fresh list
   * showing another one is newer.
   */
  readonly asListed: boolean;
}

/** A wave's drops a read covers, each with the viewer's vote its list shows. */
type ListedDrops = ReadonlyMap<string, number | undefined>;

/** An entry a read of its decision held a vote on: the drop, the version. */
interface ReadVote {
  readonly dropId: string;
  readonly version: number;
}

/**
 * What the head reads keep: the votes shown by drop, the highest height
 * read per decision, and per decision the entries last read with a vote.
 */
interface HeadState {
  readonly head: Map<string, HeadEntry>;
  readonly heights: Map<string, number>;
  readonly known: Map<string, Map<string, ReadVote>>;
}

/** A read's drops: by entry id, and as their lists show them. */
interface ReadDrops {
  readonly dropOf: ReadonlyMap<string, string>;
  readonly drops: ListedDrops;
}

/** The reads a head read is made of, loaded with the first read. */
type HeadReaders = typeof headVotes;

/**
 * Applies reads of the viewer's votes in a wave's decisions to `head`, by
 * drop. A read stamped below the highest height already read for that
 * decision comes from a node behind and is left out, whatever it holds.
 * Then each vote the read holds is shown, and each entry an earlier read of
 * the decision held a vote on that this one doesn't is shown as removed.
 * `state.known` keeps those entries by decision, however long a head vote
 * lives.
 */
function applyHeadReads(
  state: HeadState,
  reads: readonly headVotes.DecisionRead[],
  drops: ListedDrops,
  nowMs: number
): void {
  const { head, heights, known } = state;
  const dropOf = new Map<string, string>();
  for (const dropId of drops.keys()) {
    const entryId = chainIdOf(dropId, LegacyObjectKind.ENTRY);
    if (entryId !== null) {
      dropOf.set(entryId, dropId);
    }
  }
  for (const read of reads) {
    const highest = heights.get(read.decisionId);
    const behind =
      read.height !== null && highest !== undefined && read.height < highest;
    if (!behind) {
      if (read.height !== null) {
        heights.set(read.decisionId, read.height);
      }
      const entries = known.get(read.decisionId) ?? new Map<string, ReadVote>();
      known.set(read.decisionId, entries);
      applyRemovalsRead(head, entries, read, nowMs);
      applyVotesRead(head, entries, read, { dropOf, drops }, nowMs);
    }
  }
}

/**
 * The votes one read holds. A stamped read (no older than any read of the
 * decision, which applyHeadReads checked) stands over the vote shown when
 * it was read at or after that vote's block: a lower version there is a
 * block not kept. An unstamped read stands only over an older version.
 */
function applyVotesRead(
  head: Map<string, HeadEntry>,
  entries: Map<string, ReadVote>,
  read: headVotes.DecisionRead,
  { dropOf, drops }: ReadDrops,
  nowMs: number
): void {
  for (const [entryId, vote] of read.votes) {
    const dropId = dropOf.get(entryId) ?? entries.get(entryId)?.dropId;
    if (dropId === undefined) {
      continue;
    }
    entries.set(entryId, { dropId, version: vote.version });
    const shown = head.get(dropId);
    const stands =
      shown === undefined ||
      (read.height === null
        ? vote.version >= shown.version
        : read.height >= shown.version);
    if (stands) {
      head.set(dropId, {
        ...vote,
        decisionId: read.decisionId,
        readAt: nowMs,
        removed: false,
        asListed: drops.get(dropId) === vote.amount,
      });
    }
  }
}

/**
 * The entries an earlier read of the decision held a vote on that a
 * stamped read, at or after that vote's block and with the voter's votes
 * listed, holds none of: removed, shown as 0 (a vote of 0 removes the
 * vote, and so does a block not kept). Whether or not a head vote for the
 * drop still lives.
 */
function applyRemovalsRead(
  head: Map<string, HeadEntry>,
  entries: Map<string, ReadVote>,
  read: headVotes.DecisionRead,
  nowMs: number
): void {
  const height = read.height;
  if (height === null || !read.listed) {
    return;
  }
  for (const [entryId, last] of entries) {
    if (!read.votes.has(entryId) && height >= last.version) {
      entries.delete(entryId);
      head.set(last.dropId, {
        amount: 0,
        version: height,
        decisionId: read.decisionId,
        readAt: nowMs,
        removed: true,
        asListed: false,
      });
    }
  }
}

/**
 * Puts the head votes that stand over `votes` (this browser's own, by
 * drop), first dropping each that is no newer than this browser's own vote
 * (`ownSeen`), that a list 6529.io sent shows (`indexed`), that matched
 * the list when read while a fresh list now shows another amount (that
 * list is newer), or that was read HEAD_VOTE_MS ago. A removal never takes away
 * a vote this browser holds: one not in a block yet is at no head.
 */
export function withHeadVotes(
  head: Map<string, HeadEntry>,
  votes: Map<string, number>,
  ownSeen: ReadonlyMap<string, number>,
  indexed: ReadonlyMap<string, number>,
  nowMs: number
): void {
  for (const [dropId, entry] of head) {
    if (
      entry.version <= (ownSeen.get(dropId) ?? -1) ||
      indexed.get(dropId) === entry.amount ||
      (entry.asListed && indexed.has(dropId)) ||
      nowMs - entry.readAt >= HEAD_VOTE_MS
    ) {
      head.delete(dropId);
    }
  }
  for (const [dropId, entry] of head) {
    if (!(entry.removed && votes.has(dropId))) {
      votes.set(dropId, entry.amount);
    }
  }
}

/**
 * The head reads of `viewer`'s votes in open waves. The identity is read
 * once, each wave's decisions once, and the votes in each decision on each
 * read. A wave is read at most once per HEAD_READ_MS, with one more read
 * when that ends if a list loaded meanwhile, and at most HEAD_READS_AT_ONCE
 * waves at a time. A read that fails keeps what was shown. `changed` hears
 * each read that applied.
 */
export function startHeadReads(
  viewer: string,
  head: Map<string, HeadEntry>,
  changed: () => void
) {
  const controller = new AbortController();
  const signal = controller.signal;
  let readers: Promise<HeadReaders> | null = null;
  let principal: Promise<Hex | null> | null = null;
  // Each wave's open decisions, read again HEAD_VOTE_MS after.
  const decisions = new Map<
    string,
    { readonly at: number; readonly open: Promise<readonly Hex[]> }
  >();
  const heights = new Map<string, number>();
  const known = new Map<string, Map<string, ReadVote>>();
  const readAt = new Map<string, number>();
  const later = new Map<string, Map<string, number | undefined>>();
  const trailing = new Map<string, ReturnType<typeof setTimeout>>();
  const queued: { readonly waveId: string; readonly drops: ListedDrops }[] = [];
  let running = 0;

  const load = (): Promise<HeadReaders> => {
    readers ??= import("./headVotes");
    return readers;
  };
  // A lookup that fails is forgotten, so the next read tries it again.
  const principalOf = (read: HeadReaders): Promise<Hex | null> => {
    principal ??= (async () => {
      try {
        return await read.readPrincipal(viewer, signal);
      } catch (error) {
        principal = null;
        throw error;
      }
    })();
    return principal;
  };
  const decisionsOf = (
    read: HeadReaders,
    waveId: string
  ): Promise<readonly Hex[]> => {
    const nowMs = Date.now();
    const cached = decisions.get(waveId);
    if (cached !== undefined && nowMs - cached.at < HEAD_VOTE_MS) {
      return cached.open;
    }
    const open = (async () => {
      try {
        return await read.readOpenDecisions(waveId, signal);
      } catch (error) {
        decisions.delete(waveId);
        throw error;
      }
    })();
    decisions.set(waveId, { at: nowMs, open });
    return open;
  };
  const readOne = async (waveId: string, drops: ListedDrops) => {
    const read = await load();
    const voter = await principalOf(read);
    if (voter === null) {
      return;
    }
    const open = await decisionsOf(read, waveId);
    const reads = await Promise.all(
      open.map((decisionId) =>
        read.readDecisionVotes(decisionId, voter, signal)
      )
    );
    if (!signal.aborted) {
      applyHeadReads({ head, heights, known }, reads, drops, Date.now());
      changed();
    }
  };
  const next = () => {
    while (running < HEAD_READS_AT_ONCE) {
      const item = queued.shift();
      if (item === undefined) {
        return;
      }
      const { waveId, drops } = item;
      running += 1;
      readOne(waveId, drops)
        .catch(() => undefined)
        .finally(() => {
          running -= 1;
          next();
        });
    }
  };
  const read = (waveId: string, drops: ListedDrops) => {
    if (signal.aborted) {
      return;
    }
    const nowMs = Date.now();
    const last = readAt.get(waveId);
    if (last !== undefined && nowMs - last < HEAD_READ_MS) {
      // Read again when the window ends, with every drop loaded meanwhile.
      const waiting =
        later.get(waveId) ?? new Map<string, number | undefined>();
      for (const [dropId, listed] of drops) {
        waiting.set(dropId, listed);
      }
      later.set(waveId, waiting);
      if (!trailing.has(waveId)) {
        trailing.set(
          waveId,
          setTimeout(
            () => {
              trailing.delete(waveId);
              const pending = later.get(waveId);
              later.delete(waveId);
              if (pending !== undefined) {
                read(waveId, pending);
              }
            },
            last + HEAD_READ_MS - nowMs
          )
        );
      }
      return;
    }
    readAt.set(waveId, nowMs);
    queued.push({ waveId, drops: new Map(drops) });
    next();
  };
  return {
    /** Reads the open waves' drops in `data`, the lists they came from. */
    readFrom: (data: readonly unknown[]) => {
      const waves = new Map<string, Map<string, number | undefined>>();
      for (const item of data) {
        movedWaveDrops(item, waves);
      }
      for (const [waveId, drops] of waves) {
        read(waveId, drops);
      }
    },
    /** Forgets reads older than a window, so the maps don't grow for good. */
    prune: (nowMs: number) => {
      for (const [waveId, at] of readAt) {
        if (nowMs - at >= HEAD_READ_MS && !trailing.has(waveId)) {
          readAt.delete(waveId);
        }
      }
    },
    stop: () => {
      controller.abort();
      for (const timer of trailing.values()) {
        clearTimeout(timer);
      }
      trailing.clear();
      queued.length = 0;
    },
  };
}
