/**
 * P40 schema rules for the seven bodies in `ops.ts`, with DECISION_CREATE
 * as P61 1.16 has it (its config rules 1 to 25, rule version 7),
 * PTDH_GRANT's and PTDH_REVOKE's step 6 as chain-tx `ptdh_ops.rs` has it,
 * and BALANCE_TRANSFER's and PENDING_CLAIM's as chain-tx `ops.rs` has it.
 *
 * Schema rules read only the bytes, the envelope and the signed rule
 * version's Params; a failure is inadmissible and free (P40 §1.3). A client
 * checks them before asking a wallet to sign, so a user never signs a
 * transaction every node refuses. Handler checks, which read state, are
 * not here.
 *
 * Sources: P40 §5.1-§5.3 and §5.7, and the field tables of §6.1, §6.6,
 * §7.5, §8.4, §8.6, §8.7 and §9.1. Codes: 0x0109 bounds, 0x010A undefined
 * or reserved enumeration values, 0x010B text, 0x010D cross-field rules,
 * 0x0111 CIDs (P40 §4.2). Where a table names no code, the closest of
 * those is used and noted.
 */
import type { Hex } from "viem";

import { hexBytes, isZeroValue } from "./ce";
import { ChainCodecError, ChainResultCode, resultDetail } from "./errors";
import { derivedId, ObjectKind, publicKeyId, repCategoryId } from "./ids";
import {
  DISCUSS_PSEUDO_OP,
  GRANT_SCOPE_FLAG,
  OpType,
  PTDH_GRANTEE_KIND,
  RECIPIENT_KIND,
  type BalanceTransferBody,
  type BudgetLimit,
  type CapabilityGrantBody,
  type DecisionConfig,
  type DecisionCreateBody,
  type GrantScope,
  type GroupRef,
  type IdentityCreateBody,
  type OperationSchema,
  type PendingClaimBody,
  type PtdhGrantBody,
  type PtdhRevokeBody,
  type RatingSetBody,
  type Scope,
  type SubmissionCreateBody,
  type SubmissionEditBody,
  type VoteSetBody,
  type WaveCreateBody,
} from "./ops";
import { bytes16, bytes32 } from "./schema";

/**
 * The Params these rules read. MAX_VOTE_ABS and MAX_SESSION_LIFETIME_MS are
 * P40 §5.7's; the decision keys are rule version 7's entry values (P61 1.16:
 * maxEntriesPerAuthor, minGapMs, maxGapMs, maxTimeLockMs), which a later rule
 * set may change. MAX_WINNERS is 1.16's constant.
 */
export const PHASE1_PARAMS = {
  MAX_VOTE_ABS: 2n ** 53n - 1n,
  MAX_SESSION_LIFETIME_MS: 365n * 86_400_000n,
  MIN_GAP_MS: 3_600_000n,
  MAX_GAP_MS: 6_307_200_000_000n,
  MAX_TIME_LOCK_MS: 2_592_000_000n,
  MAX_ENTRIES_PER_AUTHOR: 255,
  MAX_WINNERS: 16,
} as const;

/**
 * The proxy TDH Params step 6 reads, at the values rule version 10's entry
 * sets (chain-tx `ptdh.rs`: maxGranteesPerTx, maxScopeItems,
 * maxRevokesPerTx and minGrantAmount). A later rule set may change them.
 */
export const PTDH_PARAMS = {
  MAX_GRANTEES_PER_TX: 20,
  MAX_SCOPE_ITEMS: 8,
  MAX_REVOKES_PER_TX: 16,
  MIN_GRANT_AMOUNT: 1n,
} as const;

/**
 * BALANCE_TRANSFER's Params step 6 reads: maxAmount, which every rule set
 * so far sets to SUPPLY_CAP, 21 billion whole units (chain-tx `rules.rs`).
 */
export const TRANSFER_PARAMS = {
  MAX_AMOUNT: 21_000_000_000n * 10n ** 18n,
} as const;

/** P31 0x0902 as P40 §3.5 states it: $6529 is `DerivedId(0, 0, 0x0902)`. */
export const ASSET_6529_ID: Hex = derivedId(`0x${"00".repeat(32)}`, 0n, ObjectKind.ASSET);

export interface BodyRuleContext {
  /** The envelope principal p. */
  readonly principal: Hex;
  /** The envelope's notBefore, for grants whose own notBefore is 0. */
  readonly headerNotBefore: bigint;
}

type Check = () => ChainCodecError | null;

const ENVELOPE_OPS: ReadonlySet<number> = new Set(
  Object.values(OpType).filter(
    (code) =>
      code !== OpType.VALIDATOR_ENROLL &&
      code !== OpType.VALIDATOR_CONFIGURE &&
      code !== OpType.VALIDATOR_EXIT
  )
);

const OBJECT_KINDS: ReadonlySet<number> = new Set(Object.values(ObjectKind));

function firstFailure(checks: readonly Check[]): ChainCodecError | null {
  for (const check of checks) {
    const problem = check();
    if (problem !== null) {
      return problem;
    }
  }
  return null;
}

function failure(code: number, reason: string, field: number, item = 0): ChainCodecError {
  return new ChainCodecError(code, reason, ["body"], resultDetail(field, item));
}

const isZero32 = (value: Hex): boolean => isZeroValue(bytes32, value);
const absBig = (value: bigint): bigint => (value < 0n ? -value : value);

/** P40 §5.3: 3-15 bytes of `[a-z0-9_]`, already lowercased. */
export function isHandle(value: string): boolean {
  return /^[a-z0-9_]{3,15}$/.test(value);
}

function isCategoryChar(char: string): boolean {
  return /^[A-Za-z0-9&'.\-_,!?()]$/.test(char);
}

/**
 * A REP category name as the 6529 Network takes it: 1-100 bytes of ASCII
 * letters, digits, space and `& ' . - _ , ! ? ( )`, starting with a letter
 * or digit, with no trailing space. Spaces may repeat.
 */
export function isRepCategoryName(value: string): boolean {
  if (value.length < 1 || value.length > 100 || !/^[A-Za-z0-9]/.test(value)) {
    return false;
  }
  if (value.endsWith(" ")) {
    return false;
  }
  return [...value].every((char) => char === " " || isCategoryChar(char));
}

/**
 * P40 §5.2: a binary CIDv1, a one- or two-byte codec varint, then the
 * sha2-256 multihash 0x12 0x20 and its 32 bytes (36 or 37 bytes in all).
 */
export function isPhase1Cid(value: Hex): boolean {
  const raw = hexBytes(value);
  if ((raw.length !== 36 && raw.length !== 37) || raw[0] !== 0x01) {
    return false;
  }
  if (raw.at(-34) !== 0x12 || raw.at(-33) !== 0x20) {
    return false;
  }
  const first = raw[1] ?? 0;
  if (raw.length === 36) {
    return (first & 0x80) === 0;
  }
  // A minimal varint: its last byte is never zero (chain-tx ids::is_cid).
  const last = raw[2] ?? 0;
  return (first & 0x80) !== 0 && (last & 0x80) === 0 && last !== 0;
}

function cidCheck(value: Hex, field: number, required: boolean): Check {
  return () => {
    if (value === "0x") {
      return required ? failure(ChainResultCode.BAD_CID, "a CID is required", field) : null;
    }
    return isPhase1Cid(value) ? null : failure(ChainResultCode.BAD_CID, "not a Phase 1 CID", field);
  };
}

function groupRefCheck(ref: GroupRef, field: number): Check {
  return () =>
    isZero32(ref.groupId) && ref.version !== 0
      ? failure(ChainResultCode.FIELD_RULE, "no group means version 0", field)
      : null;
}

function atLeastOne(value: number, field: number): Check {
  return () =>
    value >= 1 ? null : failure(ChainResultCode.FIELD_BOUND, "must be at least 1", field);
}

function voteAbs(value: bigint, field: number, item = 0): Check {
  return () =>
    absBig(value) <= PHASE1_PARAMS.MAX_VOTE_ABS
      ? null
      : failure(ChainResultCode.FIELD_BOUND, "above MAX_VOTE_ABS", field, item);
}

function oneOf(value: number, allowed: readonly number[], field: number, item = 0): Check {
  return () =>
    allowed.includes(value)
      ? null
      : failure(ChainResultCode.BAD_ENUM, "undefined or reserved value", field, item);
}

// ------------------------------------------------------------ §6.1

function identityCreateRules(body: IdentityCreateBody): ChainCodecError | null {
  return firstFailure([
    () =>
      body.handle !== "" && !isHandle(body.handle)
        ? failure(ChainResultCode.BAD_TEXT, "handle alphabet", 2)
        : null,
    () =>
      !isZeroValue(bytes16, body.legacyId) && body.handle !== ""
        ? failure(ChainResultCode.FIELD_RULE, "adoption claims the reserved handle", 2)
        : null,
    cidCheck(body.profileDocCid, 3, false),
  ]);
}

// ------------------------------------------------------------ §6.6

const KEY_GRANTEE = 1;
const PRINCIPAL_GRANTEE = 2;
const PROXY_USE_FLAG = 1;
// PTDH_GRANT is wallet-only from rule version 10 (chain-tx `ptdh.rs`): a
// session key's grant may list PTDH_REVOKE, never PTDH_GRANT.
const FORBIDDEN_GRANT_OPS: ReadonlySet<number> = new Set([
  OpType.IDENTITY_CREATE,
  OpType.ACCOUNT_CONTROL_CHANGE,
  OpType.CAPABILITY_GRANT,
  OpType.NONCE_SKIP,
  OpType.PTDH_GRANT,
]);

function granteeKeyChecks(body: CapabilityGrantBody, ctx: BodyRuleContext): Check[] {
  const isKey = body.granteeKind === KEY_GRANTEE;
  return [
    oneOf(body.granteeKind, [KEY_GRANTEE, PRINCIPAL_GRANTEE], 1),
    () =>
      !isKey && body.grantee.toLowerCase() === ctx.principal.toLowerCase()
        ? failure(ChainResultCode.FIELD_RULE, "a proxy grant names another principal", 2)
        : null,
    isKey ? oneOf(body.granteeKeyType, [1, 2], 3) : oneOf(body.granteeKeyType, [0], 3),
    () => granteePublicKeyRule(body),
  ];
}

function granteePublicKeyRule(body: CapabilityGrantBody): ChainCodecError | null {
  const keyBytes = (body.granteePublicKey.length - 2) / 2;
  if (body.granteeKind !== KEY_GRANTEE || body.granteeKeyType === 1) {
    const addressOk =
      body.granteeKind !== KEY_GRANTEE || /^0x0{24}[0-9a-f]{40}$/i.test(body.grantee);
    return keyBytes === 0 && addressOk
      ? null
      : failure(ChainResultCode.FIELD_RULE, "no public key; a key grantee is an address word", 4);
  }
  if (keyBytes !== 32) {
    return failure(ChainResultCode.FIELD_RULE, "an Ed25519 key is 32 bytes", 4);
  }
  return publicKeyId(2, body.granteePublicKey) === body.grantee.toLowerCase()
    ? null
    : failure(ChainResultCode.FIELD_RULE, "grantee must be the key's keyId", 2);
}

function grantOpsChecks(body: CapabilityGrantBody): Check[] {
  const hasAssetBudget = body.budgets.some((b) => b.kind === 3);
  return [
    () =>
      body.ops.length >= 1 ? null : failure(ChainResultCode.FIELD_BOUND, "at least one op", 5),
    ...body.ops.map((op, index): Check => () => {
      if (op === DISCUSS_PSEUDO_OP) {
        return body.granteeKind === KEY_GRANTEE
          ? null
          : failure(ChainResultCode.FIELD_RULE, "DISCUSS is for KEY grants", 5, index + 1);
      }
      if (!ENVELOPE_OPS.has(op)) {
        return failure(ChainResultCode.BAD_ENUM, "not an envelope operation", 5, index + 1);
      }
      if (FORBIDDEN_GRANT_OPS.has(op)) {
        return failure(ChainResultCode.FIELD_RULE, "wallet-only operation", 5, index + 1);
      }
      return op === OpType.BALANCE_TRANSFER && !hasAssetBudget
        ? failure(ChainResultCode.FIELD_RULE, "BALANCE_TRANSFER needs an ASSET budget", 5, index + 1)
        : null;
    }),
  ];
}

function scopeCheck(scope: Scope, index: number): Check {
  return () => {
    if (!OBJECT_KINDS.has(scope.objectKind)) {
      return failure(ChainResultCode.BAD_ENUM, "unknown object kind", 7, index + 1);
    }
    return isZero32(scope.objectId)
      ? failure(ChainResultCode.FIELD_RULE, "scope objectId is non-zero", 7, index + 1)
      : null;
  };
}

function budgetAssetOk(budget: BudgetLimit): boolean {
  const asset = budget.assetId.toLowerCase();
  if (budget.kind === 1 || budget.kind === 2) {
    return isZero32(budget.assetId);
  }
  if (budget.kind === 3) {
    return asset === ASSET_6529_ID;
  }
  return isZero32(budget.assetId) || asset === ASSET_6529_ID;
}

function budgetChecks(budgets: readonly BudgetLimit[]): Check[] {
  return budgets.map((budget, index): Check => () => {
    // FEE_CYCLE (kind 5) is reserved until a rule version enables it.
    if (budget.kind < 1 || budget.kind > 4) {
      return failure(ChainResultCode.BAD_ENUM, "budget kind 1-4", 8, index + 1);
    }
    if (budget.limit <= 0n || !budgetAssetOk(budget)) {
      return failure(ChainResultCode.FIELD_RULE, "budget asset or limit", 8, index + 1);
    }
    const duplicate = budgets.some(
      (other, j) =>
        j !== index &&
        other.kind === budget.kind &&
        other.assetId.toLowerCase() === budget.assetId.toLowerCase()
    );
    return duplicate
      ? failure(ChainResultCode.FIELD_RULE, "(kind, assetId) must be unique", 8, index + 1)
      : null;
  });
}

function grantWindowChecks(body: CapabilityGrantBody, ctx: BodyRuleContext): Check[] {
  const isKey = body.granteeKind === KEY_GRANTEE;
  const start = body.notBefore === 0n ? ctx.headerNotBefore : body.notBefore;
  return [
    () =>
      // Bits 1-2 wait on WM1 (keyType-6 grantees); other bits are zero.
      (body.flags & ~PROXY_USE_FLAG) !== 0 || (!isKey && body.flags !== 0)
        ? failure(ChainResultCode.BAD_ENUM, "undefined or reserved flag", 6)
        : null,
    () =>
      body.expiresAt > body.notBefore
        ? null
        : failure(ChainResultCode.FIELD_RULE, "expiresAt after notBefore", 10),
    () =>
      isKey && body.expiresAt - start > PHASE1_PARAMS.MAX_SESSION_LIFETIME_MS
        ? failure(ChainResultCode.FIELD_BOUND, "above MAX_SESSION_LIFETIME", 10)
        : null,
    oneOf(body.acceptMode, isKey ? [1] : [1, 2], 11),
  ];
}

function capabilityGrantRules(
  body: CapabilityGrantBody,
  ctx: BodyRuleContext
): ChainCodecError | null {
  return firstFailure([
    ...granteeKeyChecks(body, ctx),
    ...grantOpsChecks(body),
    // The index is deliberate: it becomes the detail's 1-based item.
    ...body.scopes.map((scope, index) => scopeCheck(scope, index)),
    ...budgetChecks(body.budgets),
    ...grantWindowChecks(body, ctx),
  ]);
}

// ------------------------------------------------------------ §7.5, §8.4, §8.6

function waveCreateRules(body: WaveCreateBody): ChainCodecError | null {
  return firstFailure([
    oneOf(body.waveType, [1], 1),
    groupRefCheck(body.readGroup, 3),
    groupRefCheck(body.postGroup, 4),
    groupRefCheck(body.adminGroup, 5),
    cidCheck(body.metadataCid, 6, false),
  ]);
}

function submissionCreateRules(body: SubmissionCreateBody): ChainCodecError | null {
  return firstFailure([
    atLeastOne(body.expectedConfigVersion, 2),
    () =>
      isZero32(body.manifestHash)
        ? failure(ChainResultCode.FIELD_RULE, "manifestHash is a non-zero commitment", 3)
        : null,
    cidCheck(body.contentCid, 4, true),
  ]);
}

/**
 * P61 "Submission edits: rule version 17", step 6 in field order: entryId
 * non-zero, expectedVersion at least 1, manifestHash non-zero, contentCid
 * a CID.
 */
function submissionEditRules(body: SubmissionEditBody): ChainCodecError | null {
  return firstFailure([
    () =>
      isZero32(body.entryId)
        ? failure(ChainResultCode.FIELD_RULE, "entryId names an entry", 1)
        : null,
    atLeastOne(body.expectedVersion, 2),
    () =>
      isZero32(body.manifestHash)
        ? failure(ChainResultCode.FIELD_RULE, "manifestHash is a non-zero commitment", 3)
        : null,
    cidCheck(body.contentCid, 4, true),
  ]);
}

function voteSetRules(body: VoteSetBody): ChainCodecError | null {
  return firstFailure([
    atLeastOne(body.expectedConfigVersion, 2),
    voteAbs(body.amount, 4),
    oneOf(body.budgetScope, [1, 2], 6),
  ]);
}

// ------------------------------------------------------------ §8.7

const CONFIG_FIELD = 6;

function configFailure(code: number, reason: string, configField: number): ChainCodecError {
  return failure(code, reason, CONFIG_FIELD, configField);
}

function periodCheck(start: bigint, end: bigint, configField: number): Check {
  return () =>
    end !== 0n && end < start
      ? configFailure(ChainResultCode.FIELD_RULE, "end 0 or at least start", configField)
      : null;
}

const DECISION_RANK = 1;
const DECISION_APPROVE = 2;
const CREDIT_TDH = 1;
const CREDIT_REP = 4;
const BALLOTS_PUBLIC = 1;
const ALL32: Hex = `0x${"ff".repeat(32)}`;

function configCreditChecks(c: DecisionConfig): Check[] {
  const isRep = c.creditSource === CREDIT_REP;
  return [
    oneOf(c.kind, [DECISION_RANK, DECISION_APPROVE], CONFIG_FIELD, 1),
    oneOf(c.creditSource, [CREDIT_TDH, CREDIT_REP], CONFIG_FIELD, 2),
    () => {
      const none = isZero32(c.creditParam);
      if (isRep && (none || c.creditParam.toLowerCase() === ALL32)) {
        return configFailure(ChainResultCode.FIELD_RULE, "REP credits one category", 3);
      }
      return !isRep && !none
        ? configFailure(ChainResultCode.FIELD_RULE, "TDH has no category", 3)
        : null;
    },
    () =>
      !isRep && !isZero32(c.creditor)
        ? configFailure(ChainResultCode.FIELD_RULE, "creditor is REP only", 4)
        : null,
    oneOf(c.creditScope, [1, 2], CONFIG_FIELD, 5),
    oneOf(c.creditMode, [1], CONFIG_FIELD, 6),
  ];
}

function configVoteChecks(c: DecisionConfig): Check[] {
  const max = PHASE1_PARAMS.MAX_VOTE_ABS;
  return [
    () =>
      c.minVote < -max || c.minVote > 0n
        ? configFailure(ChainResultCode.FIELD_BOUND, "-MAX_VOTE_ABS <= minVote <= 0", 7)
        : null,
    () =>
      c.maxVote <= 0n || c.maxVote > max
        ? configFailure(ChainResultCode.FIELD_BOUND, "0 < maxVote <= MAX_VOTE_ABS", 8)
        : null,
    () =>
      c.perEntryCap > max
        ? configFailure(ChainResultCode.FIELD_BOUND, "perEntryCap <= MAX_VOTE_ABS", 9)
        : null,
  ];
}

function configScheduleChecks(c: DecisionConfig): Check[] {
  const { MIN_GAP_MS, MAX_GAP_MS, MAX_TIME_LOCK_MS, MAX_ENTRIES_PER_AUTHOR, MAX_WINNERS } =
    PHASE1_PARAMS;
  return [
    periodCheck(c.participationStart, c.participationEnd, 11),
    periodCheck(c.votingStart, c.votingEnd, 13),
    () =>
      c.firstResult === 0n && (c.gaps.length > 0 || c.rolling || c.scheduleEnd !== 0n)
        ? configFailure(ChainResultCode.FIELD_RULE, "no result time: no gaps or end", 14)
        : null,
    () =>
      c.gaps.some((gap) => gap < MIN_GAP_MS || gap > MAX_GAP_MS)
        ? configFailure(ChainResultCode.FIELD_BOUND, "each gap within MIN_GAP..MAX_GAP", 15)
        : null,
    () =>
      c.rolling && c.gaps.length === 0
        ? configFailure(ChainResultCode.FIELD_RULE, "a rolling series needs a gap", 15)
        : null,
    () =>
      c.scheduleEnd !== 0n && c.scheduleEnd <= c.firstResult
        ? configFailure(ChainResultCode.FIELD_RULE, "scheduleEnd after firstResult", 17)
        : null,
    () =>
      c.timeLock > MAX_TIME_LOCK_MS
        ? configFailure(ChainResultCode.FIELD_BOUND, "timeLock above MAX_TIME_LOCK", 18)
        : null,
    () =>
      c.winnersPerResult < 1 || c.winnersPerResult > MAX_WINNERS
        ? configFailure(ChainResultCode.FIELD_BOUND, "1 to 16 winners a result", 19)
        : null,
    () =>
      c.maxEntriesPerAuthor < 1 || c.maxEntriesPerAuthor > MAX_ENTRIES_PER_AUTHOR
        ? configFailure(ChainResultCode.FIELD_BOUND, "maxEntriesPerAuthor bound", 20)
        : null,
  ];
}

/** P61 1.16's fields 22 to 25, and what APPROVE takes in rule version 7. */
function configDecisionChecks(c: DecisionConfig): Check[] {
  const approve = c.kind === DECISION_APPROVE;
  const approveFields: readonly (readonly [number, boolean])[] = [
    [14, c.firstResult === 0n],
    [18, c.timeLock === 0n],
    [19, c.winnersPerResult === 1],
  ];
  return [
    oneOf(c.ballots, [BALLOTS_PUBLIC], CONFIG_FIELD, 22),
    () =>
      (approve && c.threshold < 1n) || (!approve && c.threshold !== 0n)
        ? configFailure(ChainResultCode.FIELD_RULE, "threshold: APPROVE at least 1, RANK 0", 23)
        : null,
    () => (c.holdMs === 0n ? null : configFailure(ChainResultCode.FIELD_RULE, "holdMs is 0", 24)),
    () =>
      !approve && c.maxWinners !== 0
        ? configFailure(ChainResultCode.FIELD_RULE, "maxWinners is APPROVE only", 25)
        : null,
    () => {
      const unmet = approve ? approveFields.find(([, ok]) => !ok) : undefined;
      return unmet === undefined
        ? null
        : configFailure(ChainResultCode.FIELD_RULE, "APPROVE: no result, lock, 1 winner", unmet[0]);
    },
  ];
}

function decisionCreateRules(body: DecisionCreateBody): ChainCodecError | null {
  return firstFailure([
    () =>
      isZero32(body.waveId) ? failure(ChainResultCode.FIELD_RULE, "waveId non-zero", 1) : null,
    atLeastOne(body.expectedVersion, 2),
    groupRefCheck(body.submitGroup, 3),
    groupRefCheck(body.voteGroup, 4),
    cidCheck(body.metadataCid, 5, false),
    ...configCreditChecks(body.decision),
    ...configVoteChecks(body.decision),
    ...configScheduleChecks(body.decision),
    ...configDecisionChecks(body.decision),
  ]);
}

// ------------------------------------------------------------ §9.1

function ratingCategoryRule(body: RatingSetBody): ChainCodecError | null {
  if (body.matter === 2) {
    return isZero32(body.category) && body.categoryName === ""
      ? null
      : failure(ChainResultCode.FIELD_RULE, "NIC has no category", 4);
  }
  if (isZero32(body.category)) {
    return failure(ChainResultCode.FIELD_RULE, "REP names a categoryId", 4);
  }
  if (body.categoryName === "") {
    return null;
  }
  if (!isRepCategoryName(body.categoryName)) {
    return failure(ChainResultCode.BAD_TEXT, "category name alphabet", 5);
  }
  return repCategoryId(body.categoryName) === body.category.toLowerCase()
    ? null
    : failure(ChainResultCode.FIELD_RULE, "categoryName must hash to category", 5);
}

function ratingSetRules(body: RatingSetBody, ctx: BodyRuleContext): ChainCodecError | null {
  return firstFailure([
    oneOf(body.matter, [1, 2], 1),
    oneOf(body.targetKind, [1, 2], 2),
    () =>
      body.targetKind === 2 && body.matter !== 1
        ? failure(ChainResultCode.FIELD_RULE, "WAVE targets take REP only", 2)
        : null,
    () =>
      isZero32(body.target) ||
      (body.targetKind === 1 && body.target.toLowerCase() === ctx.principal.toLowerCase())
        ? failure(ChainResultCode.FIELD_RULE, "target is non-zero and not p", 3)
        : null,
    () => ratingCategoryRule(body),
    voteAbs(body.value, 6),
  ]);
}

// ------------------------------------------------------- P65 proxy TDH

const ADDRESS_WORD = /^0x0{24}[0-9a-f]{40}$/i;
const SCOPE_RESERVED_BITS = 0xe0;

/** Whether `id` is above `previous` as bytes32 words (both 32-byte hex). */
const above = (id: Hex, previous: Hex): boolean => id.toLowerCase() > previous.toLowerCase();

/**
 * A grant's scope (chain-tx `ptdh_ops.rs` check_scope), its checks in order:
 * a reserved flag bit (0x010A); UNLIMITED with anything else, or a flag with
 * the list it covers (0x010D); an empty scope (0x010D); more than
 * maxScopeItems items (0x0109, the first item past it); then each item in
 * one count across the four lists: a zero id, a category of all ones, or an
 * id not above the one before it in its list (0x010D, that item).
 */
function grantScopeRules(scope: GrantScope, field: number): ChainCodecError | null {
  const lists = [scope.categories, scope.repWaves, scope.waves, scope.decisions];
  const count = lists.reduce((sum, ids) => sum + ids.length, 0);
  const flagsProblem = scopeFlagsRules(scope, count, field);
  if (flagsProblem !== null) {
    return flagsProblem;
  }
  const most = PTDH_PARAMS.MAX_SCOPE_ITEMS;
  if (count > most) {
    return failure(ChainResultCode.FIELD_BOUND, "above maxScopeItems", field, most + 1);
  }
  return scopeItemRules(lists, field);
}

/**
 * A scope's flags against its lists, `count` items in all: a reserved bit
 * (0x010A); UNLIMITED with anything else, a flag with the list it covers,
 * or nothing at all (0x010D).
 */
function scopeFlagsRules(scope: GrantScope, count: number, field: number): ChainCodecError | null {
  const { flags } = scope;
  const has = (bit: number) => (flags & bit) !== 0;
  if ((flags & SCOPE_RESERVED_BITS) !== 0) {
    return failure(ChainResultCode.BAD_ENUM, "reserved scope flag", field);
  }
  const overlap =
    (has(GRANT_SCOPE_FLAG.UNLIMITED) && (flags !== GRANT_SCOPE_FLAG.UNLIMITED || count > 0)) ||
    (has(GRANT_SCOPE_FLAG.REP) && scope.categories.length > 0) ||
    (has(GRANT_SCOPE_FLAG.WAVE_REP) && scope.repWaves.length > 0) ||
    (has(GRANT_SCOPE_FLAG.DECISIONS) && (scope.waves.length > 0 || scope.decisions.length > 0));
  if (overlap || (flags === 0 && count === 0)) {
    return failure(ChainResultCode.FIELD_RULE, "scope flags and lists", field);
  }
  return null;
}

/**
 * Each item of a scope's four lists, in one count from 1: a zero id, a
 * category of all ones, or an id not above the one before it in its list
 * (0x010D, that item).
 */
function scopeItemRules(lists: readonly GrantScope["categories"][], field: number): ChainCodecError | null {
  let item = 0;
  for (const [index, ids] of lists.entries()) {
    for (const [k, id] of ids.entries()) {
      item += 1;
      const previous = k > 0 ? ids[k - 1] : undefined;
      const allCategories = index === 0 && id.toLowerCase() === ALL32;
      if (isZero32(id) || allCategories || (previous !== undefined && !above(id, previous))) {
        return failure(
          ChainResultCode.FIELD_RULE,
          "scope item zero, all or out of order",
          field,
          item
        );
      }
    }
  }
  return null;
}

/**
 * PTDH_GRANT's step 6 (chain-tx `ptdh_ops.rs` check_grant), in field order.
 * Field 2, endDay, has none here: the handler checks it against the day.
 * Field 3: 1 to maxGranteesPerTx grantees (0x0109, item 0), then each in
 * order: kind 1 or 2 (0x010A), a non-zero id that is an address word for
 * a wallet, and no repeat of an earlier grantee (0x010D, the later item).
 * Field 4: one amount, or one per grantee (0x010D), each at least
 * minGrantAmount (0x0109, its item).
 */
function ptdhGrantRules(body: PtdhGrantBody): ChainCodecError | null {
  const scopeProblem = grantScopeRules(body.scope, 1);
  if (scopeProblem !== null) {
    return scopeProblem;
  }
  const { grantees, amounts } = body;
  if (grantees.length === 0 || grantees.length > PTDH_PARAMS.MAX_GRANTEES_PER_TX) {
    return failure(ChainResultCode.FIELD_BOUND, "1 to maxGranteesPerTx grantees", 3);
  }
  for (const [k, grantee] of grantees.entries()) {
    const item = k + 1;
    const isWallet = grantee.kind === PTDH_GRANTEE_KIND.WALLET;
    if (grantee.kind !== PTDH_GRANTEE_KIND.IDENTITY && !isWallet) {
      return failure(ChainResultCode.BAD_ENUM, "grantee kind", 3, item);
    }
    if (isZero32(grantee.id) || (isWallet && !ADDRESS_WORD.test(grantee.id))) {
      return failure(ChainResultCode.FIELD_RULE, "grantee id", 3, item);
    }
    const id = grantee.id.toLowerCase();
    const repeat = grantees
      .slice(0, k)
      .some((earlier) => earlier.kind === grantee.kind && earlier.id.toLowerCase() === id);
    if (repeat) {
      return failure(ChainResultCode.FIELD_RULE, "a grantee named twice", 3, item);
    }
  }
  if (amounts.length !== 1 && amounts.length !== grantees.length) {
    return failure(ChainResultCode.FIELD_RULE, "one amount, or one per grantee", 4);
  }
  const low = amounts.findIndex((amount) => amount < PTDH_PARAMS.MIN_GRANT_AMOUNT);
  return low === -1
    ? null
    : failure(ChainResultCode.FIELD_BOUND, "below minGrantAmount", 4, low + 1);
}

/**
 * PTDH_REVOKE's step 6 (chain-tx `ptdh_ops.rs` check_revoke): 1 to
 * maxRevokesPerTx ids (0x0109), each non-zero and above the one before it
 * (0x010D, its item).
 */
function ptdhRevokeRules(body: PtdhRevokeBody): ChainCodecError | null {
  const ids = body.grantIds;
  if (ids.length === 0 || ids.length > PTDH_PARAMS.MAX_REVOKES_PER_TX) {
    return failure(ChainResultCode.FIELD_BOUND, "1 to maxRevokesPerTx grant ids", 1);
  }
  let previous: Hex | null = null;
  for (const [k, id] of ids.entries()) {
    if (isZero32(id) || (previous !== null && !above(id, previous))) {
      return failure(ChainResultCode.FIELD_RULE, "grant ids non-zero and ascending", 1, k + 1);
    }
    previous = id;
  }
  return null;
}

/**
 * BALANCE_TRANSFER's step 6 (chain-tx `ops.rs`) under the rule sets in
 * force: an amount of 1 to maxAmount (0x0109, field 2), a recipient kind of
 * PRINCIPAL or ADDRESS (0x010A, field 3), and a recipient that is a
 * non-zero principal or a non-zero address word (0x010D, field 4). Every
 * rule set that runs it takes a memo. The asset is the currency in force,
 * which the request builder sets from `GET /v1/ops`: this file doesn't
 * know it.
 */
function balanceTransferRules(body: BalanceTransferBody): ChainCodecError | null {
  if (body.amount === 0n || body.amount > TRANSFER_PARAMS.MAX_AMOUNT) {
    return failure(ChainResultCode.FIELD_BOUND, "1 to maxAmount", 2);
  }
  const kind = body.recipientKind;
  if (kind !== RECIPIENT_KIND.PRINCIPAL && kind !== RECIPIENT_KIND.ADDRESS) {
    return failure(ChainResultCode.BAD_ENUM, "recipient kind", 3);
  }
  const address = kind === RECIPIENT_KIND.ADDRESS;
  if (isZero32(body.recipient) || (address && !ADDRESS_WORD.test(body.recipient))) {
    return failure(ChainResultCode.FIELD_RULE, "recipient", 4);
  }
  return null;
}

/**
 * PENDING_CLAIM's step 6 (chain-tx `ops.rs`): at least one id (0x010D,
 * field 1, no item), and no zero id (0x010D, field 1, item 1: the set is
 * ascending, so a zero id is the first). Its CE `set` keeps the ids
 * ascending, unrepeated and at most 16.
 */
function pendingClaimRules(body: PendingClaimBody): ChainCodecError | null {
  const ids = body.pendingIds;
  if (ids.length === 0) {
    return failure(ChainResultCode.FIELD_RULE, "at least one pending id", 1);
  }
  const first = ids[0];
  return first !== undefined && isZero32(first)
    ? failure(ChainResultCode.FIELD_RULE, "a zero pending id", 1, 1)
    : null;
}

/**
 * The first P40 schema rule `body` breaks, or null. The body must already
 * have the operation's CE shape (it came from the codec or type-checked).
 */
export function checkBodyRules(
  op: OperationSchema,
  body: unknown,
  ctx: BodyRuleContext
): ChainCodecError | null {
  switch (op.opType) {
    case OpType.IDENTITY_CREATE:
      return identityCreateRules(body as IdentityCreateBody);
    case OpType.CAPABILITY_GRANT:
      return capabilityGrantRules(body as CapabilityGrantBody, ctx);
    case OpType.WAVE_CREATE:
      return waveCreateRules(body as WaveCreateBody);
    case OpType.SUBMISSION_CREATE:
      return submissionCreateRules(body as SubmissionCreateBody);
    case OpType.SUBMISSION_EDIT:
      return submissionEditRules(body as SubmissionEditBody);
    case OpType.VOTE_SET:
      return voteSetRules(body as VoteSetBody);
    case OpType.DECISION_CREATE:
      return decisionCreateRules(body as DecisionCreateBody);
    case OpType.RATING_SET:
      return ratingSetRules(body as RatingSetBody, ctx);
    case OpType.PTDH_GRANT:
      return ptdhGrantRules(body as PtdhGrantBody);
    case OpType.PTDH_REVOKE:
      return ptdhRevokeRules(body as PtdhRevokeBody);
    case OpType.BALANCE_TRANSFER:
      return balanceTransferRules(body as BalanceTransferBody);
    case OpType.PENDING_CLAIM:
      return pendingClaimRules(body as PendingClaimBody);
    default:
      return new ChainCodecError(ChainResultCode.UNKNOWN_OP, "no schema rules for this operation");
  }
}
