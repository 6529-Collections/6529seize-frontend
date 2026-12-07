import { hasFunding } from "@/app/museum/network/acquisitions/_components/acquisitionData";
import { isoDay } from "@/components/museum/catalogue/museumDate";
import { asRecord, bodyOf, bodyText } from "@/lib/museum/onchain/fields";
import type { OnchainMuseumRecord } from "@/lib/museum/onchain/museum";
import { etherFromWei } from "@/lib/museum/squiggle/format";
import {
  evidenceOf,
  isoDate,
  numberOf,
  stringOf,
} from "@/lib/museum/catalogue/recordFields";
import type {
  Catalogue,
  CatalogueAcquisition,
  CatalogueDecision,
  CatalogueLink,
  CatalogueRecordLine,
  CatalogueWork,
  PathStep,
} from "@/lib/museum/catalogue/types";

/** The Museum's Chromie Squiggle #6529 in the catalogue. */
export const MUSEUM_SQUIGGLE_WORK_ID = "6529NM-W-0060";

/** Token 6529's hash on the Art Blocks contract, for drawing it when the catalogue has no still. */
export const MUSEUM_SQUIGGLE_HASH =
  "0xa26445775f4debf15cab60ab2ef32ddb926e21464e72e8360555e801a24bcaf3";

/**
 * Days the Museum's records state and the catalogue does not hold, all from
 * the chronology of lot 6529NM.2026.006 ("Chromie Squiggle #6529: sources
 * and chronology", the Record on the acquisition page). Every other date in
 * the room is read from the catalogue.
 */
export const RECORD_DAYS = {
  /** RegularDad's Main Stage submission (Main Stage serial 1400081). */
  proposal: "2026-09-06",
  /** SquiggleDAO's offer to help choose (Main Stage serial 1437286). */
  offer: "2026-09-15",
  /** The purchase discussion's vote: RegularDad and SquiggleDAO choose together. */
  discussion: "2026-09-27",
  /** SquiggleDAO proposes #6529; MadaCollects offers 0.5 ETH. */
  choice: "2026-10-15",
  /**
   * The holder accepts 3.01 ETH (purchase Wave serials 1531957, 1531966);
   * SquiggleDAO's report of it came at 14:00 UTC.
   */
  price: "2026-10-16T14:00:00Z",
  /** The art discussion's vote closes on THE VAULT, at 03:59 UTC. */
  art: "2026-10-16T03:59:00Z",
} as const;

/** When a transfer fell, beside the day of the chronology entry that reports it. */
export type TransferWhen =
  | { readonly kind: "time"; readonly time: string }
  | { readonly kind: "sameDay" }
  | { readonly kind: "date"; readonly day: string };

/**
 * On the entry's day, the transfer's UTC time ("13:54"), or only that it was
 * the same day when its record gives no time; on another day, its own day
 * (`YYYY-MM-DD`). Null when the transfer's date is not an ISO date.
 */
export function transferWhen(date: string, entry: string): TransferWhen | null {
  const day = isoDay(date);
  if (day === null) return null;
  if (day !== isoDay(entry)) return { kind: "date", day };
  const moment = /T\d{2}:\d{2}/u.test(date) ? new Date(date) : null;
  return moment === null || Number.isNaN(moment.getTime())
    ? { kind: "sameDay" }
    : { kind: "time", time: moment.toISOString().slice(11, 16) };
}

/** The repository file of the lot's sources and chronology, as its record names it. */
const CHRONOLOGY_FILE = "/source-and-chronology.md";

export interface RoomVote {
  readonly decision: CatalogueDecision;
  readonly date: string | null;
  readonly voters: number | null;
  /** The vote's total TDH, from the Wave observation the decision cites. */
  readonly tdh: number | null;
}

export interface RoomTransfer {
  /** ISO time of the transfer. */
  readonly date: string;
  /** The ether it moved, as a decimal string ("0.5"); null when not recorded. */
  readonly ether: string | null;
}

export interface AcquisitionRoomModel {
  readonly work: CatalogueWork;
  readonly acquisition: CatalogueAcquisition | null;
  readonly vote: RoomVote | null;
  /** The Meme Card's proceeds into the Museum's Safe. */
  readonly proceeds: RoomTransfer | null;
  /** The Safe's transfer of the proceeds to the purchasing agent's wallet. */
  readonly agentFunding: RoomTransfer | null;
  /** A named contributor's ether into the purchasing agent's wallet. */
  readonly contribution: RoomTransfer | null;
  readonly minted: PathStep | null;
  readonly received: PathStep | null;
  readonly paid: PathStep | null;
  /** The price paid for the work, in ether ("3.01"). */
  readonly price: string | null;
  readonly accessioned: PathStep | null;
  /** True when the token reached the Museum from the address it was minted to. */
  readonly fromMinter: boolean;
  /** The lot's sources and chronology, opened under Record on the acquisition page. */
  readonly chronologyHref: string | null;
  readonly fundingHref: string | null;
  readonly statementsHref: string | null;
  readonly stepsHref: string | null;
  /** The Meme Card's own page, when the catalogue links one apart from the decision. */
  readonly memeCard: CatalogueLink | null;
}

type Rec = OnchainMuseumRecord;

function participants(
  record: Rec
): { readonly role: string; readonly agent: string | null }[] {
  const list = bodyOf(record)["participants"];
  return (Array.isArray(list) ? list : [])
    .map((item) => asRecord(item))
    .filter((item): item is Record<string, unknown> => item !== null)
    .map((item) => ({
      role: stringOf(item["role"]) ?? "",
      agent: stringOf(item["agent"])?.toLowerCase() ?? null,
    }));
}

function hasRoles(record: Rec, roles: readonly string[]): boolean {
  const held = new Set(participants(record).map((item) => item.role));
  return roles.every((role) => held.has(role));
}

function agentWithRole(record: Rec, role: string): string | null {
  return participants(record).find((item) => item.role === role)?.agent ?? null;
}

/** The ether a transfer moved: `body.amount`, else the amount its summary states, as the catalogue reads it. */
function etherOf(record: Rec): string | null {
  const body = bodyOf(record);
  const amount = asRecord(body["amount"]);
  const stated = stringOf(amount?.["value"] ?? body["amount"]);
  const fromSummary =
    /(\d+\.\d+|\d+) ETH\b/u.exec(bodyText(record, "summary") ?? "")?.[1] ??
    null;
  const ether = stated ?? fromSummary;
  return ether !== null && /^(?:\d+|\d+\.\d+)$/u.test(ether) ? ether : null;
}

/** A wei amount as exact ether ("2.513665"); null when there is none. */
function etherOfWei(wei: string | null): string | null {
  return wei !== null && /^\d+$/u.test(wei) ? etherFromWei(wei) : null;
}

function transferOf(record: Rec, line: CatalogueRecordLine): RoomTransfer {
  return {
    date: isoDate(bodyOf(record)["when"]) ?? line.date ?? "",
    ether: etherOf(record),
  };
}

/** The event records under the acquisition's Record, each with its line. */
function eventRecords(
  catalogue: Catalogue,
  acquisition: CatalogueAcquisition
): { readonly record: Rec; readonly line: CatalogueRecordLine }[] {
  return acquisition.records.flatMap((line) => {
    const record = catalogue.view.find(line.proof.subjectId);
    return record === null ? [] : [{ record, line }];
  });
}

/** The first transfer of ether whose participants hold every one of `roles`. */
function transferWith(
  events: ReturnType<typeof eventRecords>,
  roles: readonly string[],
  without: readonly string[] = []
): RoomTransfer | null {
  const found = events.find(
    ({ record, line }) =>
      line.kind === "transfer" &&
      hasRoles(record, roles) &&
      !without.some((role) => hasRoles(record, [role]))
  );
  if (found === undefined) return null;
  const transfer = transferOf(found.record, found.line);
  return transfer.date === "" ? null : transfer;
}

/** The vote's total TDH (`result.rating`) from the Wave observation the decision cites. */
export function voteTdh(
  catalogue: Pick<Catalogue, "view">,
  decision: CatalogueDecision
): number | null {
  const record = catalogue.view.find(decision.proof.subjectId);
  if (record === null) return null;
  for (const item of evidenceOf(record, "wave_status")) {
    const observation = catalogue.view.recordForRef(item["ref"]);
    if (observation === null) continue;
    const result = asRecord(bodyOf(observation)["result"]);
    const rating = numberOf(result?.["rating"]);
    if (rating !== null) return rating;
  }
  return null;
}

/** The Network's vote among the acquisition's decisions: the one its Voted step names first. */
function networkVote(
  catalogue: Catalogue,
  acquisition: CatalogueAcquisition
): CatalogueDecision | null {
  const hrefs = [
    ...acquisition.steps
      .filter((step) => step.step === "voted")
      .map((step) => step.evidence?.href ?? null),
    ...acquisition.decisions.map((link) => link.href),
  ].filter((href): href is string => href !== null);
  for (const href of hrefs) {
    const decision = catalogue.decisions.find(
      (item) => item.href === href && item.decidedBy === "network"
    );
    if (decision !== undefined) return decision;
  }
  return null;
}

/**
 * The anchor of the lot's sources and chronology on the acquisition page:
 * the page numbers its Record entries from 1 in the order the catalogue
 * gives them (`#record-N`) and opens the one the address names.
 */
export function chronologyHref(
  acquisition: Pick<CatalogueAcquisition, "href" | "records">
): string | null {
  const index = acquisition.records.findIndex(
    (line) => line.text?.path?.endsWith(CHRONOLOGY_FILE) === true
  );
  return index === -1 ? null : `${acquisition.href}#record-${index + 1}`;
}

function firstStep(
  acquisition: CatalogueAcquisition | null,
  kind: PathStep["step"]
): PathStep | null {
  return (
    acquisition?.steps.find(
      (step) => step.step === kind && step.date !== null
    ) ?? null
  );
}

/** The token's sender into the Museum is the address its mint went to. */
function receivedFromMinter(events: ReturnType<typeof eventRecords>): boolean {
  const minter = events
    .filter(({ line }) => line.kind === "mint")
    .map(({ record }) => agentWithRole(record, "first_holder"))
    .find((agent) => agent !== null);
  const sender = events
    .filter(({ line }) => line.kind === "transfer")
    .map(({ record }) => agentWithRole(record, "sender"))
    .find((agent) => agent !== null);
  return minter !== undefined && minter === sender;
}

/**
 * What the Acquisition room shows, read from the catalogue at request
 * time; null when the catalogue holds no #6529.
 */
export function acquisitionRoomModel(
  catalogue: Catalogue
): AcquisitionRoomModel | null {
  const work = catalogue.workById(MUSEUM_SQUIGGLE_WORK_ID);
  if (work === null) return null;
  const acquisition =
    catalogue.acquisitions.find(
      (item) => item.href === work.acquisition?.href
    ) ?? null;
  const decision =
    acquisition === null ? null : networkVote(catalogue, acquisition);
  const events =
    acquisition === null ? [] : eventRecords(catalogue, acquisition);
  const funding = acquisition?.funding ?? null;
  const proceedsEvent = transferWith(events, [
    "meme_card_proceeds",
    "museum_safe",
  ]);
  // The amount as the catalogue totals it, else as the event states it.
  const proceeds =
    proceedsEvent === null
      ? null
      : {
          ...proceedsEvent,
          ether: etherOfWei(funding?.totalWei ?? null) ?? proceedsEvent.ether,
        };
  const paid = firstStep(acquisition, "paid");
  const decisionHrefs = new Set(
    (acquisition?.decisions ?? []).map((link) => link.href)
  );
  const memeCard =
    funding?.memeCard !== undefined &&
    funding.memeCard !== null &&
    !decisionHrefs.has(funding.memeCard.href)
      ? funding.memeCard
      : null;
  const anchor = (id: string, present: boolean) =>
    acquisition !== null && present ? `${acquisition.href}#${id}` : null;
  return {
    work,
    acquisition,
    vote:
      decision === null
        ? null
        : {
            decision,
            date: decision.date,
            voters: decision.voters,
            tdh: voteTdh(catalogue, decision),
          },
    proceeds,
    agentFunding: transferWith(
      events,
      ["museum_safe", "purchasing_agent"],
      ["meme_card_proceeds"]
    ),
    contribution: transferWith(events, ["contributor", "purchasing_agent"]),
    minted: firstStep(acquisition, "minted"),
    received: firstStep(acquisition, "received"),
    paid,
    price: etherOfWei(paid?.amountWei ?? funding?.priceWei ?? null),
    accessioned: firstStep(acquisition, "accessioned"),
    fromMinter: receivedFromMinter(events),
    chronologyHref: acquisition === null ? null : chronologyHref(acquisition),
    fundingHref: anchor("funding", hasFunding(funding)),
    statementsHref: anchor(
      "statements",
      (acquisition?.statements.length ?? 0) > 0
    ),
    stepsHref: anchor("steps", (acquisition?.steps.length ?? 0) > 0),
    memeCard,
  };
}
