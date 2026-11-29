import {
  asRecord,
  bodyOf,
  familyOf,
  museumExt,
} from "@/lib/museum/onchain/fields";
import { isoDate, numberOf, stringOf, type Rec } from "./recordFields";
import type { DecisionOutcome } from "./types";

/* Wave observations and the source IDs records cite. */

export interface Observation {
  readonly record: Rec;
  readonly serial: string | null;
  readonly voters: number | null;
  readonly outcome: DecisionOutcome | null;
  /** The vote's decision time (`result.decision_time`), never the time it was read. */
  readonly date: string | null;
  readonly waveUrl: string | null;
}

export function observationOf(record: Rec): Observation | null {
  if (
    familyOf(record) !== "PRV_OBSERVATION" ||
    record.profile?.kind !== "api_status"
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
