import type { Hex } from "viem";
import type {
  ChainGroupRecord,
  ChainGroupRecordClause,
  ChainGroupRecordMember,
} from "./gateway";
import {
  addressWord,
  GroupMemberKind,
  GroupMetric,
  GroupPredicateMode,
  type ChainGroupClause,
  type ChainGroupDefinition,
  type ChainGroupMember,
} from "./groupOps";

/**
 * Whether a group's current definition on the 6529 Network already is
 * `form`, leaving out defHash. The description document's commitment is
 * fresh on every save (a new nonce and time), so the chain never refuses a
 * GROUP_REPLACE that changes nothing else: it signs a new version and
 * charges its fee. False whenever the gateway's answer can't be read
 * completely, so the change then goes ahead as before.
 */
export function sameGroupForm(
  current: ChainGroupRecord["definition"],
  form: ChainGroupDefinition
): boolean {
  const mode = modeOf(current.predicateMode);
  const clauses = keysOf(current.clauses, recordClauseKey);
  const includes = keysOf(current.includes, recordMemberKey);
  const excludes = keysOf(current.excludes, recordMemberKey);
  if (
    mode === null ||
    clauses === null ||
    includes === null ||
    excludes === null
  ) {
    return false;
  }
  return (
    mode === form.predicateMode &&
    same(clauses, form.clauses.map(clauseKey)) &&
    same(includes, form.includes.map(memberKey)) &&
    same(excludes, form.excludes.map(memberKey))
  );
}

const ZERO: Hex = `0x${"0".repeat(64)}`;
const WORD = /^0x[0-9a-f]{64}$/i;
const WALLET = /^0x[0-9a-f]{40}$/i;

const METRICS: Readonly<Record<string, GroupMetric>> = {
  tdh: GroupMetric.TDH,
  rep: GroupMetric.REP,
  nic: GroupMetric.NIC,
};

const byKey = (x: string, y: string): number => x.localeCompare(y);

const same = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length &&
  [...a].sort(byKey).join("\n") === [...b].sort(byKey).join("\n");

// The gateway's answer is read without a schema: a list may be missing, or
// not a list at all.
const isList = <T>(items: readonly T[] | undefined): items is readonly T[] =>
  Array.isArray(items);

function keysOf<T>(
  items: readonly T[] | undefined,
  keyOf: (item: T) => string | null
): string[] | null {
  if (!isList(items)) return null;
  const keys: string[] = [];
  for (const item of items) {
    const key = keyOf(item);
    if (key === null) return null;
    keys.push(key);
  }
  return keys;
}

function modeOf(mode: string | number | undefined): GroupPredicateMode | null {
  const name = typeof mode === "string" ? mode.toUpperCase() : mode;
  if (name === GroupPredicateMode.LIST_ONLY || name === "LIST_ONLY") {
    return GroupPredicateMode.LIST_ONLY;
  }
  if (name === GroupPredicateMode.ALL_CLAUSES || name === "ALL_CLAUSES") {
    return GroupPredicateMode.ALL_CLAUSES;
  }
  return null;
}

function bigOf(value: unknown): bigint | null {
  if (typeof value === "number" && Number.isSafeInteger(value)) {
    return BigInt(value);
  }
  if (typeof value === "string" && /^-?\d+$/.test(value)) {
    return BigInt(value);
  }
  return null;
}

/** A 32-byte word in lower case, ZERO for none, or null if unreadable. */
function wordOf(value: unknown): Hex | null {
  if (value === null || value === undefined) return ZERO;
  return typeof value === "string" && WORD.test(value)
    ? (value.toLowerCase() as Hex)
    : null;
}

const clauseKey = (c: ChainGroupClause): string =>
  [c.metric, c.category.toLowerCase(), c.rater.toLowerCase(), c.min, c.max]
    .map(String)
    .join("|");

const memberKey = (m: ChainGroupMember): string =>
  `${m.kind}|${m.value.toLowerCase()}`;

function recordClauseKey(c: ChainGroupRecordClause): string | null {
  const metric =
    typeof c.metric === "string" ? METRICS[c.metric.toLowerCase()] : undefined;
  const category = wordOf(
    typeof c.category === "object" && c.category !== null
      ? c.category.id
      : c.category
  );
  const rater = wordOf(c.rater);
  const min = bigOf(c.min);
  const max = bigOf(c.max);
  if (
    metric === undefined ||
    category === null ||
    rater === null ||
    min === null ||
    max === null
  ) {
    return null;
  }
  return [metric, category, rater, min, max].map(String).join("|");
}

function recordMemberKey(m: ChainGroupRecordMember): string | null {
  const kind = String(m.kind).toLowerCase();
  if (typeof m.value !== "string") return null;
  if (
    (kind === "principal" || kind === String(GroupMemberKind.PRINCIPAL)) &&
    WORD.test(m.value)
  ) {
    return `${GroupMemberKind.PRINCIPAL}|${m.value.toLowerCase()}`;
  }
  if (kind === "address" || kind === String(GroupMemberKind.ADDRESS)) {
    if (WALLET.test(m.value)) {
      return `${GroupMemberKind.ADDRESS}|${addressWord(m.value as Hex)}`;
    }
    if (WORD.test(m.value)) {
      return `${GroupMemberKind.ADDRESS}|${m.value.toLowerCase()}`;
    }
  }
  return null;
}
