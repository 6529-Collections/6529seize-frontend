import type { Hex } from "viem";
import type { ChainActor } from "@/lib/chain-identity/identityOps";
import { chainOperation, type ChainOperationRequest } from "./ops";

/**
 * Groups on the 6529 Network: GROUP_CREATE (0x0401) and GROUP_REPLACE
 * (0x0402), rule version 7 (P40 7.1 and 7.2). A group is a list of people,
 * or a set of limits on TDH, REP and NIC that a person must all meet, with
 * people added to or taken out of it by name. Phase 1 lists are inline:
 * at most 16 clauses, 16 people included and 16 excluded. The chain takes
 * either from a bound wallet only, as this site signs them. Field names
 * follow chain-tx `schema.rs`.
 */

/** The most clauses, included people or excluded people a group holds. */
export const MAX_GROUP_LIST = 16;

/**
 * A clause bound that limits nothing: the chain's maxVoteAbs (2^53 - 1),
 * which the waves import writes for an open end and 6529.io's mirror
 * reads as none.
 */
export const NO_BOUND = BigInt(Number.MAX_SAFE_INTEGER);

/** What a clause limits. LEVEL, XTDH and OWNS (4 to 6) are reserved. */
export enum GroupMetric {
  TDH = 1,
  REP = 2,
  NIC = 3,
}

/** LIST_ONLY: the included people alone. ALL_CLAUSES: every clause holds. */
export enum GroupPredicateMode {
  LIST_ONLY = 1,
  ALL_CLAUSES = 2,
}

/** A member by principal ID, or by wallet address. */
export enum GroupMemberKind {
  PRINCIPAL = 1,
  ADDRESS = 2,
}

export interface ChainGroupClause {
  readonly metric: GroupMetric;
  /** REP: a category ID, or zero for all categories. TDH and NIC: zero. */
  readonly category: Hex;
  /** REP: the rater whose REP counts, or zero for everyone's. Else zero. */
  readonly rater: Hex;
  /** Both inclusive. */
  readonly min: bigint;
  readonly max: bigint;
}

export interface ChainGroupMember {
  readonly kind: GroupMemberKind;
  /** A principal ID, or an address word: 12 zero bytes, then the address. */
  readonly value: Hex;
}

export interface ChainGroupDefinition {
  readonly predicateMode: GroupPredicateMode;
  readonly clauses: readonly ChainGroupClause[];
  readonly includes: readonly ChainGroupMember[];
  readonly excludes: readonly ChainGroupMember[];
  /** A docClass 6 commitment to the group's description, or none. */
  readonly defHash: Hex | null;
}

const WORD = /^0x[0-9a-f]{64}$/i;
const ZERO: Hex = `0x${"0".repeat(64)}`;
const ADDRESS_WORD = /^0x0{24}[0-9a-f]{40}$/i;
const INT64_MAX = (1n << 63n) - 1n;
const INT64_MIN = -(1n << 63n);
const UINT32_MAX = 0xffffffff;

const word = (value: Hex, field: string): Hex => {
  if (!WORD.test(value)) {
    throw new RangeError(`${field} is not a 32-byte word`);
  }
  return value.toLowerCase() as Hex;
};

const isZero = (value: Hex): boolean => value === ZERO;

const nonZeroWord = (value: Hex, field: string): Hex => {
  const checked = word(value, field);
  if (isZero(checked)) {
    throw new RangeError(`${field} is zero`);
  }
  return checked;
};

/** The address word of a wallet address: 12 zero bytes, then the address. */
export const addressWord = (address: Hex): Hex => {
  if (!/^0x[0-9a-f]{40}$/i.test(address)) {
    throw new RangeError("not a wallet address");
  }
  return `0x${"0".repeat(24)}${address.slice(2).toLowerCase()}` as Hex;
};

/** A CE int64: fixed-width big-endian two's complement, as hex. */
const int64Hex = (value: bigint): string =>
  BigInt.asUintN(64, value).toString(16).padStart(16, "0");

// The switches below keep a default that throws: an input built outside
// TypeScript can carry a kind, metric or mode the enums don't list.
const member = (input: ChainGroupMember, field: string) => {
  switch (input.kind) {
    case GroupMemberKind.PRINCIPAL:
      return { kind: input.kind, value: nonZeroWord(input.value, field) };
    case GroupMemberKind.ADDRESS: {
      const value = nonZeroWord(input.value, field);
      if (!ADDRESS_WORD.test(value)) {
        throw new RangeError(`${field} is not an address word`);
      }
      return { kind: input.kind, value };
    }
    default:
      throw new RangeError(`${field} has an unknown kind`);
  }
};

const clause = (input: ChainGroupClause, field: string) => {
  const category = word(input.category, `${field}.category`);
  const rater = word(input.rater, `${field}.rater`);
  switch (input.metric) {
    case GroupMetric.REP:
      if (!isZero(rater) && isZero(category)) {
        throw new RangeError(`${field} names a rater without a category`);
      }
      break;
    case GroupMetric.TDH:
    case GroupMetric.NIC:
      if (!isZero(category) || !isZero(rater)) {
        throw new RangeError(`${field} gives TDH or NIC a category or rater`);
      }
      break;
    default:
      throw new RangeError(`${field} has a metric the chain doesn't take yet`);
  }
  for (const [name, value] of [
    ["min", input.min],
    ["max", input.max],
  ] as const) {
    if (value < INT64_MIN || value > INT64_MAX) {
      throw new RangeError(`${field}.${name} is outside int64`);
    }
  }
  if (input.min > input.max) {
    throw new RangeError(`${field} has min above max`);
  }
  return {
    metric: input.metric,
    category,
    rater,
    min: input.min.toString(),
    max: input.max.toString(),
  };
};

/**
 * `items` as the body's set, strictly ascending by encoded bytes, which
 * `keyOf` spells as hex of one width. A CE set must be strictly ascending
 * (0x010C), and EIP-712 hashes an array in the order given, so the signed
 * order is the sorted one. Two equal items are refused.
 */
function ceSet<T>(
  items: readonly T[],
  keyOf: (item: T) => string,
  field: string
): T[] {
  if (items.length > MAX_GROUP_LIST) {
    throw new RangeError(
      `${field} holds ${items.length}; the most is ${MAX_GROUP_LIST}`
    );
  }
  const keyed = items
    .map((item) => ({ item, key: keyOf(item) }))
    .sort((a, b) => (a.key < b.key ? -1 : Number(a.key > b.key)));
  keyed.forEach((entry, index) => {
    if (index > 0 && entry.key === keyed[index - 1]?.key) {
      throw new RangeError(`${field} holds the same item twice`);
    }
  });
  return keyed.map((entry) => entry.item);
}

const memberKey = (m: { kind: number; value: Hex }): string =>
  m.kind.toString(16).padStart(2, "0") + m.value.slice(2);

const clauseKey = (c: {
  metric: number;
  category: Hex;
  rater: Hex;
  min: string;
  max: string;
}): string =>
  c.metric.toString(16).padStart(2, "0") +
  c.category.slice(2) +
  c.rater.slice(2) +
  int64Hex(BigInt(c.min)) +
  int64Hex(BigInt(c.max));

/** The definition fields both operations share, checked and in set order. */
function definitionBody(input: ChainGroupDefinition) {
  const clauses = ceSet(
    input.clauses.map((c, i) => clause(c, `clauses[${i}]`)),
    clauseKey,
    "clauses"
  );
  const includes = ceSet(
    input.includes.map((m, i) => member(m, `includes[${i}]`)),
    memberKey,
    "includes"
  );
  const excludes = ceSet(
    input.excludes.map((m, i) => member(m, `excludes[${i}]`)),
    memberKey,
    "excludes"
  );
  switch (input.predicateMode) {
    case GroupPredicateMode.LIST_ONLY:
      if (clauses.length > 0 || includes.length === 0) {
        throw new RangeError(
          "a list-only group names its people and has no clauses"
        );
      }
      break;
    case GroupPredicateMode.ALL_CLAUSES:
      break;
    default:
      throw new RangeError("predicateMode is unknown");
  }
  const included = new Set(includes.map(memberKey));
  if (excludes.some((m) => included.has(memberKey(m)))) {
    throw new RangeError("a member is both included and excluded");
  }
  return {
    defHash:
      input.defHash === null ? null : nonZeroWord(input.defHash, "defHash"),
    predicateMode: input.predicateMode,
    clauses,
    includes,
    excludes,
  };
}

/**
 * GROUP_CREATE: a new public group, controlled by the signer. The chain
 * names it `ObjectId(txId, 0, 0x0401)`.
 */
export const groupCreate = (
  principal: Hex,
  actor: ChainActor,
  definition: ChainGroupDefinition
): ChainOperationRequest =>
  chainOperation("GROUP_CREATE", "GroupCreate", principal, actor, {
    controller: null,
    visibility: 1,
    ...definitionBody(definition),
  });

/**
 * GROUP_REPLACE: a group's next definition, signed by its controller, at
 * the version read just before. Every wave that follows the group's
 * current version (a GroupRef with version 0) uses the new one from the
 * next transaction on. The controller stays.
 */
export const groupReplace = (
  principal: Hex,
  actor: ChainActor,
  input: {
    readonly groupId: Hex;
    readonly expectedVersion: number;
    readonly definition: ChainGroupDefinition;
  }
): ChainOperationRequest => {
  if (
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    input.expectedVersion > UINT32_MAX
  ) {
    throw new RangeError("expectedVersion is out of range");
  }
  return chainOperation("GROUP_REPLACE", "GroupReplace", principal, actor, {
    groupId: nonZeroWord(input.groupId, "groupId"),
    expectedVersion: input.expectedVersion,
    newController: null,
    ...definitionBody(input.definition),
  });
};
