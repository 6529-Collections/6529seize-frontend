/**
 * Body rules of the group operations, GROUP_CREATE (0x0401) and
 * GROUP_REPLACE (0x0402), rule version 7, in the shapes a moved wave's
 * group editor writes (`groupWriters.ts`, `groupDefinition.ts`,
 * `groupOps.ts`): a public group with a description document, whose
 * members are TDH, REP received and NIC limits, wallets listed in and
 * wallets left out.
 */

import type { Hex } from "viem";
import {
  fail,
  int64,
  isZeroWord,
  list,
  struct,
  uint,
  word,
  type BodyResult,
  type Json,
} from "./checkValues";

/** GroupPredicateMode LIST_ONLY: the wallets listed, and no limit. */
const LIST_ONLY = 1n;
/** GroupPredicateMode ALL_CLAUSES: every limit holds. */
const ALL_CLAUSES = 2n;
/** GroupMetric: TDH 1, REP 2 (received) and NIC 3; 4 to 6 are reserved. */
const REP = 2n;
const NIC = 3n;
/** GroupMemberKind ADDRESS: a wallet, as its address word. */
const MEMBER_ADDRESS = 2n;
/** Visibility 1, public: the only one the website writes. */
const PUBLIC = 1n;
/** The most wallets a list holds (`MAX_GROUP_LIST`). */
const MAX_LIST = 16;
/**
 * The widest bound the form writes: 2^53 - 1, its open end (`NO_BOUND`),
 * since a bound is a safe integer or the open end.
 */
const NO_BOUND = BigInt(Number.MAX_SAFE_INTEGER);

const CLAUSE_FIELDS = ["metric", "category", "rater", "min", "max"] as const;
const MEMBER_FIELDS = ["kind", "value"] as const;

/** An address word: 12 zero bytes, then the wallet's 20. */
const ADDRESS_WORD = /^0x0{24}[0-9a-f]{40}$/;

/**
 * The limits as the form writes them, returning how many there are: at most
 * one a metric, in metric order (TDH, REP, NIC), which is the set's encoded
 * order. TDH and NIC name no category or rater; a REP limit that names a
 * rater names a category too. Each has min <= max, both within the open
 * ends.
 */
function limitCount(value: unknown): number {
  const items = list(value);
  let last = 0n;
  for (const item of items) {
    const clause = struct(item, CLAUSE_FIELDS);
    const metric = uint(clause["metric"], 8);
    const category = word(clause["category"]);
    const rater = word(clause["rater"]);
    const min = int64(clause["min"]);
    const max = int64(clause["max"]);
    const scoped =
      metric === REP
        ? isZeroWord(rater) || !isZeroWord(category)
        : isZeroWord(category) && isZeroWord(rater);
    if (
      metric <= last ||
      metric > NIC ||
      !scoped ||
      min > max ||
      min < -NO_BOUND ||
      max > NO_BOUND
    ) {
      fail();
    }
    last = metric;
  }
  return items.length;
}

/**
 * A list as the form writes it: at most 16 wallets, each a non-zero
 * address word, strictly ascending (the set's encoded order, with one
 * kind), so none twice.
 */
function walletList(value: unknown): readonly Hex[] {
  const items = list(value);
  if (items.length > MAX_LIST) fail();
  const wallets = items.map((item) => {
    const member = struct(item, MEMBER_FIELDS);
    const wallet = word(member["value"]);
    if (
      uint(member["kind"], 8) !== MEMBER_ADDRESS ||
      !ADDRESS_WORD.test(wallet) ||
      isZeroWord(wallet)
    ) {
      fail();
    }
    return wallet;
  });
  wallets.forEach((wallet, index) => {
    const previous = wallets[index - 1];
    if (previous !== undefined && wallet <= previous) fail();
  });
  return wallets;
}

/**
 * The definition both operations carry: a non-zero commitment to the
 * group's description document (its name and form), then either the
 * wallets listed alone (LIST_ONLY, at least one, no limit) or limits that
 * must all hold (ALL_CLAUSES, at least one, so the group never admits
 * everyone), with wallets listed in and left out, never both.
 */
function checkDefinition(body: Json): void {
  const defHash = word(body["defHash"]);
  const mode = uint(body["predicateMode"], 8);
  const limits = limitCount(body["clauses"]);
  const includes = walletList(body["includes"]);
  const excludes = walletList(body["excludes"]);
  const listed = new Set(includes);
  const shaped =
    (mode === LIST_ONLY && limits === 0 && includes.length > 0) ||
    (mode === ALL_CLAUSES && limits > 0);
  if (
    isZeroWord(defHash) ||
    !shaped ||
    excludes.some((wallet) => listed.has(wallet))
  ) {
    fail();
  }
}

/**
 * GROUP_CREATE (0x0401) as `groupCreate` writes it: a public group
 * (visibility 1) with no controller named, which the chain reads as the
 * signer's identity, and the definition above.
 */
export function groupCreate(body: Json): BodyResult {
  const controller = word(body["controller"]);
  const visibility = uint(body["visibility"], 8);
  checkDefinition(body);
  if (!isZeroWord(controller) || visibility !== PUBLIC) fail();
  return { title: "GroupCreate", summary: {} };
}

/**
 * GROUP_REPLACE (0x0402) as `groupReplace` writes it: a named group's next
 * definition, at the version read before the draft (1 or more), with the
 * controller kept (no new controller). The 6529 Network checks that the
 * signer's identity controls the group.
 */
export function groupReplace(body: Json): BodyResult {
  const group = word(body["groupId"]);
  const expectedVersion = uint(body["expectedVersion"], 32);
  const newController = word(body["newController"]);
  checkDefinition(body);
  if (isZeroWord(group) || expectedVersion < 1n || !isZeroWord(newController)) {
    fail();
  }
  return { title: "GroupReplace", summary: { group } };
}
