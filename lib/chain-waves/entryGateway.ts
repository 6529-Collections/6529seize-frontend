import type { Hex } from "viem";
import {
  ChainGatewayError,
  chainGateway,
  chainGatewayGet,
} from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { wavesGateway, type ChainDecision, type ChainEntry } from "./gateway";
import {
  chainIdOf,
  isChainId,
  LegacyObjectKind,
  resolveEntry,
  resolveWave,
} from "./ids";

/**
 * The reads an entry needs beyond gateway.ts (the gateway's decisions
 * routes): a decision by its chain id or its 6529.io competition id, and a
 * wave's decisions. At the head, as every write's reads are. An imported object's
 * chain id is derived here (ids.ts), and every answer an entry or a
 * withdrawal builds on must name the id asked for, so a gateway can't point
 * a signature at another object.
 */

const HEAD = { at: "head" } as const;
const lower = (value: string): string => value.toLowerCase();
/** The gateway's largest page. */
const WAVE_DECISIONS_PAGE = 500;
/**
 * A wave holds at most maxDecisionsPerWave (64 at rule version 7, 1,024 at
 * most) decisions that aren't archived; archived ones stay listed. Ten
 * pages leave room for years of archived ones.
 */
const WAVE_DECISIONS_PAGES = 10;

export const entryGateway = {
  /**
   * A wave's decisions, every status, ascending by id. The route pages with
   * `after` set to the last decisionId read. chainGatewayGet gives a page's
   * rows without the envelope's `next`, so a full page is followed from its
   * last id, and a page that doesn't move on ends the list.
   */
  getWaveDecisions: async (
    waveId: Hex,
    signal?: AbortSignal
  ): Promise<readonly ChainDecision[]> => {
    const decisions: ChainDecision[] = [];
    let after: string | undefined;
    for (let page = 0; page < WAVE_DECISIONS_PAGES; page += 1) {
      const rows = await chainGatewayGet<readonly ChainDecision[]>(
        `/v1/waves/${lower(waveId)}/decisions`,
        { signal, query: { ...HEAD, limit: WAVE_DECISIONS_PAGE, after } }
      );
      decisions.push(...rows);
      const last = rows.at(-1)?.decisionId;
      if (
        rows.length < WAVE_DECISIONS_PAGE ||
        last === undefined ||
        lower(last) === after
      ) {
        return decisions;
      }
      after = lower(last);
    }
    throw new ChainOperationError(
      "rejected",
      "This wave has more decisions than this page reads. Submit from the decision's own page."
    );
  },
};

const NOT_ON_CHAIN = "This decision isn't on the 6529 Network.";
const OTHER_OBJECT =
  "The 6529 Network gateway answered for a different object. Nothing was signed.";
const JUST_EDITED = "This entry was just edited. Try again in a moment.";

/** A config value (a decimal string or a number) as a number; 0 if neither. */
const asNumber = (value: unknown): number => {
  const parsed =
    typeof value === "string" || typeof value === "number"
      ? Number(value)
      : Number.NaN;
  return Number.isFinite(parsed) ? parsed : 0;
};

/** Whether the decision's entry window holds `nowMs` (end 0: no end). */
export function isTakingEntries(
  decision: ChainDecision,
  nowMs: number
): boolean {
  const start = asNumber(decision.config["participationStart"]);
  const end = asNumber(decision.config["participationEnd"]);
  return start <= nowMs && (end === 0 || nowMs <= end);
}

/**
 * Throws a short message when the chain would refuse an entry or a
 * withdrawal in this decision now (P61 1.16 4.6 checks 2 and 4).
 */
export function assertDecisionOpen(decision: ChainDecision): void {
  if (decision.status !== "published") {
    throw new ChainOperationError(
      "rejected",
      "This decision isn't taking entries on the 6529 Network."
    );
  }
  if (decision.due) {
    throw new ChainOperationError(
      "rejected",
      "This decision's result hasn't been counted yet. Anyone can count it with Count the result on the decision."
    );
  }
}

/**
 * A decision by its chain id or its 6529.io competition id (whose import's
 * id derives from it), checked against the answer.
 */
export async function getCheckedDecision(
  id: string,
  signal?: AbortSignal
): Promise<ChainDecision> {
  const chainId = chainIdOf(id, LegacyObjectKind.DECISION);
  const found =
    chainId === null ? null : await wavesGateway.getDecision(chainId, signal);
  if (chainId === null || found === null) {
    throw new ChainOperationError("rejected", NOT_ON_CHAIN);
  }
  if (lower(found.decisionId) !== chainId) {
    throw new ChainOperationError("draft_mismatch", OTHER_OBJECT);
  }
  return found;
}

/**
 * The `chain_id` 6529.io's API gives a competition or a wave, when it gives a
 * well-formed one. A decision made on the 6529 Network has no UUID to derive
 * its chain id from, so the API names it. Absent (before the API sends it)
 * or null, the id is derived as before.
 */
export function apiChainId(record: unknown): Hex | null {
  const value =
    typeof record === "object" && record !== null
      ? (record as { readonly chain_id?: unknown }).chain_id
      : undefined;
  return typeof value === "string" && isChainId(value)
    ? (lower(value) as Hex)
    : null;
}

const ZERO_ID = /^0x0{64}$/i;
/** Pages of an author's entries the entry limit's count reads, 500 each. */
const AUTHOR_ENTRY_PAGES = 10;
const AUTHOR_ENTRY_PAGE = 500;

/**
 * The decision's submit group, or null when everyone may enter. The
 * gateway's decision names it (`submitGroup`: a GroupRef, version 0
 * following the group's current version); ChainDecision doesn't type it.
 */
function submitGroupOf(
  decision: ChainDecision
): { readonly groupId: Hex; readonly version: number } | null {
  const group = (decision as unknown as { readonly submitGroup?: unknown })
    .submitGroup;
  if (typeof group !== "object" || group === null) {
    return null;
  }
  const { groupId, version } = group as {
    readonly groupId?: unknown;
    readonly version?: unknown;
  };
  if (
    typeof groupId !== "string" ||
    !isChainId(groupId) ||
    ZERO_ID.test(groupId)
  ) {
    return null;
  }
  return {
    groupId: lower(groupId) as Hex,
    version: typeof version === "number" ? version : 0,
  };
}

/**
 * `read`'s answer, or null when the gateway can't answer it: a 404, a 5xx
 * (a group whose rule reads a TDH day the node hasn't copied yet answers
 * 503) or no answer at all. Other refusals, and a read the caller
 * cancelled, still throw.
 */
async function unlessUnanswered<T>(
  read: () => Promise<T>,
  signal?: AbortSignal
): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    if (
      signal?.aborted !== true &&
      error instanceof ChainGatewayError &&
      (error.status === 0 || error.status === 404 || error.status >= 500)
    ) {
      return null;
    }
    throw error;
  }
}

/**
 * Whether the author is in the group, or null when the gateway can't say.
 * Wave settings check the admin group with it too.
 */
export async function isGroupMember(
  group: { readonly groupId: Hex; readonly version: number },
  author: Hex,
  signal?: AbortSignal
): Promise<boolean | null> {
  const answer = await unlessUnanswered(
    () =>
      chainGatewayGet<{
        readonly groupId?: string;
        readonly principalId?: string;
        readonly member?: unknown;
      } | null>(`/v1/groups/${group.groupId}/members/${lower(author)}`, {
        signal,
        query: { ...HEAD, version: group.version },
        nullOn404: true,
      }),
    signal
  );
  if (answer === null || typeof answer.member !== "boolean") {
    return null;
  }
  if (
    lower(answer.groupId ?? "") !== group.groupId ||
    lower(answer.principalId ?? "") !== lower(author)
  ) {
    throw new ChainOperationError("draft_mismatch", OTHER_OBJECT);
  }
  return answer.member;
}

/**
 * How many of the author's entries in the decision are in the running,
 * counted up to `atLeast`: the reads stop once that many are found. Null
 * when the gateway can't answer a page before then.
 */
async function activeEntriesOf(
  author: Hex,
  decisionId: Hex,
  atLeast: number,
  signal?: AbortSignal
): Promise<number | null> {
  let count = 0;
  let after: string | undefined;
  for (let page = 0; page < AUTHOR_ENTRY_PAGES; page += 1) {
    const rows = await unlessUnanswered(
      () =>
        chainGatewayGet<readonly ChainEntry[]>(
          `/v1/entries/by-author/${lower(author)}`,
          { signal, query: { ...HEAD, limit: AUTHOR_ENTRY_PAGE, after } }
        ),
      signal
    );
    if (rows === null) {
      return null;
    }
    count += rows.filter(
      (entry) =>
        entry.status === "active" &&
        lower(entry.decisionId) === lower(decisionId) &&
        lower(entry.author) === lower(author)
    ).length;
    const last = rows.at(-1)?.entryId;
    if (
      count >= atLeast ||
      rows.length < AUTHOR_ENTRY_PAGE ||
      last === undefined ||
      lower(last) === after
    ) {
      return count;
    }
    after = lower(last);
  }
  return count;
}

/**
 * Throws a short message when the author isn't in the decision's submit
 * group, which an entry and an edit both need (SUBMISSION_EDIT check 9).
 * When the gateway can't answer, the chain decides.
 */
export async function assertInSubmitGroup(
  decision: ChainDecision,
  author: Hex,
  signal?: AbortSignal
): Promise<void> {
  const group = submitGroupOf(decision);
  if (
    group !== null &&
    (await isGroupMember(group, author, signal)) === false
  ) {
    throw new ChainOperationError(
      "rejected",
      "You aren't in the group that can enter this decision."
    );
  }
}

/**
 * Throws a short message when the chain would refuse the author's entry in
 * this decision (P61 1.16 4.6 checks 6 and 7): the author isn't in its
 * submit group, or already has as many entries in the running as it allows.
 * The chain refuses those only once the entry is in a block, and takes the
 * fee, so they are read before anything is signed. When the gateway can't
 * answer a read (a 404, a 5xx or no answer), that check is skipped: the
 * entry goes on to the wallet's prompt and the chain decides. Any other
 * refusal of a read stops the entry.
 */
export async function assertCanSubmit(
  decision: ChainDecision,
  author: Hex,
  signal?: AbortSignal
): Promise<void> {
  await assertInSubmitGroup(decision, author, signal);
  const limit = asNumber(decision.config["maxEntriesPerAuthor"]);
  const active =
    limit > 0
      ? await activeEntriesOf(author, decision.decisionId, limit, signal)
      : null;
  if (active !== null && active >= limit) {
    throw new ChainOperationError(
      "rejected",
      limit === 1
        ? "You already have an entry in this decision, the most it allows."
        : `You already have ${limit} entries in this decision, the most it allows.`
    );
  }
}

/** Throws unless the decision is in the wave 6529.io's `waveId` names. */
function assertDecisionInWave(decision: ChainDecision, waveId: string): void {
  const wave = chainIdOf(waveId, LegacyObjectKind.WAVE);
  if (wave !== null && lower(decision.waveId) !== wave) {
    throw new ChainOperationError(
      "rejected",
      "This decision isn't in this wave on the 6529 Network."
    );
  }
}

/**
 * The decision an entry goes to: the 6529.io competition's when the wave
 * shows one (by the `chain_id` 6529.io's API gives it, else by its id),
 * else the wave's one published decision (the one taking entries now, when
 * it has several). Either must be in `waveId`'s wave.
 */
export async function resolveEntryDecision(
  input: {
    readonly waveId: string;
    readonly competitionId: string | null;
    readonly competitionChainId?: Hex | null | undefined;
  },
  signal?: AbortSignal,
  nowMs: number = Date.now()
): Promise<ChainDecision> {
  if (input.competitionId !== null) {
    const decision = await getCheckedDecision(
      input.competitionChainId ?? input.competitionId,
      signal
    );
    assertDecisionInWave(decision, input.waveId);
    return decision;
  }
  const wave = await resolveWave(input.waveId, signal);
  const decisions = await entryGateway.getWaveDecisions(wave.waveId, signal);
  const published = decisions.filter(
    (decision) =>
      decision.status === "published" &&
      lower(decision.waveId) === lower(wave.waveId)
  );
  const open =
    published.length > 1
      ? published.filter((decision) => isTakingEntries(decision, nowMs))
      : published;
  const [only, ...rest] = open;
  if (only === undefined) {
    throw new ChainOperationError(
      "rejected",
      "This wave has no decision taking entries on the 6529 Network."
    );
  }
  if (rest.length > 0) {
    throw new ChainOperationError(
      "rejected",
      "This wave has more than one open decision. Submit from the decision's own page."
    );
  }
  return only;
}

/** chain-state `family::ENTRY_EDITED_TO` (rule version 17), as a key starts. */
const ENTRY_EDITED_TO_FAMILY = "0617";
/**
 * The most EntryEditedTo records followed from one entry. An entry's edits
 * all fall in the 15 minutes after its first submission, so a real chain is
 * far shorter; the bound keeps a gateway from leading the page on.
 */
const MAX_EDIT_LINKS = 64;

/**
 * What replaced an edited entry, `EntryEditedTo[entryId].next` (family
 * 0x0617, P61 "Submission edits: rule version 17"), at the head; null when
 * no edit replaced it. The record must be the one asked for.
 */
async function readEntryEditedTo(
  entryId: Hex,
  signal?: AbortSignal
): Promise<Hex | null> {
  if (!isChainId(entryId)) {
    throw new RangeError("entryId is not a chain id");
  }
  const key = `0x${ENTRY_EDITED_TO_FAMILY}${lower(entryId).slice(2)}`;
  const record = await chainGateway.getState(key as Hex, signal);
  if (lower(record.key) !== key) {
    throw new ChainOperationError("draft_mismatch", OTHER_OBJECT);
  }
  const next = record.valueFields?.["next"];
  if (next === undefined || next === null) {
    return null;
  }
  if (typeof next !== "string" || !isChainId(next) || ZERO_ID.test(next)) {
    throw new ChainOperationError("draft_mismatch", OTHER_OBJECT);
  }
  return lower(next) as Hex;
}

/**
 * The latest version of an entry: its EntryEditedTo records followed, one
 * read a step, until an entry has none (e to e' to e''). `versions` lists
 * every entry after the first, in order; `latest` is the last of them, or
 * the entry itself when no edit replaced it. A link back to an entry
 * already read, or a chain longer than any edit window holds, stops it.
 */
async function latestEntryVersion(
  entryId: Hex,
  signal?: AbortSignal
): Promise<{ readonly latest: Hex; readonly versions: readonly Hex[] }> {
  const seen = new Set<string>([lower(entryId)]);
  const versions: Hex[] = [];
  let current = lower(entryId) as Hex;
  for (let step = 0; step < MAX_EDIT_LINKS; step += 1) {
    const next = await readEntryEditedTo(current, signal);
    if (next === null) {
      return { latest: current, versions };
    }
    if (seen.has(next)) {
      break;
    }
    seen.add(next);
    versions.push(next);
    current = next;
  }
  throw new ChainOperationError(
    "rejected",
    "This entry's versions couldn't be read from the 6529 Network."
  );
}

/**
 * A drop's entry and its versions on the 6529 Network. 6529.io keeps one
 * drop for an edited entry, under the first version's id, and shows the
 * latest version there. `first` is the entry the drop's id names; once an
 * edit replaced it, its EntryEditedTo records lead to `latest` (e to e' to
 * e''), and `edited` lists the versions an edit replaced, in order. An
 * entry never edited costs no extra read.
 */
interface EntryVersions {
  readonly first: ChainEntry;
  readonly latest: ChainEntry;
  readonly edited: readonly Hex[];
}

export async function readEntryVersions(
  dropId: string,
  signal?: AbortSignal
): Promise<EntryVersions> {
  const first = await resolveEntry(dropId, signal);
  if (first.status !== "edited") {
    return { first, latest: first, edited: [] };
  }
  const { latest, versions } = await latestEntryVersion(first.entryId, signal);
  const found = await wavesGateway.getEntry(latest, signal);
  // An edit keeps the entry's decision and author, so a latest version in
  // another decision or by another author is a different object.
  if (
    found === null ||
    lower(found.entryId) !== lower(latest) ||
    lower(found.decisionId) !== lower(first.decisionId) ||
    lower(found.author) !== lower(first.author)
  ) {
    throw new ChainOperationError("draft_mismatch", OTHER_OBJECT);
  }
  // Another edit replaced it between the reads: it isn't the latest now,
  // and a new read finds the one that is.
  if (found.status === "edited") {
    throw new ChainOperationError("rejected", JUST_EDITED);
  }
  return {
    first,
    latest: found,
    edited: [first.entryId, ...versions.slice(0, -1)].map(
      (id) => lower(id) as Hex
    ),
  };
}

/**
 * The entry a drop is now: its latest version (readEntryVersions). A vote,
 * a withdrawal or another edit from the drop acts on it.
 */
export const resolveLatestEntry = async (
  dropId: string,
  signal?: AbortSignal
): Promise<ChainEntry> => (await readEntryVersions(dropId, signal)).latest;
