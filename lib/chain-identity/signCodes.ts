import { ALL_USE_CASES } from "@/components/delegation/delegation-constants";
import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/chain-sign-check";
import { KeyType } from "@/lib/chain/codec/envelope";
import { ObjectKind } from "@/lib/chain/codec/ids";
import {
  GRANT_SCOPE_FLAG,
  OpType,
  PTDH_GRANTEE_KIND,
  RECIPIENT_KIND,
} from "@/lib/chain/codec/ops";
import { recordKey, wordsFor } from "@/lib/chain-transactions/records";
import { endsAt, isMs } from "@/lib/chain-transactions/records/format";

import { CANCEL_CONTROL, DELEGATION_SCOPE, RATING_MATTER } from "./identityOps";

/**
 * What the codes in a signed message mean, for the check before signing:
 * each from the definition the site's code already has for it (the codec's
 * names, the operations this site builds, the records' words). A code with
 * no meaning here shows as its value alone. Amounts and times read the
 * same way: a fee budget in $fake6529, a time as its date.
 */

/**
 * A value's meaning: words of this check or a record's, a shown name, an
 * exact amount of $fake6529 in base units, or a time in ms (shown as its
 * UTC date and time).
 */
export type Meaning =
  | { readonly key: MessageKey }
  | { readonly text: string }
  | { readonly fake6529: bigint }
  | { readonly ms: bigint };

type Words = (code: bigint) => readonly Meaning[];

/** What a value reads as, given the other values of its struct. */
type Reading = (
  value: unknown,
  within: Readonly<Record<string, unknown>>
) => readonly Meaning[];

const NONE: readonly Meaning[] = [];

/** One meaning for each code a definition names; none for any other code. */
function named<N extends string>(
  codes: Readonly<Record<N, number>>,
  words: Readonly<Partial<Record<N, MessageKey>>>
): Words {
  return (code) => {
    for (const [name, value] of Object.entries(codes) as [N, number][]) {
      const key = words[name];
      if (key !== undefined && BigInt(value) === code) {
        return [{ key }];
      }
    }
    return NONE;
  };
}

/** Each flag a code sets; none if it sets none, or any flag not named. */
function flags<N extends string>(
  bits: Readonly<Record<N, number>>,
  words: Readonly<Record<N, MessageKey>>
): Words {
  return (code) => {
    let rest = code;
    const parts: Meaning[] = [];
    for (const [name, bit] of Object.entries(bits) as [N, number][]) {
      if ((code & BigInt(bit)) !== 0n) {
        parts.push({ key: words[name] });
        rest &= ~BigInt(bit);
      }
    }
    return code > 0n && rest === 0n ? parts : NONE;
  };
}

/**
 * A kind of transaction by its record's name ("Rating"), for a type the
 * records have words for.
 */
const opLabel: Words = (code) => {
  const name = Object.entries(OpType).find(
    ([, value]) => BigInt(value) === code
  )?.[0];
  return name === undefined || wordsFor(name) === null
    ? NONE
    : [{ key: recordKey(name, "label") }];
};

/** An NFT delegation's use case by the name the delegation pages show. */
const useCase: Words = (code) => {
  const found = ALL_USE_CASES.find((item) => BigInt(item.use_case) === code);
  return found === undefined ? NONE : [{ text: found.display }];
};

const IDENTITY: MessageKey = "chainSignCheck.code.identity";
const WALLET: MessageKey = "chainSignCheck.code.wallet";
const WAVE: MessageKey = "chainSignCheck.code.wave";

/** sessionKeyGrant's budget kinds, as the records read them. */
const BUDGET_KIND = { REP: 1, NIC: 2, FEE: 4 } as const;

const ALL_TOKENS = named(
  // DELEGATION_SET and DELEGATION_REVOKE write 1 for every token and 0 for
  // one (identityOps `delegationKey`); the records show it as yes or no.
  { NO: 0, YES: 1 },
  { NO: "chainSignCheck.code.no", YES: "chainSignCheck.code.yes" }
);

/** By the struct the wallet shows a value in, and the value's field. */
const CODES: Readonly<Record<string, Words>> = {
  "RatingSetBody.matter": named(RATING_MATTER, {
    REP: "chainSignCheck.code.repRating",
    NIC: "chainSignCheck.code.nicRating",
  }),
  // The records' RATING_SET target kinds: 1 an identity (what ratingSet
  // writes), 2 a wave.
  "RatingSetBody.targetKind": named(
    { IDENTITY: 1, WAVE: 2 },
    { IDENTITY, WAVE }
  ),
  // The records' CAPABILITY_GRANT grantee kinds: 1 a key on an app or
  // device (what sessionKeyGrant writes), 2 an identity.
  "CapabilityGrantBody.granteeKind": named(
    { KEY: 1, IDENTITY: 2 },
    { KEY: "chainSignCheck.code.appOrDevice", IDENTITY }
  ),
  // A wallet signs with keyType 1 and this browser's key with keyType 2
  // (identityOps `ChainActor`); the codec's KeyType names the codes.
  "CapabilityGrantBody.granteeKeyType": named(KeyType, {
    SECP256K1: "chainSignCheck.code.walletKey",
    ED25519: "chainSignCheck.code.browserKey",
    CONTRACT_WALLET: "chainSignCheck.code.contractWallet",
  }),
  "CapabilityGrantBody.ops": opLabel,
  // sessionKeyGrant's ACCEPT_NONE: the grant holds at once.
  "CapabilityGrantBody.acceptMode": named(
    { NONE: 1 },
    { NONE: "chainSignCheck.code.noAcceptance" }
  ),
  "BudgetLimit.kind": named(BUDGET_KIND, {
    REP: "chainSignCheck.code.rep",
    NIC: "chainSignCheck.code.nic",
    FEE: "chainSignCheck.code.fees",
  }),
  "Scope.objectKind": named(ObjectKind, {
    PRINCIPAL: IDENTITY,
    ADDRESS: WALLET,
    CAPABILITY: "chainSignCheck.code.permission",
    GROUP: "chainSignCheck.code.group",
    WAVE,
    COMPETITION: "chainSignCheck.code.competition",
    ENTRY: "chainSignCheck.code.entry",
    DECISION: "chainSignCheck.code.decision",
    AWARD: "chainSignCheck.code.award",
    ASSET: "chainSignCheck.code.asset",
    SPONSOR_ALLOWANCE: "chainSignCheck.code.feeAllowance",
  }),
  "PolicyCancelBody.kind": named(
    { CANCEL_CONTROL },
    { CANCEL_CONTROL: "chainSignCheck.code.cancelChange" }
  ),
  "DelegationSetBody.useCase": useCase,
  "DelegationSetBody.allTokens": ALL_TOKENS,
  "DelegationRevokeBody.scope": named(DELEGATION_SCOPE, {
    IDENTITY: "chainSignCheck.code.wholeIdentity",
    WALLET: "chainSignCheck.code.oneWallet",
  }),
  "DelegationRevokeBody.useCase": useCase,
  "DelegationRevokeBody.allTokens": ALL_TOKENS,
  "BalanceTransferBody.recipientKind": named(RECIPIENT_KIND, {
    PRINCIPAL: IDENTITY,
    ADDRESS: WALLET,
  }),
  // The records' own words for what a proxy covers.
  "GrantScope.flags": flags(GRANT_SCOPE_FLAG, {
    UNLIMITED: recordKey("PTDH_GRANT", "covers.everything"),
    NIC: recordKey("PTDH_GRANT", "covers.nic"),
    REP: recordKey("PTDH_GRANT", "covers.repAll"),
    DECISIONS: recordKey("PTDH_GRANT", "covers.decisionsAll"),
    WAVE_REP: recordKey("PTDH_GRANT", "covers.waveRepAll"),
  }),
  "PtdhGrantee.kind": named(PTDH_GRANTEE_KIND, {
    IDENTITY,
    WALLET,
  }),
};

/**
 * RATING_SET's own bound on what a rater gives (identityOps' RATING_BUDGET,
 * 2^59). The records read a REP or NIC limit at it as no limit.
 */
const RATING_BOUND = 1n << 59n;

const ZERO_WORD = /^0x0{64}$/;
const NONE_WORD: readonly Meaning[] = [{ key: "chainSignCheck.code.none" }];

/** A time in ms as its date, where the records write it as one. */
const at = (ms: bigint): readonly Meaning[] => (isMs(ms) ? [{ ms }] : NONE);

const BUDGET_FEE = BigInt(BUDGET_KIND.FEE);
const RATED = new Set([BigInt(BUDGET_KIND.REP), BigInt(BUDGET_KIND.NIC)]);

/**
 * By struct and field, as CODES: values that read as an amount, a date or
 * a word, some by the other values in their struct.
 */
const READINGS: Readonly<Record<string, Reading>> = {
  // A fee budget is what the key may spend on fees, and fees are paid in
  // $fake6529: its exact amount. A REP or NIC budget at RATING_SET's own
  // bound limits nothing.
  "BudgetLimit.limit": (value, within) => {
    if (typeof value !== "bigint") {
      return NONE;
    }
    const kind = within["kind"];
    if (kind === BUDGET_FEE) {
      return [{ fake6529: value }];
    }
    return RATED.has(kind as bigint) && value >= RATING_BOUND
      ? [{ key: "chainSignCheck.code.noLimit" }]
      : NONE;
  },
  // sessionKeyGrant's REP and NIC budgets name no token: the zero word.
  "BudgetLimit.assetId": (value) =>
    typeof value === "string" && ZERO_WORD.test(value) ? NONE_WORD : NONE,
  // sessionKeyGrant sets no option.
  "CapabilityGrantBody.flags": (value) => (value === 0n ? NONE_WORD : NONE),
  // A grant's times are in ms; one that starts at 0 holds at once.
  "CapabilityGrantBody.notBefore": (value) => {
    if (typeof value !== "bigint") {
      return NONE;
    }
    return value === 0n ? [{ key: "chainSignCheck.code.atOnce" }] : at(value);
  },
  "CapabilityGrantBody.expiresAt": (value) =>
    typeof value === "bigint" ? at(value) : NONE,
  // A delegation's end is in seconds; 0, or the delegation contract's
  // "never", is no end (the records' `endsAt`).
  "DelegationSetBody.expiry": (value) => {
    if (typeof value !== "bigint") {
      return NONE;
    }
    return endsAt(value)
      ? [{ ms: value * 1000n }]
      : [{ key: "chainSignCheck.code.noEnd" }];
  },
};

/** The fields whose values this check gives meanings, as `Struct.field`. */
export const CODED_FIELDS: readonly string[] = [
  ...Object.keys(CODES),
  ...Object.keys(READINGS),
];

/**
 * What a value of `struct`'s `field` means, given the other values in
 * `within` (its struct): nothing for a field this check doesn't read, or a
 * value with no meaning here.
 */
export function codeMeaning(
  struct: string,
  field: string,
  value: unknown,
  within: Readonly<Record<string, unknown>> = {}
): readonly Meaning[] {
  const name = `${struct}.${field}`;
  if (Object.hasOwn(CODES, name)) {
    const words = CODES[name];
    return words !== undefined && typeof value === "bigint"
      ? words(value)
      : NONE;
  }
  const reading = Object.hasOwn(READINGS, name) ? READINGS[name] : undefined;
  return reading === undefined ? NONE : reading(value, within);
}
