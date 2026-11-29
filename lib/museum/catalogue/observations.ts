import { asRecord, bodyOf, familyOf, museumExt } from "@/lib/museum/onchain/fields";
import { isoDate, numberOf, stringOf, type Rec } from "./recordFields";
import type { DecisionOutcome } from "./types";

/* Wave observations and the source IDs records cite. */

export interface Observation {
  readonly record: Rec;
  readonly serial: string | null;
  readonly voters: number | null;
  readonly outcome: DecisionOutcome | null;
  readonly date: string | null;
  readonly waveUrl: string | null;
}

export function observationOf(record: Rec): Observation | null {
  if (familyOf(record) !== "PRV_OBSERVATION" || record.profile?.kind !== "api_status") {
    return null;
  }
  const body = bodyOf(record);
  const result = asRecord(body["result"]) ?? {};
  const status = stringOf(result["source_status"] ?? result["drop_type"] ?? result["status"]);
  let outcome: DecisionOutcome | null = null;
  if (status !== null) {
    const value = status.toUpperCase();
    if (value === "WINNER" || value === "ADOPTED" || value === "DECIDED") outcome = "adopted";
    else if (value === "LOST" || value === "NOT_ADOPTED" || value === "REJECTED") outcome = "notAdopted";
    else if (value === "PARTICIPATORY" || value === "OPEN" || value === "VOTING") outcome = "open";
  }
  const target = stringOf(body["target"]);
  return {
    record,
    serial: numberOf(result["serial_no"])?.toString() ?? stringOf(result["serial_no"]),
    voters: numberOf(result["rater_count"] ?? result["voters"]),
    outcome,
    date: isoDate(body["observed_to"] ?? body["observed_from"]),
    waveUrl: target?.startsWith("https://6529.io/") === true ? target : null,
  };
}

/** Local IDs a record names in its Museum source lists. */
export function sourceIds(record: Rec): Set<string> {
  const ids = new Set<string>();
  const collect = (value: unknown) => {
    if (typeof value === "string") ids.add(value);
    else if (Array.isArray(value)) value.forEach(collect);
    else {
      const object = asRecord(value);
      if (object !== null) {
        for (const [key, item] of Object.entries(object)) {
          const named = key === "source_record_ids" || key === "entity_ids" || key === "local_id";
          if (named || typeof item === "object") collect(item);
        }
      }
    }
  };
  collect(museumExt(record));
  return ids;
}
