import { getAddress, type Hex } from "viem";
import {
  asRecord,
  bodyOf,
  bodyText,
  familyOf,
  identifiersOf,
} from "@/lib/museum/onchain/fields";
import {
  isWithdrawn,
  type OnchainMuseumView,
} from "@/lib/museum/onchain/presentation";
import type { BaseContext } from "./context";
import {
  evidenceOf,
  hexOf,
  isoDate,
  localIdOf,
  proofOf,
  stringOf,
  uniqueBy,
  type Rec,
} from "./recordFields";
import type {
  CatalogueLink,
  CatalogueRecordLine,
  Funder,
  Funding,
  PathStep,
} from "./types";

/* --------------------------------------------------------------- events */

/** Ether, as release 3's funding transfers name it in `body.objects`. */
const ETHER = "eip155:1/slip44:60";
const MUSEUM = "6529NM-I-0001";
const WEI_DIGITS = 18;
const FUNDER_ROLE = /fund|donor|contribut|sponsor/u;
/** Roles that hold or receive the money, whatever other words they contain. */
const RECEIVING_ROLE = /payee|recipient|refund|wallet|safe|agent/u;

interface Participant {
  readonly agent: unknown;
  readonly role: string;
}

function participantsOf(record: Rec): Participant[] {
  const list = bodyOf(record)["participants"];
  return (Array.isArray(list) ? list : [])
    .map((item) => asRecord(item))
    .filter((item): item is Record<string, unknown> => item !== null)
    .map((item) => ({
      agent: item["agent"],
      role: stringOf(item["role"]) ?? "",
    }));
}

function isMuseum(agent: unknown): boolean {
  return asRecord(agent)?.["local_id"] === MUSEUM;
}

function isEtherTransfer(record: Rec): boolean {
  const objects = bodyOf(record)["objects"];
  return (
    record.profile?.kind === "transfer" &&
    Array.isArray(objects) &&
    objects.includes(ETHER)
  );
}

function hasRole(record: Rec, role: string): boolean {
  return participantsOf(record).some((item) => item.role === role);
}

/**
 * The step an event establishes. A transfer of ether is funding, not a step;
 * a token transfer is Received when the Museum is its recipient (or when the
 * record names no participants, as release 2's shape would).
 */
function eventStep(record: Rec): PathStep["step"] | null {
  const kind = record.profile?.kind ?? "";
  if (kind === "sale" || kind === "payment") return "paid";
  if (kind === "mint") return "minted";
  if (kind !== "transfer" || isEtherTransfer(record)) return null;
  const participants = participantsOf(record);
  if (participants.length === 0) return "received";
  return participants.some(
    (item) => item.role === "recipient" && isMuseum(item.agent)
  )
    ? "received"
    : null;
}

const TX_HASH = /0x[0-9a-fA-F]{64}/u;
const DIGITS = /^\d+$/u;
/** The words release 3 puts after a lot, object or program in an event's local ID. */
const EVENT_MARKERS = new Set([
  "FUNDS",
  "SALE",
  "RECEIPT",
  "PURCHASE",
  "PAYMENT",
  "MINT",
]);

/** The transaction an event names: a body field, an identifier, its `transaction` evidence, or its summary. */
function eventTransaction(record: Rec): Hex | null {
  const body = bodyOf(record);
  const direct = hexOf(
    body["transaction"] ?? body["tx_hash"] ?? body["transaction_hash"]
  );
  if (direct !== null) return direct;
  const fromIds = hexOf(
    identifiersOf(record, "tx_hash")[0] ??
      identifiersOf(record, "transaction")[0]
  );
  if (fromIds !== null) return fromIds;
  const evidence = evidenceOf(record, "transaction")
    .map((item) => stringOf(item["ref"]) ?? "")
    .find((ref) => /\/tx\/0x[0-9a-fA-F]{64}$/u.test(ref));
  const fromEvidence =
    evidence === undefined ? null : (TX_HASH.exec(evidence)?.[0] ?? null);
  if (fromEvidence !== null) return fromEvidence as Hex;
  const summary = bodyText(record, "summary") ?? "";
  return (/transaction (0x[0-9a-fA-F]{64})/u.exec(summary)?.[1] ??
    null) as Hex | null;
}

function eventDate(record: Rec): string | null {
  const body = bodyOf(record);
  return isoDate(
    body["when"] ??
      body["timestamp"] ??
      body["date"] ??
      record.profile?.effectiveAt ??
      null
  );
}

/** A decimal ether amount as a wei string; null when it is not a plain decimal. */
function etherToWei(amount: string): string | null {
  const [whole = "", fraction = "", ...rest] = amount.trim().split(".");
  if (rest.length > 0 || !DIGITS.test(whole) || fraction.length > WEI_DIGITS)
    return null;
  if (fraction !== "" && !DIGITS.test(fraction)) return null;
  return (
    BigInt(whole) * 10n ** BigInt(WEI_DIGITS) +
    BigInt(fraction.padEnd(WEI_DIGITS, "0"))
  ).toString();
}

/** The ether an event moved, in wei: `body.amount`, else the amount its summary states. */
function eventWei(record: Rec): bigint | null {
  const body = bodyOf(record);
  const amount = asRecord(body["amount"]);
  const stated = stringOf(amount?.["value"] ?? body["amount"]);
  const fromSummary =
    /([\d.]+) ETH\b/u.exec(bodyText(record, "summary") ?? "")?.[1] ?? null;
  const wei = etherToWei(stated ?? fromSummary ?? "");
  return wei === null ? null : BigInt(wei);
}

function sumWei(records: readonly Rec[]): string | null {
  const amounts = records
    .map(eventWei)
    .filter((value): value is bigint => value !== null);
  return amounts.length === 0
    ? null
    : amounts.reduce((total, value) => total + value, 0n).toString();
}

/** The lot, object or program a release-3 event's local ID belongs to (`<lot>.FUNDS.01`). */
function eventOwner(record: Rec): string | null {
  const parts = (localIdOf(record) ?? "").split(".");
  const marker = parts.findIndex((part) => EVENT_MARKERS.has(part));
  return marker > 0 ? parts.slice(0, marker).join(".") : null;
}

/**
 * The events of an acquisition: those about its records, works, objects or
 * program, and those whose local ID names its lot or program. Withdrawn
 * events are left out.
 */
export function eventsFor(
  context: BaseContext,
  subjects: readonly Rec[],
  owners: ReadonlySet<string>
): Rec[] {
  const ids = new Set(subjects.map((subject) => subject.subjectId));
  return context.records.filter((record) => {
    if (familyOf(record) !== "PRV_EVENT" || isWithdrawn(record)) return false;
    if (context.view.aboutOf(record).some((item) => ids.has(item.subjectId)))
      return true;
    const owner = eventOwner(record);
    return owner !== null && owners.has(owner);
  });
}

/**
 * Paid, Minted and Received steps from the PRV_EVENT records about an
 * acquisition or its works (release 3 publishes them; release 2 has none).
 * One step per event, with the works it concerns (`worksFor`) and, for a
 * payment, the ether it moved; the Record block keeps every event's proof.
 */
export function eventSteps(
  events: readonly Rec[],
  worksFor: (record: Rec) => readonly CatalogueLink[] = () => []
): PathStep[] {
  return uniqueBy(events, (record) => record.subjectId)
    .map((record): PathStep | null => {
      const step = eventStep(record);
      if (step === null) return null;
      const wei = step === "paid" ? eventWei(record) : null;
      const works = worksFor(record);
      return {
        step,
        date: eventDate(record),
        evidence: null,
        transactionHash: eventTransaction(record),
        work: works.length === 1 ? (works[0] ?? null) : null,
        ...(works.length > 1 ? { works } : {}),
        amountWei: wei === null ? null : wei.toString(),
      };
    })
    .filter((step): step is PathStep => step !== null);
}

/** What a record in a Record block is, for its label. */
function recordLineKind(record: Rec): CatalogueRecordLine["kind"] {
  const family = familyOf(record);
  if (family === "PRV_RIGHTS") return "rights";
  if (family !== "PRV_EVENT") return "other";
  const step = eventStep(record);
  if (step === "paid") return "payment";
  if (step === "minted") return "mint";
  if (record.profile?.kind === "transfer") return "transfer";
  return "event";
}

/** A funder's name and page, as `Funder` holds them. */
export type FunderName = Pick<Funder, "label" | "href">;

/** One funder however often the records name it: by page, else by label. */
function funderKey(name: FunderName): string {
  return name.href ?? name.label;
}

/** An account a participant names, such as `eip155:1:0x…`. */
const ACCOUNT = /^eip155:\d+:(0x[0-9a-fA-F]{40})$/u;

/**
 * Who paid in: a participant whose role names funding and not a receiving
 * side, or the plain `payer` of ether that moves through the Museum Safe.
 * Only the paying side counts: when the Safe pays out, its payee received
 * the Museum's money and gave none, and so does a `refund_recipient` or a
 * `funding_wallet`.
 */
function isFunder(record: Rec, item: Participant): boolean {
  if (isMuseum(item.agent)) return false;
  return (
    (FUNDER_ROLE.test(item.role) && !RECEIVING_ROLE.test(item.role)) ||
    (isEtherTransfer(record) &&
      hasRole(record, "museum_safe") &&
      item.role === "payer")
  );
}

/**
 * A funder by the name the records give: its record's title and page, or,
 * for an account with no record, the address. Null for anything else.
 */
function funderName(
  view: OnchainMuseumView,
  agent: unknown,
  nameFor: (record: Rec) => FunderName
): FunderName | null {
  const record = view.recordForRef(agent);
  if (record !== null) return nameFor(record);
  const address =
    typeof agent === "string" ? ACCOUNT.exec(agent.trim())?.[1] : undefined;
  return address === undefined
    ? null
    : { label: getAddress(address.toLowerCase()), href: null };
}

/**
 * Funding from the events: the Meme Card proceeds paid into the Museum Safe
 * (total), the sales (price), and every named funder, with a page or
 * without, with what their ether transfers moved. `fundedWei` adds the
 * proceeds and every paying transfer, including one from a payer whose
 * record is not available. A transfer with two or more payers gives none of
 * them an amount. Contributors are counted only where a record states a
 * count, which release 3 does not.
 */
export function fundingOf(
  view: OnchainMuseumView,
  events: readonly Rec[],
  nameFor: (record: Rec) => FunderName,
  memeCard: CatalogueLink | null
): Funding | null {
  const unique = uniqueBy(events, (record) => record.subjectId);
  const proceeds = unique.filter(
    (record) =>
      isEtherTransfer(record) &&
      hasRole(record, "meme_card_proceeds") &&
      hasRole(record, "museum_safe")
  );
  const totalWei = sumWei(proceeds);
  const priceWei = sumWei(
    unique.filter((record) => record.profile?.kind === "sale")
  );
  const funded = [...proceeds];
  const byFunder = new Map<string, FunderName & { wei: bigint | null }>();
  for (const record of unique) {
    // Every paying participant once, by its name when the records give one,
    // else by its reference: a payer whose record is not available still
    // paid in.
    const payers = uniqueBy(
      participantsOf(record)
        .filter((item) => isFunder(record, item))
        .map((item) => {
          const name = funderName(view, item.agent, nameFor);
          return {
            name,
            key: name === null ? JSON.stringify(item.agent) : funderKey(name),
          };
        }),
      (payer) => payer.key
    );
    if (payers.length === 0) continue;
    const wei = isEtherTransfer(record) ? eventWei(record) : null;
    if (wei !== null) funded.push(record);
    // A transfer from two or more payers does not say who gave what: it
    // counts in `fundedWei` and gives none of them an amount, named or not.
    const share = payers.length === 1 ? wei : null;
    for (const { name } of payers) {
      if (name === null) continue;
      const key = funderKey(name);
      const tally = byFunder.get(key) ?? { ...name, wei: null };
      byFunder.set(key, {
        ...tally,
        wei: share === null ? tally.wei : (tally.wei ?? 0n) + share,
      });
    }
  }
  const funders: Funder[] = [...byFunder.values()].map(
    ({ label, href, wei }) => ({
      label,
      href,
      amountWei: wei === null ? null : wei.toString(),
    })
  );
  const fundedWei = sumWei(uniqueBy(funded, (record) => record.subjectId));
  if (
    totalWei === null &&
    priceWei === null &&
    funders.length === 0 &&
    fundedWei === null &&
    memeCard === null
  )
    return null;
  return {
    contributors: null,
    totalWei,
    priceWei,
    funders,
    fundedWei,
    memeCard,
  };
}

/**
 * The Record block's lines: observations, events and rights about the
 * subjects, withdrawn ones left out.
 */
export function recordLinesFor(
  view: OnchainMuseumView,
  subjects: readonly Rec[]
): CatalogueRecordLine[] {
  return uniqueBy(
    subjects
      .flatMap((subject) => view.recordsAbout(subject))
      .filter((record) => {
        if (isWithdrawn(record)) return false;
        const family = familyOf(record);
        return (
          family === "PRV_OBSERVATION" ||
          family === "PRV_EVENT" ||
          family === "PRV_RIGHTS"
        );
      }),
    (record) => record.subjectId
  ).map((record) => ({
    label: view.kindOf(record),
    kind: recordLineKind(record),
    date: isoDate(record.profile?.effectiveAt ?? null),
    proof: proofOf(record),
    text: null,
  }));
}
