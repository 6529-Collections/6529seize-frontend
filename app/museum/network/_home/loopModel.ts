import { captionDate } from "@/components/museum/catalogue/captionDate";
import { decisionName } from "@/components/museum/catalogue/decisionName";
import { formatList } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { asRecord, bodyOf, familyOf } from "@/lib/museum/onchain/fields";
import type {
  AcquisitionPath,
  Catalogue,
  CatalogueAcquisition,
  CatalogueDecision,
  CatalogueImage,
  CatalogueLink,
  CatalogueWork,
  PathStep,
} from "@/lib/museum/catalogue/types";
import { decisionsByHref, visitOrder } from "./homeModel";

/**
 * Pure logic for the home page's loop: one real work at a time, followed
 * from its token to its record, with the facts each station shows. A work
 * travels the loop only when its records carry every station: it is in the
 * Collection, has an image and a token, and a decision of the 6529 Network
 * chose it. Nothing here holds copy.
 */

/** The ways in the chooser offers, in its order, when a work came that way. */
export const LOOP_WAYS: readonly AcquisitionPath[] = [
  "gift",
  "communityPurchase",
  "memeCardFunding",
  "openCall",
];

/** Works each way carries to the browser; the visitor's choices draw among them. */
const STORIES_PER_WAY = 6;

/** The narrowest derivative the loop asks for: its frame is at most about 900 px across. */
const LOOP_MIN_DERIVATIVE_WIDTH = 640;

/** One voter on the ballot, as the vote's tally record gives them. */
export interface LoopVoter {
  /** The TDH the Wave counted for the vote at its decision; it can be 0. */
  readonly weight: number;
  readonly against: boolean;
}

/** A vote's tally as the registry records it: one entry per voter. */
export interface LoopTally {
  /** Largest weight first. */
  readonly voters: readonly LoopVoter[];
  /**
   * The Wave's own stored total (TDH) when no one voted against; null
   * otherwise, and the line then gives the count alone.
   */
  readonly total: number | null;
  /** True when any voter voted against. */
  readonly anyAgainst: boolean;
}

export interface LoopDecision {
  readonly href: string;
  readonly name: string;
  readonly date: string | null;
  readonly voters: number | null;
  readonly outcome: CatalogueDecision["outcome"];
  readonly wave: CatalogueLink | null;
  readonly recordId: string;
  readonly tally: LoopTally | null;
}

/** How the 6529 Network chose the work. */
export type LoopChosen =
  /** The Network voted on this acquisition. */
  | { readonly kind: "vote"; readonly decision: LoopDecision }
  /** The Network approved acquisitions like it in advance (a gift from a collection). */
  | { readonly kind: "advance"; readonly decision: LoopDecision }
  /** The Network authorized a program, which chose the work from what artists sent. */
  | { readonly kind: "program"; readonly decision: LoopDecision }
  /** The Network voted for the Meme Card whose proceeds paid for the work. */
  | { readonly kind: "memeCard"; readonly decision: LoopDecision };

/** Who paid, or who gave. */
export type LoopPaid =
  | {
      readonly kind: "gift";
      /** The donor's name, from the records or the work's credit line. */
      readonly donor: string | null;
    }
  | {
      readonly kind: "communityPurchase";
      readonly contributors: number | null;
      /** The price, in wei, as a decimal string. */
      readonly priceWei: string | null;
    }
  | {
      readonly kind: "memeCardFunding" | "openCall";
      readonly memeCard: CatalogueLink | null;
      /** Named funders beside the Meme Card, such as a collector's gift. */
      readonly funders: readonly string[];
      readonly priceWei: string | null;
    };

/** A dated step with its Ethereum transaction. */
export interface LoopTransaction {
  readonly step: PathStep["step"];
  readonly date: string | null;
  readonly hash: string;
  readonly amountWei: string | null;
}

/** What the browser needs to check the work's record against the chain itself. */
export interface LoopRecordCheck {
  readonly algorithm: number;
  readonly digest: string;
  readonly canonicalizationLiteral: string;
  /** The version's CID as the chain stores it (hex). */
  readonly cid: string;
}

export interface LoopRecord {
  readonly subjectId: string;
  /** The shown version's own number. */
  readonly version: number;
  readonly versionCount: number;
  readonly releaseId: number | null;
  readonly blockNumber: number | null;
  readonly digest: string | null;
  readonly cid: string | null;
  readonly transactionHash: string | null;
  readonly check: LoopRecordCheck | null;
  /** A few of the record's own fields, as they are stored, for the raw-record door. */
  readonly excerpt: string | null;
}

export interface LoopStory {
  readonly id: string;
  readonly way: AcquisitionPath;
  readonly href: string;
  readonly title: string;
  /** "Sebastião Salgado", "A and B"; empty when no artist is recorded. */
  readonly artists: string;
  readonly date: string | null;
  readonly creditLine: string | null;
  readonly image: CatalogueImage;
  /** The largest image's CID, which the plain-page door fetches. */
  readonly imageCid: string | null;
  readonly acquisition: CatalogueLink;
  readonly token: {
    readonly caip19: string;
    readonly contract: string;
    readonly tokenId: string;
    readonly href: string | null;
  };
  /** The account that holds the Museum's tokens, its Safe. */
  readonly holder: string | null;
  readonly chosen: LoopChosen;
  readonly paid: LoopPaid;
  /** Payments and transfers, oldest first. */
  readonly transactions: readonly LoopTransaction[];
  /** The transfer into the Museum's Safe, when the records give it. */
  readonly received: LoopTransaction | null;
  /** The donor's signed deed of gift, when there is one. */
  readonly deed: {
    readonly signer: string;
    readonly signerName: string | null;
    readonly signedOn: string | null;
  } | null;
  readonly record: LoopRecord;
}

/** `eip155:1/erc721:0xabc…/56` as its contract and token number. */
export function tokenParts(
  caip19: string
): { contract: string; tokenId: string } | null {
  const match =
    /^eip155:\d+\/erc(?:721|1155):(0x[0-9a-fA-F]{40})\/(\d+)$/u.exec(
      caip19.trim()
    );
  if (match === null) return null;
  const [, contract, tokenId] = match;
  if (contract === undefined || tokenId === undefined) return null;
  return { contract, tokenId };
}

function numberIn(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string" || value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * One voter's line in a tally record's `voters`: `counted` is the weight
 * the Wave counted at its decision, and `direction` the side.
 */
function voterOf(entry: unknown): LoopVoter | null {
  const item = asRecord(entry);
  const weight = numberIn(item?.["counted"]);
  if (item === null || weight === null || weight < 0) return null;
  return { weight, against: item["direction"] === "against" };
}

/**
 * A vote's per-voter tally, from the decision's tally record (a Wave
 * observation, `<decision>.TALLY-01`, whose `result.voters` lists every
 * voter), when the registry holds one. Null until then; the ballot then
 * shows the totals.
 */
export function tallyOf(
  catalogue: Pick<Catalogue, "view">,
  decision: Pick<CatalogueDecision, "id">
): LoopTally | null {
  for (const record of catalogue.view.snapshot.records) {
    if (familyOf(record) !== "PRV_OBSERVATION") continue;
    const result = asRecord(bodyOf(record)["result"]);
    const list = result?.["voters"];
    if (result === null || !Array.isArray(list) || list.length === 0) continue;
    const serial = result["wave_serial"];
    const named = typeof serial === "number" ? String(serial) : serial;
    if (named !== decision.id) continue;
    const voters = list.map(voterOf);
    if (voters.some((voter) => voter === null)) return null;
    // A vote the Wave counted at nothing (withdrawn, or cast too late to
    // weigh) is not a voter in its count: no dot.
    const counted = voters.filter(
      (voter): voter is LoopVoter => voter !== null && voter.weight > 0
    );
    const againstTdh = numberIn(result["against"]);
    const anyAgainst =
      counted.some((voter) => voter.against) ||
      (againstTdh !== null && againstTdh > 0);
    return {
      voters: counted.sort((left, right) => right.weight - left.weight),
      total: anyAgainst ? null : numberIn(result["vote_total"]),
      anyAgainst,
    };
  }
  return null;
}

function loopDecision(
  catalogue: Pick<Catalogue, "view">,
  decision: CatalogueDecision
): LoopDecision {
  return {
    href: decision.href,
    name: decisionName(decision),
    date: decision.date,
    voters: decision.voters,
    outcome: decision.outcome,
    wave: decision.wave,
    recordId: decision.proof.subjectId,
    tally: tallyOf(catalogue, decision),
  };
}

/**
 * How the Network chose the acquisition: its own vote, an approval in
 * advance (for a gift, a Network decision that is not a vote on the gift
 * itself), or a program's selection. Null when no adopted Network decision
 * reaches it.
 */
export function chosenOf(
  catalogue: Pick<Catalogue, "view">,
  acquisition: CatalogueAcquisition,
  decisions: ReadonlyMap<string, CatalogueDecision>
): LoopChosen | null {
  const network = acquisition.decisions
    .map((link) => decisions.get(link.href))
    .filter(
      (decision): decision is CatalogueDecision =>
        decision?.decidedBy === "network" &&
        decision.outcome !== "notAdopted" &&
        decision.outcome !== "open"
    );
  if (network.length === 0) return null;
  if (acquisition.path === "openCall") {
    const program =
      network.find((decision) => decision.type === "approval") ?? network[0];
    return program === undefined
      ? null
      : { kind: "program", decision: loopDecision(catalogue, program) };
  }
  if (acquisition.path === "gift") {
    const own = network.find((decision) => decision.type === "giftAcceptance");
    if (own !== undefined) {
      return { kind: "vote", decision: loopDecision(catalogue, own) };
    }
    const [advance] = network;
    return advance === undefined
      ? null
      : { kind: "advance", decision: loopDecision(catalogue, advance) };
  }
  // A purchase: the vote that approved it, else the first Network decision.
  // For Meme Card funding that vote chose the card, not the work it paid for.
  const voted =
    network.find((decision) => decision.type === "approval") ?? network[0];
  if (voted === undefined) return null;
  return {
    kind: acquisition.path === "memeCardFunding" ? "memeCard" : "vote",
    decision: loopDecision(catalogue, voted),
  };
}

/** The year that ends a credit line: ", 2026". */
function withoutYear(text: string): string {
  const comma = text.lastIndexOf(", ");
  if (comma === -1) return text.trim();
  const tail = text.slice(comma + 2).trim();
  return /^\d{4}$/u.test(tail) ? text.slice(0, comma).trim() : text.trim();
}

/** The donor a gift's credit line names: "Gift of punk6529, 2026" gives "punk6529". */
export function donorFromCredit(credit: string | null): string | null {
  if (credit === null) return null;
  const line = (credit.split(";")[0] ?? "").trim();
  if (!line.toLowerCase().startsWith("gift of ")) return null;
  const donor = withoutYear(line.slice("gift of ".length));
  return donor === "" ? null : donor;
}

/**
 * Funders a credit line names beside the main source: "…, and a
 * contribution from MadaCollects, 2026" gives ["MadaCollects"].
 */
export function fundersFromCredit(credit: string | null): string[] {
  if (credit === null) return [];
  const line = withoutYear((credit.split(";")[0] ?? "").trim());
  const lower = line.toLowerCase();
  const markers = ["contributions from ", "contribution from "];
  for (const marker of markers) {
    const at = lower.lastIndexOf(marker);
    if (at === -1) continue;
    return line
      .slice(at + marker.length)
      .split(/,\s*|\s+and\s+/u)
      .map((name) => name.trim())
      .filter((name) => name !== "");
  }
  return [];
}

function paidOf(
  acquisition: CatalogueAcquisition,
  work: CatalogueWork
): LoopPaid | null {
  const funding = acquisition.funding;
  switch (acquisition.path) {
    case "gift":
      return {
        kind: "gift",
        donor: acquisition.source?.label ?? donorFromCredit(work.creditLine),
      };
    case "communityPurchase":
      return {
        kind: "communityPurchase",
        contributors: funding?.contributors ?? null,
        priceWei: funding?.priceWei ?? paidAmount(acquisition),
      };
    case "memeCardFunding":
    case "openCall": {
      const named = (funding?.funders ?? []).map((funder) => funder.label);
      const credited = fundersFromCredit(work.creditLine).filter(
        (name) => !named.includes(name)
      );
      return {
        kind: acquisition.path,
        memeCard: funding?.memeCard ?? null,
        funders: [...named, ...credited],
        priceWei: funding?.priceWei ?? paidAmount(acquisition),
      };
    }
    case null:
      return null;
  }
}

/** The amount the acquisition's payments moved, when exactly one names one. */
function paidAmount(acquisition: CatalogueAcquisition): string | null {
  const amounts = acquisition.steps.flatMap((step) =>
    step.step === "paid" && step.amountWei !== null ? [step.amountWei] : []
  );
  return amounts.length === 1 ? (amounts[0] ?? null) : null;
}

/** Steps with a transaction that concern this work, or the whole acquisition. */
function transactionsFor(
  acquisition: CatalogueAcquisition,
  work: CatalogueWork
): LoopTransaction[] {
  return acquisition.steps.flatMap((step) => {
    if (step.transactionHash === null) return [];
    if (step.work !== null && step.work.href !== work.href) return [];
    if (step.step !== "paid" && step.step !== "received") return [];
    return [
      {
        step: step.step,
        date: step.date,
        hash: step.transactionHash,
        amountWei: step.amountWei,
      },
    ];
  });
}

/** A few of the record's own fields, pretty-printed as stored. */
export function recordExcerpt(
  payload: Record<string, unknown> | null
): string | null {
  if (payload === null) return null;
  const body = asRecord(payload["body"]);
  const list: unknown = payload["about"];
  const about: unknown = Array.isArray(list) ? (list as unknown[])[0] : null;
  const excerpt: Record<string, unknown> = {};
  if (about !== null && about !== undefined) excerpt["about"] = [about];
  const label = body?.["label"];
  const identifiers = Array.isArray(body?.["identifiers"])
    ? (body["identifiers"] as unknown[]).slice(0, 2)
    : null;
  if (label !== undefined || identifiers !== null) {
    excerpt["body"] = {
      ...(identifiers === null ? {} : { identifiers }),
      ...(label === undefined ? {} : { label }),
    };
  }
  if (Object.keys(excerpt).length === 0) return null;
  return JSON.stringify(excerpt, null, 2);
}

function recordOf(work: CatalogueWork): LoopRecord {
  const { proof, subject } = work;
  const { version } = subject;
  const literal = subject.canonicalizationLiteral;
  return {
    subjectId: proof.subjectId,
    version: version.version,
    versionCount: proof.versionCount,
    releaseId: proof.releaseId,
    blockNumber: proof.blockNumber,
    digest: proof.digest,
    cid: proof.cid,
    transactionHash: proof.transactionHash,
    check:
      literal === null || version.cid === "0x"
        ? null
        : {
            algorithm: version.contentHash.algorithm,
            digest: version.contentHash.digest,
            canonicalizationLiteral: literal,
            cid: version.cid,
          },
    excerpt: recordExcerpt(subject.content?.payload ?? null),
  };
}

function artistsOf(work: CatalogueWork): string {
  if (work.artists.length === 0) return "";
  return formatList(
    DEFAULT_LOCALE,
    work.artists.map((artist) => artist.label)
  );
}

/** The image a story carries: derivatives from the loop's narrowest up. */
function loopImage(image: CatalogueImage): CatalogueImage {
  const wide = image.derivatives.filter(
    (derivative) => derivative.width >= LOOP_MIN_DERIVATIVE_WIDTH
  );
  return {
    ...image,
    derivatives: wide.length > 0 ? wide : image.derivatives.slice(-1),
  };
}

/** The story of one work that came by `acquisition`; null when a station has nothing to show. */
export function storyOf(
  catalogue: Pick<Catalogue, "view" | "source">,
  acquisition: CatalogueAcquisition,
  work: CatalogueWork,
  decisions: ReadonlyMap<string, CatalogueDecision>
): LoopStory | null {
  const way = acquisition.path;
  if (way === null) return null;
  if (work.status !== "inCollection" || work.image === null) return null;
  if (work.token === null) return null;
  const parts = tokenParts(work.token.caip19);
  if (parts === null) return null;
  const chosen = chosenOf(catalogue, acquisition, decisions);
  const paid = paidOf(acquisition, work);
  if (chosen === null || paid === null) return null;
  const transactions = transactionsFor(acquisition, work);
  const received =
    [...transactions].reverse().find((step) => step.step === "received") ??
    null;
  const statement = acquisition.statements[0] ?? null;
  return {
    id: work.id,
    way,
    href: work.href,
    title: work.title,
    artists: artistsOf(work),
    date: captionDate(work),
    creditLine: work.creditLine,
    image: loopImage(work.image),
    imageCid: work.image.derivatives.at(-1)?.cid ?? null,
    acquisition: { label: acquisition.title, href: acquisition.href },
    token: {
      caip19: work.token.caip19,
      contract: parts.contract,
      tokenId: parts.tokenId,
      href: work.token.href,
    },
    holder: catalogue.source.custodyAccount,
    chosen,
    paid,
    transactions,
    received,
    deed:
      way === "gift" && statement !== null
        ? {
            signer: statement.signer,
            signerName: statement.signerNames[0] ?? null,
            signedOn: statement.signedOn,
          }
        : null,
    record: recordOf(work),
  };
}

/**
 * The stories the loop carries, for each way in that has at least one: up
 * to six works a way, drawn for this visit as the hero draws its works,
 * every acquisition on the way equally likely. `random` returns a number in
 * [0, 1), as `Math.random` does.
 */
export function loopStories(
  catalogue: Pick<Catalogue, "view" | "source" | "acquisitions" | "decisions">,
  random: () => number
): LoopStory[] {
  const decisions = decisionsByHref(catalogue.decisions);
  return LOOP_WAYS.flatMap((way) => {
    const candidates = new Map<string, LoopStory>();
    const works: CatalogueWork[] = [];
    for (const acquisition of catalogue.acquisitions) {
      if (acquisition.path !== way) continue;
      for (const work of acquisition.works) {
        if (candidates.has(work.id)) continue;
        const story = storyOf(catalogue, acquisition, work, decisions);
        if (story === null) continue;
        candidates.set(work.id, story);
        works.push(work);
      }
    }
    return visitOrder(works, random)
      .slice(0, STORIES_PER_WAY)
      .flatMap((work) => {
        const story = candidates.get(work.id);
        return story === undefined ? [] : [story];
      });
  });
}

/** The ways in that have at least one story, in the chooser's order. */
export function loopWays(stories: readonly LoopStory[]): AcquisitionPath[] {
  return LOOP_WAYS.filter((way) => stories.some((story) => story.way === way));
}

/**
 * The story a visit opens on: a way drawn at random, then its first story,
 * passing over `avoid` (the hero's first work) while another remains.
 */
export function openingStory(
  stories: readonly LoopStory[],
  random: () => number,
  avoid: string | null = null
): LoopStory | null {
  const ways = loopWays(stories);
  const choices = stories.filter((story) => story.id !== avoid);
  const pool = choices.length > 0 ? choices : stories;
  const firstOf = (way: AcquisitionPath) =>
    pool.find((story) => story.way === way);
  const available = ways.filter((way) => firstOf(way) !== undefined);
  if (available.length === 0) return null;
  const way =
    available[
      Math.min(Math.floor(random() * available.length), available.length - 1)
    ];
  return way === undefined ? null : (firstOf(way) ?? null);
}
