import type { Hex } from "viem";
import { bodyOf, familyOf, identifiersOf } from "@/lib/museum/onchain/fields";
import type { OnchainMuseumView } from "@/lib/museum/onchain/presentation";
import { hexOf, isoDate, proofOf, uniqueBy, type Rec } from "./recordFields";
import type { CatalogueRecordLine, PathStep } from "./types";

/* --------------------------------------------------------------- events */

const EVENT_STEPS: Record<string, PathStep["step"]> = {
  sale: "paid",
  payment: "paid",
  mint: "minted",
  transfer: "received",
};

/** The transaction an event names: `body.transaction`, `body.tx_hash` or a CAIP-style id. */
function eventTransaction(record: Rec): Hex | null {
  const body = bodyOf(record);
  const direct = hexOf(body["transaction"] ?? body["tx_hash"] ?? body["transaction_hash"]);
  if (direct !== null) return direct;
  const fromIds = identifiersOf(record, "tx_hash")[0] ?? identifiersOf(record, "transaction")[0];
  return hexOf(fromIds);
}

/**
 * Paid, Minted and Received steps from the PRV_EVENT records about an
 * acquisition or its works (release 3 publishes them; release 2 has none).
 * One step per event; the Record block keeps every event's proof.
 */
export function eventSteps(view: OnchainMuseumView, subjects: readonly Rec[]): PathStep[] {
  const events = uniqueBy(
    subjects
      .flatMap((subject) => view.recordsAbout(subject))
      .filter((record) => familyOf(record) === "PRV_EVENT"),
    (record) => record.subjectId
  );
  return events
    .map((record): PathStep | null => {
      const step = EVENT_STEPS[record.profile?.kind ?? ""];
      if (step === undefined) return null;
      const body = bodyOf(record);
      return {
        step,
        date: isoDate(body["timestamp"] ?? body["date"] ?? record.profile?.effectiveAt ?? null),
        evidence: null,
        transactionHash: eventTransaction(record),
      };
    })
    .filter((step): step is PathStep => step !== null);
}

/** The Record block's lines: observations, events and rights about the subjects. */
export function recordLinesFor(view: OnchainMuseumView, subjects: readonly Rec[]): CatalogueRecordLine[] {
  return uniqueBy(
    subjects
      .flatMap((subject) => view.recordsAbout(subject))
      .filter((record) => {
        const family = familyOf(record);
        return family === "PRV_OBSERVATION" || family === "PRV_EVENT" || family === "PRV_RIGHTS";
      }),
    (record) => record.subjectId
  ).map((record) => ({
    label: view.kindOf(record),
    date: isoDate(record.profile?.effectiveAt ?? null),
    proof: proofOf(record),
    text: null,
  }));
}
