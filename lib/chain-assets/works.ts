import type { Hex } from "viem";

import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import { chainGatewayGet } from "@/lib/chain-identity/gateway";
import type { Say } from "@/lib/chain-transactions/send";

import { refused } from "./guards";

/**
 * The reads, checks and pickers of the collection, acceptance and class
 * screens: the 6529 NFT's terms (GET /v1/ops `nft`), one collection, one
 * work and the works an identity is part of, each checked into a plain
 * shape; then the refusals the chain gives making a collection, accepting
 * or refusing a draft and adding a class, in its order (chain-exec
 * `handlers/nft.rs`), where the page can already see them. Pure but for
 * the reads: a screen reads and passes what it read.
 */

const HEAD = { at: "head" } as const;
/** The most rows one by-identity page gives (chain-api MAX_HOLDINGS). */
export const NFT_PAGE = 1000;

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const HEX64 = /^0x[0-9a-fA-F]{64}$/;
const HEX40 = /^0x[0-9a-fA-F]{40}$/;
const ZERO_WORD = `0x${"0".repeat(64)}`;
const digits = (value: unknown): bigint | null =>
  typeof value === "string" && /^\d{1,39}$/.test(value) ? BigInt(value) : null;
const count = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
const idOf = (value: unknown): Hex | null =>
  typeof value === "string" && HEX64.test(value)
    ? (value.toLowerCase() as Hex)
    : null;
/** A read's word for a value, or its number where it has no word. */
const wordOf = (value: unknown): string | null => {
  if (typeof value === "string" && value !== "") {
    return value;
  }
  return typeof value === "number" && Number.isSafeInteger(value)
    ? String(value)
    : null;
};
const wordList = (value: unknown): string[] | null => {
  if (!Array.isArray(value)) {
    return null;
  }
  const out = value.map(wordOf);
  return out.includes(null) ? null : (out as string[]);
};

/**
 * A party as the reads name it, as a 32-byte word: an identity's ID as it
 * is, an address as the word that holds it. Null for anything else.
 */
function partyWord(value: unknown): Hex | null {
  if (typeof value !== "string") {
    return null;
  }
  if (HEX64.test(value)) {
    return value.toLowerCase() as Hex;
  }
  return HEX40.test(value)
    ? (`0x${"0".repeat(24)}${value.slice(2).toLowerCase()}` as Hex)
    : null;
}

const partyOrNull = (value: unknown): Hex | null | undefined =>
  value === null ? null : (partyWord(value) ?? undefined);

const parties = (value: unknown): Hex[] | null => {
  if (!Array.isArray(value)) {
    return null;
  }
  const out = value.map(partyWord);
  return out.includes(null) ? null : (out as Hex[]);
};

/** What the chain charges and allows for collections and works. */
export interface NftTerms {
  readonly collectionCreateFee: bigint;
  readonly workCreateFee: bigint;
  readonly maxWorkCreators: number;
  readonly maxWorkClasses: number;
  readonly maxSplitRecipients: number;
  readonly maxMintRecipients: number;
  readonly maxMintUnits: number;
  readonly maxRoyaltyBps: number;
  /** How long a draft waits for its creators. */
  readonly draftLifeMs: number;
}

const NFT_LIMITS = [
  "maxWorkCreators",
  "maxWorkClasses",
  "maxSplitRecipients",
  "maxMintRecipients",
  "maxMintUnits",
  "maxRoyaltyBps",
  "draftLifeMs",
] as const;

/**
 * GET /v1/ops' `nft`: null where the chain has no 6529 NFT, "unknown" for
 * an answer that doesn't fit.
 */
export function nftTermsOf(data: unknown): NftTerms | "unknown" | null {
  if (!isRecord(data) || !("nft" in data)) {
    return "unknown";
  }
  const nft = data["nft"];
  if (nft === null) {
    return null;
  }
  if (!isRecord(nft)) {
    return "unknown";
  }
  const collectionCreateFee = digits(nft["collectionCreateFee"]);
  const workCreateFee = digits(nft["workCreateFee"]);
  if (collectionCreateFee === null || workCreateFee === null) {
    return "unknown";
  }
  const limits: Partial<Record<(typeof NFT_LIMITS)[number], number>> = {};
  for (const key of NFT_LIMITS) {
    const value = count(nft[key]);
    if (value === null) {
      return "unknown";
    }
    limits[key] = value;
  }
  return {
    collectionCreateFee,
    workCreateFee,
    ...(limits as Record<(typeof NFT_LIMITS)[number], number>),
  };
}

export async function readNftTerms(
  signal?: AbortSignal
): Promise<NftTerms | "unknown" | null> {
  try {
    return nftTermsOf(await chainGatewayGet<unknown>("/v1/ops", { signal }));
  } catch {
    return "unknown";
  }
}

/** One collection, as the chain's read gives it. */
export interface CollectionFacts {
  readonly collectionId: Hex;
  /** The identity that adds works to it; null for none. */
  readonly controller: Hex | null;
  readonly creator: Hex;
  /** Made before the 6529 chain moved to its present currency. */
  readonly retired: boolean;
  readonly workCount: bigint;
  /** Its conservation tier, by the read's word. */
  readonly tier: string;
  /** The powers no work in it can list, by the read's words. */
  readonly bans: readonly string[];
}

export function collectionFactsOf(data: unknown): CollectionFacts | null {
  if (!isRecord(data)) {
    return null;
  }
  const collectionId = idOf(data["collectionId"]);
  const controller = partyOrNull(data["controller"]);
  const creator = partyWord(data["creator"]);
  const workCount = digits(data["workCount"]);
  const tier = wordOf(data["conservationTier"]);
  const bans = wordList(data["bans"]);
  if (
    collectionId === null ||
    controller === undefined ||
    creator === null ||
    workCount === null ||
    tier === null ||
    bans === null ||
    typeof data["retired"] !== "boolean"
  ) {
    return null;
  }
  return {
    collectionId,
    controller,
    creator,
    retired: data["retired"],
    workCount,
    tier,
    bans,
  };
}

/** A power a work lists: what it allows, who holds it, how they decide. */
export interface WorkPower {
  readonly power: string;
  readonly holder: string;
  readonly rule: string;
}

/** One work, as the chain's read gives it: what its screens check. */
export interface WorkFacts {
  readonly workId: Hex;
  readonly collectionId: Hex | null;
  readonly maker: Hex;
  readonly controller: Hex | null;
  readonly status: "DRAFT" | "OPEN";
  /** Made before the 6529 chain moved to its present currency. */
  readonly retired: boolean;
  readonly creators: readonly Hex[];
  /** Bit i set: creators[i] has accepted. */
  readonly accepted: bigint;
  readonly classCount: number;
  readonly manifestHash: Hex;
  readonly floor: number;
  /** When a draft's time to be accepted ends; 0 for an open work. */
  readonly expiresMs: number;
  readonly hasOriginal: boolean;
  readonly powers: readonly WorkPower[];
  readonly primaryShares: number;
  readonly resaleShares: number;
}

const powerOf = (value: unknown): WorkPower | null => {
  if (!isRecord(value)) {
    return null;
  }
  const power = wordOf(value["power"]);
  const holder = wordOf(value["holder"]);
  const rule = wordOf(value["rule"]);
  return power === null || holder === null || rule === null
    ? null
    : { power, holder, rule };
};

const statusOf = (value: unknown): "DRAFT" | "OPEN" | null =>
  value === "DRAFT" || value === "OPEN" ? value : null;

export function workFactsOf(data: unknown): WorkFacts | null {
  if (!isRecord(data)) {
    return null;
  }
  const workId = idOf(data["workId"]);
  const collection = idOf(data["collectionId"]);
  const maker = partyWord(data["maker"]);
  const controller = partyOrNull(data["controller"]);
  const status = statusOf(data["status"]);
  const creators = parties(data["creators"]);
  const accepted = digits(data["accepted"]);
  const classCount = count(data["classCount"]);
  const manifestHash = idOf(data["manifestHash"]);
  const floor = count(data["floor"]);
  const expiresMs = count(data["expiresMs"]);
  const rawPowers = data["powers"];
  const powers = Array.isArray(rawPowers) ? rawPowers.map(powerOf) : null;
  const primary = data["primarySplit"];
  const resale = data["resaleSplit"];
  if (
    workId === null ||
    collection === null ||
    maker === null ||
    controller === undefined ||
    status === null ||
    creators === null ||
    accepted === null ||
    classCount === null ||
    manifestHash === null ||
    floor === null ||
    expiresMs === null ||
    typeof data["retired"] !== "boolean" ||
    typeof data["hasOriginal"] !== "boolean" ||
    powers === null ||
    powers.includes(null) ||
    !Array.isArray(primary) ||
    !Array.isArray(resale)
  ) {
    return null;
  }
  return {
    workId,
    collectionId: collection === ZERO_WORD ? null : collection,
    maker,
    controller,
    status,
    retired: data["retired"],
    creators,
    accepted,
    classCount,
    manifestHash,
    floor,
    expiresMs,
    hasOriginal: data["hasOriginal"],
    powers: powers as WorkPower[],
    primaryShares: primary.length,
    resaleShares: resale.length,
  };
}

async function readOne<T>(
  path: string,
  id: string,
  check: (data: unknown) => T | null,
  signal?: AbortSignal
): Promise<T | "unknown" | null> {
  if (!HEX64.test(id)) {
    return null;
  }
  try {
    const data = await chainGatewayGet<unknown>(`${path}/${id.toLowerCase()}`, {
      signal,
      query: HEAD,
      nullOn404: true,
    });
    return data === null ? null : (check(data) ?? "unknown");
  } catch {
    return "unknown";
  }
}

/** One collection: null for none by that ID, "unknown" for no answer. */
export const readCollection = (id: string, signal?: AbortSignal) =>
  readOne("/v1/collections", id, collectionFactsOf, signal);

/** One work: null for none by that ID, "unknown" for no answer. */
export const readWork = (id: string, signal?: AbortSignal) =>
  readOne("/v1/works", id, workFactsOf, signal);

/** One row of the works an identity makes, controls or is a creator of. */
export interface WorkRow {
  readonly workId: Hex;
  readonly collectionId: Hex | null;
  readonly status: "DRAFT" | "OPEN";
  readonly maker: Hex;
  readonly controller: Hex | null;
  readonly creators: readonly Hex[];
  readonly accepted: bigint;
  readonly classCount: number;
  readonly expiresMs: number;
}

function workRowOf(row: unknown): WorkRow | null {
  if (!isRecord(row)) {
    return null;
  }
  const workId = idOf(row["workId"]);
  const collection = idOf(row["collectionId"]);
  const status = statusOf(row["status"]);
  const maker = partyWord(row["maker"]);
  const controller = partyOrNull(row["controller"]);
  const creators = parties(row["creators"]);
  const accepted = digits(row["accepted"]);
  const classCount = count(row["classCount"]);
  const expiresMs = count(row["expiresMs"]);
  if (
    workId === null ||
    collection === null ||
    status === null ||
    maker === null ||
    controller === undefined ||
    creators === null ||
    accepted === null ||
    classCount === null ||
    expiresMs === null
  ) {
    return null;
  }
  return {
    workId,
    collectionId: collection === ZERO_WORD ? null : collection,
    status,
    maker,
    controller,
    creators,
    accepted,
    classCount,
    expiresMs,
  };
}

/**
 * A page of rows. `partial` when the chain says there are more: it reads
 * a bounded number of records a page, so a page can say so with few rows.
 */
interface Rows<T> {
  readonly rows: readonly T[];
  readonly partial: boolean;
}

/** A by-identity page ({count, more, next, <name>: [...]}), checked. */
function pageOf<T>(
  data: unknown,
  name: string,
  row: (value: unknown) => T | null
): Rows<T> | null {
  if (!isRecord(data) || !Array.isArray(data[name])) {
    return null;
  }
  const rows = (data[name] as unknown[]).map(row);
  return rows.includes(null)
    ? null
    : { rows: rows as T[], partial: data["more"] === true };
}

async function readPage<T>(
  path: string,
  identity: string,
  name: string,
  row: (value: unknown) => T | null,
  signal?: AbortSignal
): Promise<Rows<T> | "unknown"> {
  if (!HEX64.test(identity)) {
    return "unknown";
  }
  try {
    const data = await chainGatewayGet<unknown>(
      `${path}/${identity.toLowerCase()}`,
      { signal, query: { ...HEAD, limit: NFT_PAGE } }
    );
    return pageOf(data, name, row) ?? "unknown";
  } catch {
    return "unknown";
  }
}

/** The works an identity makes, controls or is a creator of: one page. */
export const readWorksOf = (identity: string, signal?: AbortSignal) =>
  readPage("/v1/works/by-identity", identity, "works", workRowOf, signal);

const actsAs = (actsFor: readonly string[], party: string | null): boolean =>
  party !== null && actsFor.some((p) => p.toLowerCase() === party);

/** The creator bits of `work` an identity acting for `actsFor` holds. */
export function creatorBits(
  work: Pick<WorkFacts, "creators">,
  actsFor: readonly string[]
): bigint {
  return work.creators.reduce(
    (bits, creator, i) =>
      actsAs(actsFor, creator) ? bits | (1n << BigInt(i)) : bits,
    0n
  );
}

const allBits = (work: Pick<WorkFacts, "creators">) =>
  (1n << BigInt(work.creators.length)) - 1n;

const banned = (collection: CollectionFacts, power: string): boolean =>
  collection.bans.includes(power);

/** Who acts, when, and under which of the chain's terms. */
interface Acting {
  /** The identity's ID, then the identities merged into it. */
  readonly actsFor: readonly string[];
  readonly nowMs: number;
  readonly terms: NftTerms;
}

/**
 * Why an identity can't accept (`accept`) or refuse the draft `work`, as
 * the chain would refuse it; null when it can. Anyone can clear a draft
 * whose time ran out. The acceptance that opens a work checks its
 * collection again (`collection`, null for none) and the chain's present
 * limits. The chain also lets a maker that shares an heir with the
 * collection's controller open it, which a read doesn't show, so that
 * check is left to the chain.
 */
export function creatorAcceptGuard(
  work: WorkFacts | null,
  collection: CollectionFacts | null,
  { actsFor, nowMs, terms }: Acting,
  accept: boolean
): Say | null {
  const op = "CREATOR_ACCEPT";
  if (work === null) {
    return refused(op, "NOT_FOUND");
  }
  if (work.status !== "DRAFT") {
    return refused(op, "WORK_NOT_OPEN");
  }
  const mine = creatorBits(work, actsFor);
  if (!accept) {
    const named = mine !== 0n || actsAs(actsFor, work.maker);
    return named || nowMs >= work.expiresMs
      ? null
      : refused(op, "NOT_AUTHORIZED_FOR_OBJECT");
  }
  if (work.classCount === 0) {
    return { tone: "bad", key: "transactions.do.accept.noClasses" };
  }
  if (work.retired) {
    return refused(op, "WORK_RETIRED");
  }
  if (nowMs >= work.expiresMs) {
    return refused(op, "DRAFT_EXPIRED");
  }
  if (mine === 0n) {
    return refused(op, "NOT_AUTHORIZED_FOR_OBJECT");
  }
  if ((work.accepted & mine) === mine) {
    return refused(op, "NO_CHANGE");
  }
  if ((work.accepted | mine) !== allBits(work)) {
    return null;
  }
  return openingGuard(work, collection, terms);
}

/** What the acceptance that opens `work` checks again, in its order. */
function openingGuard(
  work: WorkFacts,
  collection: CollectionFacts | null,
  terms: NftTerms
): Say | null {
  const op = "CREATOR_ACCEPT";
  if (collection !== null) {
    if (collection.retired) {
      return refused(op, "WORK_RETIRED");
    }
    if (banned(collection, "ADD_WORK")) {
      return refused(op, "COLLECTION_LOCKED");
    }
    if (work.powers.some((p) => banned(collection, p.power))) {
      return refused(op, "COVENANT_BANNED");
    }
    if (collection.workCount >= 0xffff_ffffn) {
      return refused(op, "LIMIT");
    }
  }
  return work.creators.length > terms.maxWorkCreators ||
    work.primaryShares > terms.maxSplitRecipients ||
    work.resaleShares > terms.maxSplitRecipients ||
    work.classCount > terms.maxWorkClasses
    ? refused(op, "LIMIT")
    : null;
}

/**
 * CREATOR_ACCEPT's body for `work` as read. The chain refuses an
 * acceptance whose manifest, class count or floor differ from the
 * draft's own, so they are the read's, never typed. A refusal is checked
 * against none of them, but its class count must still be 1 or more.
 */
export function creatorAcceptBody(work: WorkFacts, accept: boolean) {
  return {
    workId: work.workId,
    manifestHash: work.manifestHash,
    classCount: accept ? work.classCount : Math.max(1, work.classCount),
    floor: work.floor,
    accept: accept ? 1 : 0,
  };
}

/**
 * The power `power` of `work` in force: listed, and not banned by its
 * collection. The reads give no ends: no operation the chain runs now ends
 * a power, and a collection's bans hold from its birth.
 */
function inForce(
  work: WorkFacts,
  collection: CollectionFacts | null,
  power: string
): WorkPower | null {
  const term = work.powers.find((p) => p.power === power) ?? null;
  return term === null || (collection !== null && banned(collection, power))
    ? null
    : term;
}

/** Who holds `term` of `work`: the first creator, or the controller. */
function holderOf(term: WorkPower, work: WorkFacts): Hex | null {
  if (term.holder === "CREATOR" && term.rule === "PRIMARY") {
    return work.creators[0] ?? null;
  }
  return term.holder === "CONTROLLER" ? work.controller : null;
}

/** A class's role that only one class of a work can have. */
const ROLE_ORIGINAL = 1;

/**
 * Why an identity can't add a class of role `role` to `work` (in
 * `collection`, null for none), as the chain would refuse it; null when it
 * can. A draft's classes are its maker's; an open work's are whoever holds
 * its ADD_CLASS power.
 */
export function classAddGuard(
  work: WorkFacts | null,
  collection: CollectionFacts | null,
  { actsFor, nowMs, terms }: Acting,
  role: number
): Say | null {
  const op = "CLASS_ADD";
  if (work === null) {
    return refused(op, "NOT_FOUND");
  }
  if (work.retired) {
    return refused(op, "WORK_RETIRED");
  }
  const draft = work.status === "DRAFT";
  if (draft && !actsAs(actsFor, work.maker)) {
    return refused(op, "NOT_AUTHORIZED_FOR_OBJECT");
  }
  if (!draft) {
    const term = inForce(work, collection, "ADD_CLASS");
    if (term === null || !actsAs(actsFor, holderOf(term, work))) {
      return refused(op, "POWER_NOT_HELD");
    }
  }
  if (work.classCount >= terms.maxWorkClasses) {
    return refused(op, "LIMIT");
  }
  if (role === ROLE_ORIGINAL && work.hasOriginal) {
    return refused(op, "CLASS_RULE");
  }
  if (draft && nowMs >= work.expiresMs) {
    return refused(op, "DRAFT_EXPIRED");
  }
  return inForce(work, collection, "MINT") === null
    ? refused(op, "POWER_NOT_HELD")
    : null;
}

/**
 * Making a collection costs `fee` $fake6529 beside the transaction's fee,
 * from the signing wallet; `spendable` is what it holds past the most the
 * transaction's fee can be. Null when it covers it.
 */
export function collectionFeeGuard(fee: bigint, spendable: bigint): Say | null {
  return fee > 0n && spendable < fee
    ? refused("COLLECTION_CREATE", "INSUFFICIENT_BALANCE")
    : null;
}

/** A work the acceptance or class screen offers to pick. */
interface NftPick {
  readonly id: Hex;
  readonly label: MessageKey;
  readonly values: Readonly<Record<string, string | number>>;
}

const shortId = (id: string) => `${id.slice(0, 6)}…${id.slice(-4)}`;
const byId = (a: { id: string }, b: { id: string }): number => {
  if (a.id === b.id) {
    return 0;
  }
  return a.id < b.id ? -1 : 1;
};
const bitCount = (bits: bigint) =>
  bits
    .toString(2)
    .split("")
    .filter((b) => b === "1").length;

/**
 * The drafts waiting on an identity acting for `actsFor` at `nowMs`: it
 * is a creator, and the draft's time hasn't run out. Soonest end first.
 */
export function acceptPicks(
  rows: readonly WorkRow[],
  actsFor: readonly string[],
  nowMs: number
): NftPick[] {
  return rows
    .filter(
      (row) =>
        row.status === "DRAFT" &&
        nowMs < row.expiresMs &&
        creatorBits(row, actsFor) !== 0n
    )
    .sort(
      (a, b) =>
        a.expiresMs - b.expiresMs || byId({ id: a.workId }, { id: b.workId })
    )
    .map((row) => ({
      id: row.workId,
      label: "transactions.do.accept.pick.row" as MessageKey,
      values: {
        id: shortId(row.workId),
        accepted: bitCount(row.accepted),
        creators: row.creators.length,
      },
    }));
}

/**
 * The works an identity acting for `actsFor` can add a class to at
 * `nowMs`: its own drafts still open to classes, and open works whose
 * first creator or controller it is. An open work's power to add classes
 * is in its read, so the screen checks the one picked with classAddGuard.
 */
export function editionPicks(
  rows: readonly WorkRow[],
  actsFor: readonly string[],
  nowMs: number,
  terms: NftTerms
): NftPick[] {
  return rows
    .filter((row) => {
      if (row.classCount >= terms.maxWorkClasses) {
        return false;
      }
      if (row.status === "DRAFT") {
        return nowMs < row.expiresMs && actsAs(actsFor, row.maker);
      }
      return (
        actsAs(actsFor, row.creators[0] ?? null) ||
        actsAs(actsFor, row.controller)
      );
    })
    .map((row) => ({
      id: row.workId,
      label: "transactions.do.edition.pick.row" as MessageKey,
      values: { id: shortId(row.workId), classes: row.classCount },
    }))
    .sort(byId);
}
