import {
  asRecord,
  bodyOf,
  familyOf,
  museumExt,
} from "@/lib/museum/onchain/fields";
import {
  isoDate,
  localIdOf,
  numberOf,
  stringOf,
  type Rec,
} from "./recordFields";
import type { CatalogueTally, CatalogueVote, DecisionOutcome } from "./types";

/* Wave observations, vote tallies and the source IDs records cite. */

export interface Observation {
  readonly record: Rec;
  readonly serial: string | null;
  readonly voters: number | null;
  readonly outcome: DecisionOutcome | null;
  /** The vote's decision time (`result.decision_time`), never the time it was read. */
  readonly date: string | null;
  readonly waveUrl: string | null;
}

/**
 * A Wave status observation (`<decision>.API-01`): its outcome, voters and
 * decision time. Null for any other record, a vote tally included: a tally
 * shares the `api_status` kind but is never a decision's status, nor a
 * decision of its own.
 */
export function observationOf(record: Rec): Observation | null {
  if (
    familyOf(record) !== "PRV_OBSERVATION" ||
    record.profile?.kind !== "api_status" ||
    isVoteTally(record)
  ) {
    return null;
  }
  const body = bodyOf(record);
  const result = asRecord(body["result"]) ?? {};
  const status = stringOf(
    result["source_status"] ?? result["drop_type"] ?? result["status"]
  );
  let outcome: DecisionOutcome | null = null;
  if (status !== null) {
    const value = status.toUpperCase();
    if (value === "WINNER" || value === "ADOPTED" || value === "DECIDED")
      outcome = "adopted";
    else if (
      value === "LOST" ||
      value === "NOT_ADOPTED" ||
      value === "REJECTED"
    )
      outcome = "notAdopted";
    else if (
      value === "PARTICIPATORY" ||
      value === "OPEN" ||
      value === "VOTING"
    )
      outcome = "open";
  }
  const target = stringOf(body["target"]);
  // Release 2 names the serial `serial_no` and the voters `rater_count`;
  // release 3 `wave_serial`, `raters_count` (decisions) or `voter_count`
  // (open-call selections), and adds the decision time.
  const serial = result["serial_no"] ?? result["wave_serial"];
  return {
    record,
    serial: numberOf(serial)?.toString() ?? stringOf(serial),
    voters: numberOf(
      result["rater_count"] ??
        result["raters_count"] ??
        result["voter_count"] ??
        result["voters"]
    ),
    outcome,
    // When the vote was decided; the observed time is only when it was read.
    date: isoDate(result["decision_time"]),
    waveUrl: target?.startsWith("https://6529.io/") === true ? target : null,
  };
}

/** The method a vote tally names: the Wave's votes read back voter by voter. */
const TALLY_METHOD = "wave_vote_tally_readback";
/** A vote tally's local ID: `<decision local id>.TALLY-<NN>`. */
const TALLY_LOCAL_ID = /^(.+)\.TALLY-\d+$/u;
const WALLET = /^0x[0-9a-fA-F]{40}$/u;
const DIRECTIONS = new Map<string, CatalogueVote["direction"]>([
  ["for", "for"],
  ["against", "against"],
  ["withdrawn", "withdrawn"],
]);

/** A key the object holds itself, never one it inherits. */
function own(
  object: Readonly<Record<string, unknown>> | null,
  key: string
): unknown {
  return object !== null && Object.hasOwn(object, key)
    ? object[key]
    : undefined;
}

function integerOf(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value)
    ? value
    : null;
}

function countOf(value: unknown): number | null {
  const count = integerOf(value);
  return count !== null && count >= 0 ? count : null;
}

/**
 * Whether a record is a vote tally: an observation that names the tally's
 * method, or whose local ID is `<decision>.TALLY-NN`. A malformed tally is
 * still one, so it never stands for a Wave status.
 */
export function isVoteTally(record: Rec): boolean {
  if (familyOf(record) !== "PRV_OBSERVATION") return false;
  const method = asRecord(own(bodyOf(record), "method"));
  return (
    own(method, "name") === TALLY_METHOD ||
    TALLY_LOCAL_ID.test(localIdOf(record) ?? "")
  );
}

/** A vote tally, as read from its record. */
export interface VoteTally {
  readonly record: Rec;
  /** The decision's local ID that the tally's own `<decision>.TALLY-NN` local ID names. */
  readonly decisionLocalId: string | null;
  readonly vote: Omit<CatalogueTally, "proof">;
}

function voteOf(value: unknown): CatalogueVote | null {
  const item = asRecord(value);
  const direction = own(item, "direction");
  const known =
    typeof direction === "string" ? DIRECTIONS.get(direction) : undefined;
  const counted = countOf(own(item, "counted"));
  const cast = countOf(own(item, "cast"));
  const handle = stringOf(own(item, "handle"));
  const wallet = stringOf(own(item, "primary_wallet"));
  const walletOk = wallet !== null && WALLET.test(wallet);
  if (
    known === undefined ||
    counted === null ||
    cast === null ||
    (known === "withdrawn" && (counted !== 0 || cast !== 0)) ||
    (handle === null && !walletOk)
  ) {
    return null;
  }
  return {
    profileId: stringOf(own(item, "profile_id")),
    handle,
    wallet: walletOk ? wallet : null,
    direction: known,
    counted,
    cast,
    lastVotedAt: isoDate(own(item, "last_voted_at")),
  };
}

/**
 * An approval Wave's rule (`type` `APPROVE`): the TDH a proposal's vote
 * must reach (`winning_threshold`) and how long it must hold it
 * (`winning_threshold_min_duration_ms`). Null for a ranking Wave or when
 * either figure is missing or not a positive whole number.
 */
function thresholdOf(
  wave: Readonly<Record<string, unknown>> | null
): CatalogueTally["threshold"] {
  if (own(wave, "type") !== "APPROVE") return null;
  const tdh = countOf(own(wave, "winning_threshold"));
  const holdMs = countOf(own(wave, "winning_threshold_min_duration_ms"));
  return tdh === null || holdMs === null || tdh === 0 || holdMs === 0
    ? null
    : { tdh, holdMs };
}

function sumOf(
  votes: readonly CatalogueVote[],
  direction: CatalogueVote["direction"]
): number {
  return votes
    .filter((vote) => vote.direction === direction)
    .reduce((total, vote) => total + vote.counted, 0);
}

/**
 * A vote tally (`<decision>.TALLY-NN`, method `wave_vote_tally_readback`):
 * the Wave's votes on a decision, voter by voter. Null for any other record,
 * and for a tally that is malformed: no read time, a missing or non-integer
 * figure, a vote that names neither handle nor wallet, a `for` or `against`
 * that is not the sum of its votes, or a stored total that does not differ
 * from the list's by `list_minus_vote_total`. The list is sorted by TDH
 * counted, largest first.
 */
export function tallyOf(record: Rec): VoteTally | null {
  if (
    familyOf(record) !== "PRV_OBSERVATION" ||
    record.profile?.kind !== "api_status"
  ) {
    return null;
  }
  const body = bodyOf(record);
  if (own(asRecord(own(body, "method")), "name") !== TALLY_METHOD) return null;
  const result = asRecord(own(body, "result"));
  const list = own(result, "voters");
  if (!Array.isArray(list)) return null;
  const parsed = list.map((item) => voteOf(item));
  const votes = parsed.filter((vote): vote is CatalogueVote => vote !== null);
  const voters = countOf(own(result, "voter_count"));
  const tdhFor = countOf(own(result, "for"));
  const tdhAgainst = countOf(own(result, "against"));
  const storedTotal = integerOf(own(result, "vote_total"));
  const listMinusStored = integerOf(own(result, "list_minus_vote_total"));
  const votingOpen = own(result, "voting_open");
  const readAt =
    isoDate(own(body, "observed_to")) ?? isoDate(own(body, "observed_from"));
  if (
    readAt === null ||
    votes.length !== parsed.length ||
    voters === null ||
    tdhFor === null ||
    tdhAgainst === null ||
    storedTotal === null ||
    listMinusStored === null ||
    typeof votingOpen !== "boolean" ||
    sumOf(votes, "for") !== tdhFor ||
    sumOf(votes, "against") !== tdhAgainst ||
    tdhFor - tdhAgainst - storedTotal !== listMinusStored
  ) {
    return null;
  }
  const wave = asRecord(own(result, "wave"));
  const timeLock = countOf(own(wave, "time_lock_ms"));
  return {
    record,
    decisionLocalId: TALLY_LOCAL_ID.exec(localIdOf(record) ?? "")?.[1] ?? null,
    vote: {
      proposedAt: isoDate(own(result, "proposed_at")),
      decidedAt: isoDate(own(result, "decision_time")),
      votingOpen,
      readAt,
      voters,
      tdhFor,
      tdhAgainst,
      storedTotal,
      listMinusStored,
      timeLockMs: timeLock === 0 ? null : timeLock,
      threshold: thresholdOf(wave),
      votes: [...votes].sort((left, right) => right.counted - left.counted),
    },
  };
}

const sourceCache = new WeakMap<Rec, Set<string>>();

/** Local IDs a record names in its Museum source lists (computed once per record). */
export function sourceIds(record: Rec): Set<string> {
  const cached = sourceCache.get(record);
  if (cached !== undefined) return cached;
  const ids = collectSourceIds(record);
  sourceCache.set(record, ids);
  return ids;
}

function collectSourceIds(record: Rec): Set<string> {
  const ids = new Set<string>();
  const collect = (value: unknown) => {
    if (typeof value === "string") ids.add(value);
    else if (Array.isArray(value)) value.forEach(collect);
    else {
      const object = asRecord(value);
      if (object !== null) {
        for (const [key, item] of Object.entries(object)) {
          const named =
            key === "source_record_ids" ||
            key === "entity_ids" ||
            key === "local_id";
          if (named || typeof item === "object") collect(item);
        }
      }
    }
  };
  collect(museumExt(record));
  return ids;
}
