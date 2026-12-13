import type { Hex } from "viem";

import { chainGatewayGet } from "@/lib/chain-identity/gateway";

/**
 * The money screens' gateway reads, each checked into a plain shape: an
 * escrow, the escrows a wallet is a party to, a fee sponsorship, and the
 * sponsorships a wallet set. Amounts and times come from the read, never
 * from a constant here. A read the gateway doesn't serve (404) is null;
 * an answer this page can't read is "unknown", so a screen never acts on
 * a shape it doesn't know.
 *
 * The routes are the 6529 validator's API mode (`escrows.rs` and
 * `sponsors.rs`, release 0.31.12): amounts and 64-bit times are decimal
 * strings, ids `0x` and 64 hex digits, addresses `0x` and 40.
 */

const HEAD = { at: "head" } as const;
/** The most transactions one list page walks, the routes' own most. */
const LIST_PAGE_MOST = 100;

type Json = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);
/** A value already checked as hex, lowercase. */
const hexOf = (value: unknown): Hex => String(value).toLowerCase() as Hex;
const isWord = (value: unknown): value is Hex =>
  typeof value === "string" && /^0x[0-9a-fA-F]{64}$/.test(value);
const isAddress = (value: unknown): value is Hex =>
  typeof value === "string" && /^0x[0-9a-fA-F]{40}$/.test(value);

/** A whole amount, as a decimal string; null for anything else. */
function amountOf(value: unknown): bigint | null {
  return typeof value === "string" && /^\d{1,39}$/.test(value)
    ? BigInt(value)
    : null;
}

/** A time in ms or a small count, a decimal string or a safe number. */
function wholeOf(value: unknown): number | null {
  const n =
    typeof value === "string" && /^\d{1,16}$/.test(value)
      ? Number(value)
      : value;
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? n : null;
}

// ------------------------------------------------------------ wallet lists

/**
 * The most pages a wallet list reads. A page walks up to LIST_PAGE_MOST of
 * the wallet's transactions of every kind, and its identity's, and lists
 * the escrows or sponsorships among them, so a page can list none and the
 * list still go on.
 */
const LIST_PAGES_MOST = 10;
/** The most rows a wallet list keeps. */
const LIST_ROWS_MOST = 100;

/** How many rows a list page's data holds under `key`; null if it can't say. */
const rowsIn = (data: unknown, key: string): number | null => {
  const rows = isRecord(data) ? data[key] : null;
  return Array.isArray(rows) ? rows.length : null;
};

/** A list envelope's cursor for the page after it; null on the last page. */
const nextOf = (answer: unknown): string | null => {
  const next = isRecord(answer) ? answer["next"] : null;
  return typeof next === "string" && next !== "" ? next : null;
};

/** A wallet list's pages, and whether the list goes on past them. */
interface ListPages {
  readonly pages: readonly unknown[];
  readonly cut: boolean;
}

/**
 * A wallet list's pages, newest first, in API mode's list envelope: each
 * page's `data`, the next read from the page before's `next` cursor
 * (`after`), until the list ends, its pages hold LIST_ROWS_MOST rows,
 * LIST_PAGES_MOST pages are read, or `rows` can't count a page's rows.
 * Null when the gateway doesn't serve the list. A later page the gateway
 * doesn't serve ends the list there, cut.
 *
 * Each page reads the head as it is when that page is asked for, so a
 * list can mix heads. The route could hold later pages to the first
 * page's height (`?height=N`, chain-api `routes.rs` pinned_views), but
 * the list only offers rows: a screen acts on its own read of the
 * picked one.
 */
async function readPages(
  path: string,
  rows: (data: unknown) => number | null,
  signal?: AbortSignal
): Promise<ListPages | null> {
  const pages: unknown[] = [];
  let listed = 0;
  let after: string | null = null;
  do {
    const answer = await chainGatewayGet<unknown>(path, {
      signal,
      query: {
        ...HEAD,
        limit: LIST_PAGE_MOST,
        ...(after === null ? {} : { after }),
      },
      nullOn404: true,
      bare: true,
    });
    if (answer === null) {
      return pages.length === 0 ? null : { pages, cut: true };
    }
    const data = isRecord(answer) ? answer["data"] : null;
    pages.push(data);
    const count = rows(data);
    if (count === null) {
      return { pages, cut: false };
    }
    listed += count;
    after = nextOf(answer);
  } while (
    after !== null &&
    listed < LIST_ROWS_MOST &&
    pages.length < LIST_PAGES_MOST
  );
  return { pages, cut: after !== null };
}

// ---------------------------------------------------------------- escrow

export type EscrowStatus =
  | "funding"
  | "active"
  | "released"
  | "refunded"
  | "cancelled";

const STATUSES: readonly EscrowStatus[] = [
  "funding",
  "active",
  "released",
  "refunded",
  "cancelled",
];

/** Paid out, sent back or cancelled: nothing more can happen to it. */
export const isEnded = (status: EscrowStatus): boolean =>
  status === "released" || status === "refunded" || status === "cancelled";

/**
 * A prize's result time, as the release and the refund read it: counted
 * with winners, counted without (skipped), still to be counted, or never.
 */
export type PrizeResult = "decided" | "not_decided" | "open" | "never";

const RESULTS: readonly PrizeResult[] = [
  "decided",
  "not_decided",
  "open",
  "never",
];

export interface EscrowController {
  /** An identity, one of whose wallets signs for it, or one wallet. */
  readonly kind: "identity" | "wallet";
  /** The identity's id, or the wallet's address. */
  readonly account: Hex;
}

export interface EscrowPayoutFacts {
  /** 0 for a held payment's payee; a prize's place from 1. */
  readonly rank: number;
  /** The wallet paid; null for a prize's place, which its winner takes. */
  readonly payee: Hex | null;
  readonly amount: bigint;
}

/** `GET /v1/escrows/{escrowId}`, checked. */
export interface EscrowFacts {
  readonly escrowId: Hex;
  readonly prize: boolean;
  /** The wallet that set it up and puts money in. */
  readonly funder: Hex;
  /** Who pays a held payment out; null for a prize. */
  readonly controller: EscrowController | null;
  readonly assetId: Hex;
  readonly target: bigint;
  readonly funded: bigint;
  readonly status: EscrowStatus;
  /** A prize's decision and result time; null for a held payment. */
  readonly decisionId: Hex | null;
  readonly resultTime: number | null;
  readonly deadline: number;
  /** Where the money goes back to: the funder unless it named another. */
  readonly refundTo: Hex;
  readonly payouts: readonly EscrowPayoutFacts[];
  /** A prize's result; null for a held payment. */
  readonly result: PrizeResult | null;
}

function controllerOf(value: unknown): EscrowController | null | undefined {
  if (value === null) {
    return null;
  }
  if (!isRecord(value)) {
    return undefined;
  }
  const { kind, account } = value;
  if (kind === "identity" && isWord(account)) {
    return { kind: "identity", account: hexOf(account) };
  }
  if (kind === "address" && isAddress(account)) {
    return { kind: "wallet", account: hexOf(account) };
  }
  return undefined;
}

function payoutOf(value: unknown, prize: boolean): EscrowPayoutFacts | null {
  if (!isRecord(value)) {
    return null;
  }
  const rank = wholeOf(value["rank"]);
  const amount = amountOf(value["amount"]);
  const payee = value["payee"];
  const payeeOk = prize ? payee === null : isAddress(payee);
  if (rank === null || amount === null || !payeeOk) {
    return null;
  }
  return { rank, payee: isAddress(payee) ? hexOf(payee) : null, amount };
}

/**
 * The escrow read's data, checked; null for a shape this page doesn't
 * know: a template or status it can't name, a prize without its decision,
 * result time and result, or a held payment with any of them.
 */
export function escrowFacts(data: unknown): EscrowFacts | null {
  if (!isRecord(data)) {
    return null;
  }
  const template = data["template"];
  const prize = template === "prize";
  const status = STATUSES.find((s) => s === data["status"]);
  const controller = controllerOf(data["controller"]);
  const target = amountOf(data["target"]);
  const funded = amountOf(data["funded"]);
  const deadline = wholeOf(data["deadline"]);
  const resultTime = prize ? wholeOf(data["resultTime"]) : null;
  const read = data["result"];
  const result = isRecord(read)
    ? (RESULTS.find((r) => r === read["state"]) ?? null)
    : null;
  const rows = Array.isArray(data["payouts"]) ? data["payouts"] : null;
  const payouts = rows?.map((row) => payoutOf(row, prize)) ?? null;
  const prizeOk = prize
    ? controller === null &&
      isWord(data["decisionId"]) &&
      resultTime !== null &&
      result !== null
    : controller !== null &&
      controller !== undefined &&
      data["decisionId"] === null &&
      data["resultTime"] === null &&
      data["result"] === null;
  if (
    (template !== "controlled" && !prize) ||
    !prizeOk ||
    status === undefined ||
    !isWord(data["escrowId"]) ||
    !isAddress(data["funder"]) ||
    !isWord(data["assetId"]) ||
    !isAddress(data["refundTo"]) ||
    target === null ||
    funded === null ||
    deadline === null ||
    payouts === null ||
    payouts.includes(null)
  ) {
    return null;
  }
  return {
    escrowId: hexOf(data["escrowId"]),
    prize,
    funder: hexOf(data["funder"]),
    controller: controller ?? null,
    assetId: hexOf(data["assetId"]),
    target,
    funded,
    status,
    decisionId: prize ? hexOf(data["decisionId"]) : null,
    resultTime,
    deadline,
    refundTo: hexOf(data["refundTo"]),
    payouts: payouts as EscrowPayoutFacts[],
    result: prize ? result : null,
  };
}

/**
 * One escrow at the head; null when there is none (ended and deleted, or
 * never set up); "unknown" when the answer isn't one this page can read,
 * or is another escrow's.
 */
export async function readEscrow(
  escrowId: Hex,
  signal?: AbortSignal
): Promise<EscrowFacts | "unknown" | null> {
  const data = await chainGatewayGet<unknown>(
    `/v1/escrows/${hexOf(escrowId)}`,
    { signal, query: HEAD, nullOn404: true }
  );
  if (data === null) {
    return null;
  }
  const facts = escrowFacts(data);
  return facts?.escrowId === hexOf(escrowId) ? facts : "unknown";
}

/** A wallet's part in an escrow, as the list names it. */
export type EscrowRole = "funder" | "controller" | "payee" | "refund";

const ROLES: readonly EscrowRole[] = [
  "funder",
  "controller",
  "payee",
  "refund",
];

/** One row of `GET /v1/escrows/for/{address}`. */
export interface EscrowRow {
  readonly escrowId: Hex;
  /** The wallet's parts in it, or its identity's, in the list's order. */
  readonly roles: readonly EscrowRole[];
  readonly prize: boolean;
  readonly status: EscrowStatus;
  readonly assetId: Hex;
  readonly funded: bigint;
  readonly target: bigint;
  readonly deadline: number;
  readonly resultTime: number | null;
  readonly decisionId: Hex | null;
}

function escrowRow(value: unknown): EscrowRow | null {
  if (!isRecord(value) || !Array.isArray(value["roles"])) {
    return null;
  }
  const template = value["template"];
  const prize = template === "prize";
  const status = STATUSES.find((s) => s === value["status"]);
  const roles = value["roles"].map((r) => ROLES.find((x) => x === r));
  const funded = amountOf(value["funded"]);
  const target = amountOf(value["target"]);
  const deadline = wholeOf(value["deadline"]);
  const resultTime = prize ? wholeOf(value["resultTime"]) : null;
  if (
    (template !== "controlled" && !prize) ||
    status === undefined ||
    roles.length === 0 ||
    roles.includes(undefined) ||
    !isWord(value["escrowId"]) ||
    !isWord(value["assetId"]) ||
    funded === null ||
    target === null ||
    deadline === null ||
    (prize && (resultTime === null || !isWord(value["decisionId"])))
  ) {
    return null;
  }
  return {
    escrowId: hexOf(value["escrowId"]),
    roles: roles as EscrowRole[],
    prize,
    status,
    assetId: hexOf(value["assetId"]),
    funded,
    target,
    deadline,
    resultTime,
    decisionId: prize ? hexOf(value["decisionId"]) : null,
  };
}

/** `GET /v1/escrows/for/{address}`, page after page, checked. */
export interface EscrowList {
  /** The identity the wallet is in at the read, or null. */
  readonly identity: Hex | null;
  readonly escrows: readonly EscrowRow[];
  /**
   * Rows, on any of the pages read, that this page can't read (a status
   * it doesn't know yet), left out.
   */
  readonly skipped: number;
  /**
   * False when some of the wallet's escrows may be missing: the node's
   * index doesn't reach back far enough, or the list goes on past the
   * pages read (readPages).
   */
  readonly complete: boolean;
}

function escrowList(data: unknown, wallet: string): EscrowList | null {
  if (
    !isRecord(data) ||
    !Array.isArray(data["escrows"]) ||
    !isAddress(data["address"]) ||
    hexOf(data["address"]) !== hexOf(wallet) ||
    !(data["identity"] === null || isWord(data["identity"]))
  ) {
    return null;
  }
  const rows = data["escrows"].map(escrowRow);
  const escrows = rows.filter((row): row is EscrowRow => row !== null);
  return {
    identity: isWord(data["identity"]) ? hexOf(data["identity"]) : null,
    escrows,
    skipped: rows.length - escrows.length,
    complete: data["complete"] !== false,
  };
}

/** A wallet's escrow list from its pages, at most LIST_ROWS_MOST rows. */
function joinedEscrows(lists: readonly EscrowList[], cut: boolean): EscrowList {
  const escrows = lists.flatMap((list) => list.escrows);
  return {
    identity: lists[0]?.identity ?? null,
    escrows: escrows.slice(0, LIST_ROWS_MOST),
    skipped: lists.reduce((n, list) => n + list.skipped, 0),
    complete:
      !cut &&
      escrows.length <= LIST_ROWS_MOST &&
      lists.every((list) => list.complete),
  };
}

/**
 * The escrows `wallet` or its identity is a party to, newest first, page
 * after page (readPages). Null when the gateway doesn't serve the list.
 */
export async function readEscrowsFor(
  wallet: string,
  signal?: AbortSignal
): Promise<EscrowList | "unknown" | null> {
  const read = await readPages(
    `/v1/escrows/for/${hexOf(wallet)}`,
    (data) => rowsIn(data, "escrows"),
    signal
  );
  if (read === null) {
    return null;
  }
  const lists = read.pages.map((data) => escrowList(data, wallet));
  return lists.every((list): list is EscrowList => list !== null)
    ? joinedEscrows(lists, read.cut)
    : "unknown";
}

// ---------------------------------------------------------- fee sponsors

export interface SponsorBeneficiary {
  readonly kind: "identity" | "wallet";
  /** The identity's id, or the wallet's address. */
  readonly value: Hex;
}

export interface SponsorUse {
  readonly slot: number;
  readonly spent: bigint;
  /** Spent today (UTC); 0 once the day has passed. */
  readonly daySpent: bigint;
  readonly dayFailures: number;
}

/** A fee sponsorship, as `GET /v1/sponsors/{allowanceId}` gives it, checked. */
export interface Sponsorship {
  readonly allowanceId: Hex;
  readonly sponsor: Hex;
  readonly beneficiaries: readonly SponsorBeneficiary[];
  /** The kinds of transaction it pays for, by code. */
  readonly ops: readonly number[];
  readonly perActionCap: bigint;
  /** 0 for none. */
  readonly perBeneficiaryCap: bigint;
  readonly totalCap: bigint;
  /** 0 for none. */
  readonly perBeneficiaryDayCap: bigint;
  readonly perBeneficiaryDayFailCap: bigint;
  readonly flags: number;
  readonly expiresAt: number;
  /** What it holds now: what is left to pay fees with. */
  readonly left: bigint;
  readonly uses: readonly SponsorUse[];
}

function beneficiaryOf(value: unknown): SponsorBeneficiary | null {
  if (!isRecord(value)) {
    return null;
  }
  if (value["kind"] === "identity" && isWord(value["value"])) {
    return { kind: "identity", value: hexOf(value["value"]) };
  }
  if (value["kind"] === "address" && isAddress(value["value"])) {
    return { kind: "wallet", value: hexOf(value["value"]) };
  }
  return null;
}

function opCodeOf(value: unknown): number | null {
  const text = isRecord(value) ? value["code"] : null;
  return typeof text === "string" && /^0x[0-9a-fA-F]{4}$/.test(text)
    ? Number.parseInt(text.slice(2), 16)
    : null;
}

function useOf(value: unknown): SponsorUse | null {
  if (!isRecord(value)) {
    return null;
  }
  const slot = wholeOf(value["slot"]);
  const spent = amountOf(value["spent"]);
  const daySpent = amountOf(value["daySpent"]);
  const dayFailures = wholeOf(value["dayFailures"]);
  return slot === null ||
    spent === null ||
    daySpent === null ||
    dayFailures === null
    ? null
    : { slot, spent, daySpent, dayFailures };
}

function sponsorshipOf(data: unknown): Sponsorship | null {
  if (
    !isRecord(data) ||
    !isWord(data["allowanceId"]) ||
    !isAddress(data["sponsor"]) ||
    !Array.isArray(data["beneficiaries"]) ||
    !Array.isArray(data["ops"])
  ) {
    return null;
  }
  const beneficiaries = data["beneficiaries"].map(beneficiaryOf);
  const ops = data["ops"].map(opCodeOf);
  const uses = Array.isArray(data["uses"]) ? data["uses"].map(useOf) : null;
  const perAction = amountOf(data["perActionCap"]);
  const perBeneficiary = amountOf(data["perBeneficiaryCap"]);
  const total = amountOf(data["totalCap"]);
  const perDay = amountOf(data["perBeneficiaryDayCap"]);
  const perDayFail = amountOf(data["perBeneficiaryDayFailCap"]);
  const left = amountOf(data["left"]);
  const flags = wholeOf(data["flags"]);
  const expiresAt = wholeOf(data["expiresAt"]);
  if (
    beneficiaries.includes(null) ||
    ops.includes(null) ||
    uses === null ||
    uses.includes(null) ||
    perAction === null ||
    perBeneficiary === null ||
    total === null ||
    perDay === null ||
    perDayFail === null ||
    left === null ||
    flags === null ||
    expiresAt === null
  ) {
    return null;
  }
  return {
    allowanceId: hexOf(data["allowanceId"]),
    sponsor: hexOf(data["sponsor"]),
    beneficiaries: beneficiaries as SponsorBeneficiary[],
    ops: ops as number[],
    perActionCap: perAction,
    perBeneficiaryCap: perBeneficiary,
    totalCap: total,
    perBeneficiaryDayCap: perDay,
    perBeneficiaryDayFailCap: perDayFail,
    flags,
    expiresAt,
    left,
    uses: uses as SponsorUse[],
  };
}

/**
 * One sponsorship at the head; null once it is gone (ended or never set);
 * "unknown" when the answer can't be read, or is another sponsorship's.
 */
export async function readSponsorship(
  allowanceId: Hex,
  signal?: AbortSignal
): Promise<Sponsorship | "unknown" | null> {
  const data = await chainGatewayGet<unknown>(
    `/v1/sponsors/${hexOf(allowanceId)}`,
    { signal, query: HEAD, nullOn404: true }
  );
  if (data === null) {
    return null;
  }
  const sponsorship = sponsorshipOf(data);
  return sponsorship?.allowanceId === hexOf(allowanceId)
    ? sponsorship
    : "unknown";
}

/** `GET /v1/sponsors/by-sponsor/{address}`, page after page, checked. */
export interface SponsorshipList {
  readonly sponsorships: readonly Sponsorship[];
  /**
   * False when some the wallet set may be missing: the node's index
   * doesn't reach back far enough, or the list goes on past the pages read
   * (readPages).
   */
  readonly complete: boolean;
}

/**
 * The list's data, checked: every row must read, and be the wallet's
 * own, or the whole answer is one this page can't read.
 */
function sponsorshipList(
  data: unknown,
  sponsor: string
): SponsorshipList | null {
  if (
    !isRecord(data) ||
    !isAddress(data["sponsor"]) ||
    hexOf(data["sponsor"]) !== hexOf(sponsor) ||
    !Array.isArray(data["allowances"])
  ) {
    return null;
  }
  const rows = data["allowances"].map(sponsorshipOf);
  if (rows.some((row) => row?.sponsor !== hexOf(sponsor))) {
    return null;
  }
  return {
    sponsorships: rows as Sponsorship[],
    complete: data["complete"] !== false,
  };
}

/**
 * The sponsorships `sponsor` set that still stand, newest first, page
 * after page (readPages), at most LIST_ROWS_MOST. Null when the gateway
 * doesn't serve the list.
 */
export async function readSponsorships(
  sponsor: string,
  signal?: AbortSignal
): Promise<SponsorshipList | "unknown" | null> {
  const read = await readPages(
    `/v1/sponsors/by-sponsor/${hexOf(sponsor)}`,
    (data) => rowsIn(data, "allowances"),
    signal
  );
  if (read === null) {
    return null;
  }
  const lists = read.pages.map((data) => sponsorshipList(data, sponsor));
  if (!lists.every((list): list is SponsorshipList => list !== null)) {
    return "unknown";
  }
  const sponsorships = lists.flatMap((list) => list.sponsorships);
  return {
    sponsorships: sponsorships.slice(0, LIST_ROWS_MOST),
    complete:
      !read.cut &&
      sponsorships.length <= LIST_ROWS_MOST &&
      lists.every((list) => list.complete),
  };
}
