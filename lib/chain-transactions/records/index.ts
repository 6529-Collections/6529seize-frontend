import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";

import { ASSETS_RECORDS } from "./assets";
import { IDENTITY_RECORDS } from "./identity";
import { MONEY_RECORDS } from "./money";
import { PTDH_RECORDS } from "./ptdh";
import type { OpWords } from "./types";
import { VALIDATORS_RECORDS } from "./validators";
import { WAVES_RECORDS } from "./waves";

/**
 * Every operation's record words, from each group's file. An operation is
 * defined in one file only: `recordClashes` names any defined twice, and a
 * test holds it empty.
 */

const FILES: readonly Readonly<Record<string, OpWords>>[] = [
  MONEY_RECORDS,
  IDENTITY_RECORDS,
  PTDH_RECORDS,
  WAVES_RECORDS,
  ASSETS_RECORDS,
  VALIDATORS_RECORDS,
];

const merged = (): {
  readonly words: Readonly<Record<string, OpWords>>;
  readonly clashes: readonly string[];
} => {
  const words: Record<string, OpWords> = {};
  const clashes: string[] = [];
  for (const file of FILES) {
    for (const [op, w] of Object.entries(file)) {
      if (Object.hasOwn(words, op)) {
        clashes.push(op);
      } else {
        words[op] = w;
      }
    }
  }
  return { words, clashes };
};

const MERGED = merged();

export const RECORD_WORDS: Readonly<Record<string, OpWords>> = MERGED.words;
export const recordClashes = (): readonly string[] => MERGED.clashes;

/** An operation's words; null for one no group describes yet. */
export const wordsFor = (op: string | null): OpWords | null =>
  op !== null && Object.hasOwn(RECORD_WORDS, op)
    ? (RECORD_WORDS[op] ?? null)
    : null;

/** An operation's phrase: `label`, `did`, `ask`, or a variant of those. */
export const recordKey = (op: string, part: string): MessageKey =>
  `transactions.records.${op}.${part}` as MessageKey;

/**
 * The chain's refusals with shared words, by the result's name: why a
 * transaction of any type failed in its block. A type's own words
 * (`refused`) come first.
 */
export const SHARED_REFUSALS: readonly string[] = [
  "IDENTITY_HELD",
  "WALLET_LOCKED",
  "SIGNER_THRESHOLD",
  "KEY_NOT_BOUND",
  "FEE_UNCOVERED",
  "INSUFFICIENT_BALANCE",
  "STALE_VERSION",
  "STALE_REFERENCE",
  "NOT_AUTHORIZED_FOR_OBJECT",
  "NOT_FOUND",
  "ALREADY_EXISTS",
  "PRINCIPAL_INACTIVE",
  "MERGED",
  "EXPIRED_AT_EXECUTION",
  "TARGET_INACTIVE",
  "ADDRESS_BOUND",
  "HANDLE_TAKEN",
  "HANDLE_RESERVED",
  "HANDLE_TOO_SHORT",
  "HANDLE_CLAIM_WAIT",
  "HANDLE_TDH_LOW",
  "REJOIN_WAIT",
  "IDENTITY_FULL",
  "LAST_WALLET",
  "NOT_IN_IDENTITY",
  "REMOVE_NOT_SELF",
  "POLICY_ON_MEMBER",
  "MERGE_OVER_CAP",
  "MERGE_RUNNING",
  "MERGE_NOT_ALL_SIGNED",
  "MERGE_TDH_LENT",
  "DELEGATION_ABSENT",
  "NOT_DELEGATOR",
  "NOT_MANAGER",
  "DELEGATION_TERM",
  "PRIMARY_NOT_BOUND",
  "SELF_RATING",
  "OVER_RATING_BUDGET",
  "CATEGORY_NOT_FOUND",
  "RATING_LIMIT",
  "REDUCTION_UNDER_WAY",
  "PTDH_CAP",
  "PTDH_GRANT_ABSENT",
  "PTDH_NOT_GRANTEE",
  "PTDH_OUT_OF_SCOPE",
  "PTDH_LAPSED",
  "PTDH_NOT_PARTY",
  "PTDH_END_DAY",
  "PTDH_SELF_GRANT",
  "PTDH_TOO_MANY",
  "PTDH_SCOPE_OVERLAP",
  "SESSION_KEY_LIMIT",
  "GRANT_LIMIT",
  "GRANT_NOT_LIVE",
  "SKIP_RANGE",
];

/** The chain's names for the codes a read may give without one. */
const NAMES_BY_CODE: Readonly<Record<string, string>> = {
  "0x0305": "FEE_UNCOVERED",
  "0x1001": "STALE_VERSION",
  "0x1007": "INSUFFICIENT_BALANCE",
  "0x2101": "ADDRESS_BOUND",
  "0x2103": "HANDLE_TAKEN",
  "0x2109": "IDENTITY_HELD",
  "0x0216": "WALLET_LOCKED",
  "0x0212": "SIGNER_THRESHOLD",
  "0x0205": "KEY_NOT_BOUND",
};

/**
 * Why the chain refused a transaction of `op` in its block, in words; null
 * where neither the type nor the shared words name its result.
 */
export function refusalKey(
  op: string | null,
  result: { readonly code?: unknown; readonly name?: unknown } | null
): MessageKey | null {
  if (result === null) {
    return null;
  }
  let code = "";
  if (typeof result.code === "number") {
    code = `0x${result.code.toString(16).padStart(4, "0")}`;
  } else if (typeof result.code === "string") {
    code = result.code.toLowerCase();
  }
  const name =
    typeof result.name === "string" && /^[A-Z0-9_]+$/.test(result.name)
      ? result.name
      : (NAMES_BY_CODE[code] ?? "");
  if (name === "") {
    return null;
  }
  const own = wordsFor(op)?.refused;
  if (op !== null && own?.includes(name) === true) {
    return recordKey(op, `refused.${name}`);
  }
  return SHARED_REFUSALS.includes(name)
    ? (`transactions.records.refused.${name}` as MessageKey)
    : null;
}
