/**
 * Checks a 6529 Network typed-data request for 6529 Desktop's browser page:
 * the exact domain (this build's network), the exact types of an operation
 * on the list (`table.ts`), a header the connected wallet signs for itself
 * with bounded fees and no tip, and the body rules of each operation. The
 * result says in plain values what the signature does, read only from the
 * signed message. 6529 Desktop applies the same rules before it opens the
 * browser.
 */

import type { Address, Hex } from "viem";
import {
  isNetworkCategoryName as isRepCategoryName,
  isNetworkCid as isPhase1Cid,
  isNetworkHandle as isHandle,
  networkCategoryId as repCategoryId,
  networkKeyId as publicKeyId,
  networkSettleLane as settleLane,
} from "./rules";
import {
  NETWORK_DELEGATION,
  NETWORK_FEE_ASSET,
  NETWORK_GRANT_OPS,
  NETWORK_LIMITS,
  NETWORK_OPERATION_LANES,
  NETWORK_OPERATIONS,
  PROFILE_DOCUMENT,
  type NetworkOperation,
} from "./table";

type Json = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** A failed rule; callers turn it into a refusal. */
class NetworkRuleError extends Error {}

const fail = (): never => {
  throw new NetworkRuleError();
};

const DECIMAL = /^(0|[1-9]\d*)$/;
const SIGNED_DECIMAL = /^(0|-?[1-9]\d*)$/;

/** A safe JSON integer, or a decimal string matching `pattern`, as a bigint. */
function integer(value: unknown, pattern: RegExp): bigint | null {
  const isNumber = typeof value === "number" && Number.isSafeInteger(value);
  const isText = typeof value === "string" && pattern.test(value);
  return isNumber || isText ? BigInt(value) : null;
}

/** An unsigned integer of `bits`: a safe JSON number or a canonical decimal string. */
function uint(value: unknown, bits: number): bigint {
  const parsed = integer(value, DECIMAL);
  if (parsed === null || parsed < 0n || parsed >= 1n << BigInt(bits)) {
    return fail();
  }
  return parsed;
}

const INT64_MAX = (1n << 63n) - 1n;

/** An int64 within +-(2^63 - 1), as the website writes it. */
function int64(value: unknown): bigint {
  const parsed = integer(value, SIGNED_DECIMAL);
  if (parsed === null || parsed > INT64_MAX || parsed < -INT64_MAX) {
    return fail();
  }
  return parsed;
}

const HEX_DIGITS = /^[0-9a-fA-F]*$/;

/** `0x` and whole bytes, lower-cased. */
function bytes(value: unknown): Hex {
  if (
    typeof value !== "string" ||
    !value.startsWith("0x") ||
    value.length % 2 !== 0 ||
    !HEX_DIGITS.test(value.slice(2))
  ) {
    return fail();
  }
  return value.toLowerCase() as Hex;
}

/** `0x` and exactly `size` bytes of hex, lower-cased. */
function fixedBytes(value: unknown, size: number): Hex {
  const hex = bytes(value);
  return hex.length === 2 + size * 2 ? hex : fail();
}

const word = (value: unknown): Hex => fixedBytes(value, 32);

function address(value: unknown): Hex {
  if (typeof value !== "string" || !/^0x[0-9a-fA-F]{40}$/.test(value)) {
    return fail();
  }
  return value.toLowerCase() as Hex;
}

function text(value: unknown): string {
  return typeof value === "string" ? value : fail();
}

const ZERO_WORD: Hex = `0x${"00".repeat(32)}`;
const isZeroWord = (value: Hex): boolean => value === ZERO_WORD;

/** The struct's own keys are exactly `names` (no field the wallet would not hash). */
function struct(value: unknown, names: readonly string[]): Json {
  if (!isRecord(value)) return fail();
  const keys = Object.keys(value);
  if (
    keys.length !== names.length ||
    !names.every((name) => Object.hasOwn(value, name))
  ) {
    return fail();
  }
  return value;
}

function list(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : fail();
}

/** A binary CIDv1 with a sha2-256 multihash (36 or 37 bytes). */
function cid(value: unknown): Hex {
  const hex = bytes(value);
  return isPhase1Cid(hex) ? hex : fail();
}

const HEADER_FIELDS = [
  "ruleVersion",
  "principal",
  "keyType",
  "keyId",
  "authRef",
  "nonceLane",
  "nonce",
  "notBefore",
  "expiresAt",
  "ethRefNumber",
  "ethRefHash",
  "feeMode",
  "sponsorRef",
  "maxFee",
  "maxWork",
  "tipPerRU",
] as const;

/** feeMode 0 (self, allowance first) or 3 (self, tokens only); never sponsored. */
const SELF_PAID_FEE_MODES = new Set([0n, 3n]);
const WALLET_KEY_TYPE = 1n;
/** How far ahead of the page's clock a header may start (clock skew). */
const MAX_START_AHEAD_MS = 10n * 60_000n;

interface NetworkHeader {
  /** The identity the change is for; null for principal zero. */
  readonly principal: Hex | null;
  readonly nonceLane: bigint;
  readonly maxFee: bigint;
  readonly notBefore: bigint;
  readonly expiresAt: bigint;
}

/**
 * The operations signed with principal zero: creating an identity, a
 * settle, which the wallet sends for itself and pays from its own balance,
 * and a transfer, which moves the wallet's own $fake6529. Every other
 * operation names the identity it changes.
 */
const PRINCIPAL_ZERO_OPERATIONS: ReadonlySet<string> = new Set([
  "IdentityCreate",
  "SettlementRequest",
  "BalanceTransfer",
]);

/**
 * The operations signed with either: a delegation is the wallet's own
 * record (principal zero) or its identity's (principal p), as the chain
 * takes both.
 */
const PRINCIPAL_EITHER_OPERATIONS: ReadonlySet<string> = new Set([
  "DelegationSet",
  "DelegationRevoke",
]);

/** Which principal an operation's header may name. */
type PrincipalRule = "zero" | "identity" | "either";

const principalRule = (operation: string): PrincipalRule => {
  if (PRINCIPAL_EITHER_OPERATIONS.has(operation)) return "either";
  return PRINCIPAL_ZERO_OPERATIONS.has(operation) ? "zero" : "identity";
};

/**
 * The header a wallet signs for itself: keyType 1 with its own address
 * word, no session reference, self-paid with bounded fee and work, no tip,
 * a window the chain takes. With `nowMs`, also still valid and not starting
 * far ahead.
 */
function readHeader(
  value: unknown,
  wallet: Address,
  rule: PrincipalRule,
  nowMs: number | null
): NetworkHeader {
  const header = struct(value, HEADER_FIELDS);
  uint(header["ruleVersion"], 32);
  const principal = word(header["principal"]);
  const keyId = word(header["keyId"]);
  const walletWord = `0x${"00".repeat(12)}${wallet.slice(2).toLowerCase()}`;
  const notBefore = uint(header["notBefore"], 64);
  const expiresAt = uint(header["expiresAt"], 64);
  const maxFee = uint(header["maxFee"], 128);
  const maxWork = uint(header["maxWork"], 64);
  const nonceLane = uint(header["nonceLane"], 32);
  uint(header["nonce"], 64);
  const principalZero = isZeroWord(principal);
  const ok =
    (rule === "either" || principalZero === (rule === "zero")) &&
    uint(header["keyType"], 8) === WALLET_KEY_TYPE &&
    keyId === walletWord &&
    isZeroWord(word(header["authRef"])) &&
    nonceLane <= NETWORK_LIMITS.maxNonceLane &&
    notBefore < expiresAt &&
    expiresAt - notBefore <= NETWORK_LIMITS.maxValidityMs &&
    uint(header["ethRefNumber"], 64) === 0n &&
    isZeroWord(word(header["ethRefHash"])) &&
    SELF_PAID_FEE_MODES.has(uint(header["feeMode"], 8)) &&
    isZeroWord(word(header["sponsorRef"])) &&
    maxFee <= NETWORK_LIMITS.maxFee &&
    maxWork <= NETWORK_LIMITS.maxWork &&
    uint(header["tipPerRU"], 128) === 0n &&
    (nowMs === null ||
      (expiresAt > BigInt(nowMs) &&
        notBefore <= BigInt(nowMs) + MAX_START_AHEAD_MS));
  if (!ok) return fail();
  return {
    principal: principalZero ? null : principal,
    nonceLane,
    maxFee,
    notBefore,
    expiresAt,
  };
}

/** What a session-key grant allows, for the page's notice. */
export interface NetworkGrant {
  readonly ops: readonly number[];
  readonly expiresAtMs: bigint;
  readonly feeBudget: bigint;
  readonly feeAsset: Hex;
}

type Summary = Readonly<Record<string, string>>;

/** The sentence the page shows for a signature (an i18n key suffix). */
export type NetworkTitle =
  | "IdentityCreate"
  | "IdentityCreate.noHandle"
  | "HandleClaim"
  | "HandleClaim.first"
  | "ProfileReplace"
  | "ProfileDocument"
  | "RatingSet.rep"
  | "RatingSet.nic"
  | "RatingSet.waveRep"
  | "RatingSet.waveRepNoCategory"
  | "CapabilityGrant"
  | "CapabilityRevoke"
  | "VoteSet"
  | "PollBallotSet"
  | "SubmissionCreate"
  | "SubmissionWithdraw"
  | "SettlementRequest"
  | "SettlementRequest.one"
  | "BalanceTransfer"
  | "IdentityRemove"
  | "IdentityJoin"
  | "DelegationSet.identity"
  | "DelegationSet.wallet"
  | "DelegationRevoke"
  | "WavePolicyReplace";

interface BodyResult {
  /** The sentence variant, e.g. `RatingSet.rep` or `HandleClaim.first`. */
  readonly title: NetworkTitle;
  readonly summary: Summary;
  readonly grant?: NetworkGrant;
  readonly recipient?: Hex;
  readonly joining?: Hex;
  readonly delegation?: NetworkDelegation;
  readonly wave?: NetworkWavePolicy;
}

function identityCreate(body: Json): BodyResult {
  const handle = text(body["handle"]);
  const docCid = bytes(body["profileDocCid"]);
  const ok =
    fixedBytes(body["legacyId"], 16) === `0x${"00".repeat(16)}` &&
    (handle === "" || isHandle(handle)) &&
    (docCid === "0x" || isPhase1Cid(docCid));
  if (!ok) return fail();
  return handle === ""
    ? { title: "IdentityCreate.noHandle", summary: {} }
    : { title: "IdentityCreate", summary: { handle } };
}

function handleClaim(body: Json): BodyResult {
  const handle = text(body["handle"]);
  const current = text(body["expectedCurrent"]);
  if (!isHandle(handle) || (current !== "" && !isHandle(current))) {
    return fail();
  }
  return current === ""
    ? { title: "HandleClaim.first", summary: { handle } }
    : { title: "HandleClaim", summary: { handle, current } };
}

function profileReplace(body: Json): BodyResult {
  const expected = uint(body["expectedVersion"], 32);
  cid(body["docCid"]);
  return {
    title: "ProfileReplace",
    summary: { version: (expected + 1n).toString() },
  };
}

const RATING_REP = 1n;
const RATING_NIC = 2n;
const TARGET_IDENTITY = 1n;
const TARGET_WAVE = 2n;

/**
 * A REP rating names its category by name and id, except 6529.io's
 * uncategorised wave REP (no name, id zero).
 */
function repTitle(
  targetKind: bigint,
  category: Hex,
  categoryName: string
): NetworkTitle {
  const wave = targetKind === TARGET_WAVE;
  if (wave && categoryName === "" && isZeroWord(category)) {
    return "RatingSet.waveRepNoCategory";
  }
  const named =
    isRepCategoryName(categoryName) && repCategoryId(categoryName) === category;
  if (!named) return fail();
  return wave ? "RatingSet.waveRep" : "RatingSet.rep";
}

function ratingSet(body: Json, principal: Hex | null): BodyResult {
  const matter = uint(body["matter"], 8);
  const targetKind = uint(body["targetKind"], 8);
  const target = word(body["target"]);
  const category = word(body["category"]);
  const categoryName = text(body["categoryName"]);
  const value = int64(body["value"]);
  uint(body["priorVersion"], 64);
  const targetOk =
    !isZeroWord(target) &&
    (targetKind === TARGET_WAVE ||
      (targetKind === TARGET_IDENTITY && target !== principal));
  if (!targetOk) return fail();
  if (matter === RATING_NIC) {
    if (targetKind !== TARGET_IDENTITY || !isZeroWord(category)) return fail();
    if (categoryName !== "") return fail();
    return {
      title: "RatingSet.nic",
      summary: { target, value: value.toString() },
    };
  }
  if (matter !== RATING_REP) return fail();
  return {
    title: repTitle(targetKind, category, categoryName),
    summary: { target, category: categoryName, value: value.toString() },
  };
}

const GRANTEE_KEY = 1n;
const SESSION_KEY_TYPE = 2n;
const ACCEPT_NONE = 1n;
const BUDGET_FEE = 4n;
const BUDGET_KINDS = [1n, 2n, BUDGET_FEE] as const;

function capabilityGrant(body: Json, header: NetworkHeader): BodyResult {
  const grantee = word(body["grantee"]);
  const publicKey = bytes(body["granteePublicKey"]);
  const ops = list(body["ops"]).map((op) => Number(uint(op, 16)));
  const scopes = list(body["scopes"]);
  const budgets = list(body["budgets"]).map((entry) => {
    const budget = struct(entry, ["kind", "assetId", "limit"]);
    return {
      kind: uint(budget["kind"], 8),
      assetId: word(budget["assetId"]),
      limit: uint(budget["limit"], 128),
    };
  });
  const expiresAt = uint(body["expiresAt"], 64);
  const ascending = ops.every(
    (op, index) => index === 0 || op > (ops[index - 1] ?? 0)
  );
  // Exactly REP and NIC (no asset, up to RATING_SET's bound) and FEE (an
  // asset, up to the cap), in that order.
  const fee = budgets.find((budget) => budget.kind === BUDGET_FEE);
  const budgetsOk =
    budgets.length === BUDGET_KINDS.length &&
    budgets.every(
      (budget, index) =>
        budget.kind === BUDGET_KINDS[index] &&
        budget.limit > 0n &&
        (budget.kind === BUDGET_FEE
          ? budget.assetId === NETWORK_FEE_ASSET &&
            budget.limit <= NETWORK_LIMITS.grantFeeBudget
          : isZeroWord(budget.assetId) &&
            budget.limit <= NETWORK_LIMITS.grantRatingBudget)
    );
  const ok =
    uint(body["granteeKind"], 8) === GRANTEE_KEY &&
    uint(body["granteeKeyType"], 8) === SESSION_KEY_TYPE &&
    publicKey.length === 2 + 64 &&
    publicKeyId(Number(SESSION_KEY_TYPE), publicKey) === grantee &&
    ops.length > 0 &&
    ascending &&
    ops.every((op) => (NETWORK_GRANT_OPS as readonly number[]).includes(op)) &&
    uint(body["flags"], 16) === 0n &&
    scopes.length === 0 &&
    budgetsOk &&
    uint(body["notBefore"], 64) === 0n &&
    uint(body["acceptMode"], 8) === ACCEPT_NONE &&
    expiresAt > header.notBefore &&
    expiresAt <= header.expiresAt + NETWORK_LIMITS.grantLifetimeMs;
  if (!ok || fee === undefined) return fail();
  return {
    title: "CapabilityGrant",
    summary: { key: grantee },
    grant: {
      ops,
      expiresAtMs: expiresAt,
      feeBudget: fee.limit,
      feeAsset: fee.assetId,
    },
  };
}

function capabilityRevoke(body: Json): BodyResult {
  const grantId = word(body["grantId"]);
  uint(body["expectedVersion"], 32);
  if (uint(body["p2pSeqCutoff"], 64) !== 0n) return fail();
  return { title: "CapabilityRevoke", summary: { grant: grantId } };
}

function voteSet(body: Json): BodyResult {
  const decision = word(body["decisionId"]);
  const entry = word(body["entryId"]);
  const amount = int64(body["amount"]);
  uint(body["priorVoteVersion"], 64);
  const scope = uint(body["budgetScope"], 8);
  if (
    uint(body["expectedConfigVersion"], 32) < 1n ||
    (scope !== 1n && scope !== 2n)
  ) {
    return fail();
  }
  return {
    title: "VoteSet",
    summary: { amount: amount.toString(), entry, decision },
  };
}

const MAX_POLL_OPTIONS = 32;

function pollBallotSet(body: Json): BodyResult {
  const poll = word(body["pollId"]);
  const selection = uint(body["selection"], 32);
  uint(body["priorVersion"], 32);
  const wallet = address(body["wallet"]);
  if (selection === 0n) return fail();
  const options: number[] = [];
  for (let option = 0; option < MAX_POLL_OPTIONS; option += 1) {
    if ((selection >> BigInt(option)) & 1n) options.push(option + 1);
  }
  return {
    title: "PollBallotSet",
    summary: { poll, options: options.join(", "), wallet },
  };
}

function submissionCreate(body: Json): BodyResult {
  const decision = word(body["decisionId"]);
  const manifest = word(body["manifestHash"]);
  cid(body["contentCid"]);
  if (uint(body["expectedConfigVersion"], 32) < 1n || isZeroWord(manifest)) {
    return fail();
  }
  return { title: "SubmissionCreate", summary: { decision } };
}

function submissionWithdraw(body: Json): BodyResult {
  const entry = word(body["entryId"]);
  if (uint(body["expectedVersion"], 32) < 1n) return fail();
  return { title: "SubmissionWithdraw", summary: { entry } };
}

/**
 * SETTLEMENT_REQUEST (0x0609): counts at most `maxEntries` entries of a
 * decision's due result `occurrence` (counted from 0). The decision is not
 * zero and at least one entry is counted (the chain's step 6), and the
 * request signs on the decision's settle lane, so two settles of one
 * decision never take each other's nonce and none takes the money lane or
 * a safety lane.
 */
function settlementRequest(body: Json, header: NetworkHeader): BodyResult {
  const decision = word(body["decisionId"]);
  const occurrence = uint(body["occurrence"], 32);
  const entries = uint(body["maxEntries"], 16);
  if (
    isZeroWord(decision) ||
    entries < 1n ||
    header.nonceLane !== BigInt(settleLane(decision))
  ) {
    return fail();
  }
  // `result` numbers the decision's results from 1 for the sentence; the
  // signed `occurrence` (from 0) is listed with every signed field.
  return {
    title: entries === 1n ? "SettlementRequest.one" : "SettlementRequest",
    summary: {
      decision,
      result: (occurrence + 1n).toString(),
      entries: entries.toString(),
    },
  };
}

const RECIPIENT_PRINCIPAL = 1n;

/**
 * BALANCE_TRANSFER (0x0901) as the website writes it (`fundIdentity`):
 * $fake6529 from the wallet's own account (principal zero) to an identity
 * (recipient kind 1, PRINCIPAL), with no memo, at least one base unit and at
 * most the transfer cap. Never another asset or an address recipient. The
 * browser page also checks, from 6529 Network data, that the identity is
 * the one this wallet belongs to before it offers to sign.
 */
function balanceTransfer(body: Json): BodyResult {
  const asset = word(body["assetId"]);
  const amount = uint(body["amount"], 128);
  const recipientKind = uint(body["recipientKind"], 8);
  const recipient = word(body["recipient"]);
  const memo = word(body["memo"]);
  if (
    asset !== NETWORK_FEE_ASSET ||
    recipientKind !== RECIPIENT_PRINCIPAL ||
    isZeroWord(recipient) ||
    !isZeroWord(memo) ||
    amount < 1n ||
    amount > NETWORK_LIMITS.transferCap
  ) {
    return fail();
  }
  return {
    title: "BalanceTransfer",
    summary: { tokens: amount.toString(), recipient },
    recipient,
  };
}

/**
 * IDENTITY_REMOVE (0x0110) as the website writes it ("Leave this
 * identity"): the signing wallet takes itself out of its identity. Never
 * another wallet: the website removes only the signing wallet, so a
 * signature here can't take a wallet away from anyone else (the 6529
 * Network itself may let a wallet propose removing another one).
 */
function identityRemove(body: Json, wallet: Address): BodyResult {
  const leaving = address(body["wallet"]);
  if (leaving !== wallet.toLowerCase()) return fail();
  return { title: "IdentityRemove", summary: { wallet: leaving } };
}

const ZERO_ADDRESS = `0x${"00".repeat(20)}`;

/**
 * IDENTITY_JOIN (0x010F), the first of its two signatures, as the website
 * writes it (`draftJoin`): the identity's own wallet asks for another,
 * non-zero wallet to join. The joining wallet's own signature (the header
 * then names the identity's wallet, not it) is never forwarded: it signs on
 * 6529.io. The browser page names the joining wallet in full and asks the
 * user to confirm that they control it before it offers to sign.
 */
function identityJoin(body: Json, wallet: Address): BodyResult {
  const joining = address(body["wallet"]);
  if (joining === ZERO_ADDRESS || joining === wallet.toLowerCase()) {
    return fail();
  }
  return {
    title: "IdentityJoin",
    summary: { wallet: joining },
    joining,
  };
}

/** What a delegation change does, for the page's sentence and warnings. */
export interface NetworkDelegation {
  readonly delegate: Hex;
  readonly collection: Hex;
  readonly useCase: number;
  /** Null: every token of the collection. */
  readonly tokenId: bigint | null;
  /** Seconds; 0 never expires; null for a revoke. */
  readonly expiry: bigint | null;
  /** A use case the page warns about (`highImpactUseCases`). */
  readonly highImpact: boolean;
}

/** The delegation key both operations carry; `useCases` bounds the use case. */
function delegationKey(
  body: Json,
  isUseCase: (useCase: number) => boolean
): Omit<NetworkDelegation, "expiry" | "highImpact"> {
  const collection = address(body["collection"]);
  const delegate = address(body["delegate"]);
  const useCase = Number(uint(body["useCase"], 16));
  const allTokens = uint(body["allTokens"], 8);
  const tokenId = word(body["tokenId"]);
  const ok =
    collection !== ZERO_ADDRESS &&
    delegate !== ZERO_ADDRESS &&
    isUseCase(useCase) &&
    (allTokens === 0n || (allTokens === 1n && isZeroWord(tokenId)));
  if (!ok) return fail();
  return {
    collection,
    delegate,
    useCase,
    tokenId: allTokens === 1n ? null : BigInt(tokenId),
  };
}

const isHighImpact = (useCase: number): boolean =>
  (NETWORK_DELEGATION.highImpactUseCases as readonly number[]).includes(
    useCase
  );

/** The delegation's summary values: ids as text for the sentence. */
const delegationSummary = (delegation: NetworkDelegation): Summary => ({
  delegate: delegation.delegate,
  collection: delegation.collection,
  useCase: String(delegation.useCase),
});

/**
 * DELEGATION_SET (0x0120) as the Delegation Center on the 6529 Network
 * writes it: one of its collections and use cases, a non-zero delegate that
 * is not the signing wallet, every token or one token, and an expiry of 0
 * (never) or a time up to `maxExpiry` that, by the page's clock, has not
 * passed. Principal zero is the wallet's own record; p, its identity's.
 */
function delegationSet(
  body: Json,
  header: NetworkHeader,
  wallet: Address,
  nowMs: number | null
): BodyResult {
  const key = delegationKey(body, (useCase) =>
    (NETWORK_DELEGATION.useCases as readonly number[]).includes(useCase)
  );
  const expiry = uint(body["expiry"], 64);
  const ok =
    (NETWORK_DELEGATION.collections as readonly string[]).includes(
      key.collection
    ) &&
    key.delegate !== wallet.toLowerCase() &&
    (expiry === 0n ||
      (expiry <= NETWORK_DELEGATION.maxExpiry &&
        (nowMs === null || expiry * 1000n > BigInt(nowMs))));
  if (!ok) return fail();
  const delegation = { ...key, expiry, highImpact: isHighImpact(key.useCase) };
  return {
    title:
      header.principal === null
        ? "DelegationSet.wallet"
        : "DelegationSet.identity",
    summary: delegationSummary(delegation),
    delegation,
  };
}

const DELEGATION_SCOPE_IDENTITY = 1n;
const DELEGATION_SCOPE_WALLET = 2n;

/**
 * DELEGATION_REVOKE (0x0121) as the chain takes it: the wallet's own record
 * (principal zero, scope 2, holder = this wallet's word), or for the
 * identity its record (scope 1, holder = p) or one of its wallets' records
 * (scope 2, holder an address word). Any non-zero collection and use cases
 * 1 to 998, so imported records can be revoked.
 */
function delegationRevoke(
  body: Json,
  header: NetworkHeader,
  wallet: Address
): BodyResult {
  const scope = uint(body["scope"], 8);
  const holder = word(body["holder"]);
  const key = delegationKey(
    body,
    (useCase) => useCase >= 1 && useCase <= NETWORK_DELEGATION.maxRevokeUseCase
  );
  const walletWord = `0x${"00".repeat(12)}${wallet.slice(2).toLowerCase()}`;
  const isAddressWord =
    holder.startsWith(`0x${"00".repeat(12)}`) && !isZeroWord(holder);
  const ok =
    header.principal === null
      ? scope === DELEGATION_SCOPE_WALLET && holder === walletWord
      : (scope === DELEGATION_SCOPE_IDENTITY && holder === header.principal) ||
        (scope === DELEGATION_SCOPE_WALLET && isAddressWord);
  if (!ok) return fail();
  const delegation = {
    ...key,
    expiry: null,
    highImpact: isHighImpact(key.useCase),
  };
  return {
    title: "DelegationRevoke",
    summary: delegationSummary(delegation),
    delegation,
  };
}

/** A wave group reference: the group (zero for none) and a version (0 follows the group). */
export interface NetworkGroupRef {
  readonly groupId: Hex;
  readonly version: number;
}

/** What a wave settings change signs, for the page's check against the wave. */
export interface NetworkWavePolicy {
  readonly waveId: Hex;
  readonly expectedVersion: number;
  readonly readGroup: NetworkGroupRef;
  readonly postGroup: NetworkGroupRef;
  readonly adminGroup: NetworkGroupRef;
  /** The new wave document: a raw sha2-256 CIDv1. */
  readonly metadataCid: Hex;
}

function groupRef(value: unknown): NetworkGroupRef {
  const ref = struct(value, ["groupId", "version"]);
  return {
    groupId: word(ref["groupId"]),
    version: Number(uint(ref["version"], 32)),
  };
}

const isZeroGroupRef = (ref: NetworkGroupRef): boolean =>
  isZeroWord(ref.groupId) && ref.version === 0;

/** DecisionConfig's fields (rule version 7's 25), each zero when absent. */
const DECISION_CONFIG_FIELDS = [
  "kind",
  "creditSource",
  "creditParam",
  "creditor",
  "creditScope",
  "creditMode",
  "minVote",
  "maxVote",
  "perEntryCap",
  "participationStart",
  "participationEnd",
  "votingStart",
  "votingEnd",
  "firstResult",
  "gaps",
  "rolling",
  "scheduleEnd",
  "timeLock",
  "winnersPerResult",
  "maxEntriesPerAuthor",
  "outcomeTemplateHash",
  "ballots",
  "threshold",
  "holdMs",
  "maxWinners",
] as const;

const WORD_FIELDS: ReadonlySet<string> = new Set([
  "creditParam",
  "creditor",
  "outcomeTemplateHash",
]);
const SIGNED_FIELDS: ReadonlySet<string> = new Set([
  "minVote",
  "maxVote",
  "threshold",
]);

/** A DecisionConfig that is absent: every field zero, no gaps, not rolling. */
function isAbsentDecision(value: unknown): boolean {
  const config = struct(value, DECISION_CONFIG_FIELDS);
  return DECISION_CONFIG_FIELDS.every((name) => {
    const field = config[name];
    if (name === "gaps") return list(field).length === 0;
    if (name === "rolling") return field === false;
    if (WORD_FIELDS.has(name)) return isZeroWord(word(field));
    if (SIGNED_FIELDS.has(name)) return int64(field) === 0n;
    return uint(field, 64) === 0n;
  });
}

/** The CIDs the website writes wave documents under: CIDv1, raw, sha2-256. */
const RAW_SHA256_CID = /^0x01551220[0-9a-f]{64}$/;

/**
 * WAVE_POLICY_REPLACE (0x0502) as the website writes it for a moved wave's
 * settings (`settingsOps.ts`): the wave's own scope, so every field of a
 * decision's scope is zero or absent, the controller stays, and a new wave
 * document under a raw sha2-256 CID. The wave's three groups are signed as
 * they are; the browser page checks, from 6529 Network data, that they and
 * the wave's version are the wave's own and shows what the new document
 * changes before it offers to sign. 6529 Desktop, which reads no chain
 * state, applies the rest.
 */
function wavePolicyReplace(body: Json): BodyResult {
  const waveId = word(body["waveId"]);
  const expectedVersion = uint(body["expectedVersion"], 32);
  const metadataCid = cid(body["metadataCid"]);
  const wave: NetworkWavePolicy = {
    waveId,
    expectedVersion: Number(expectedVersion),
    readGroup: groupRef(body["readGroup"]),
    postGroup: groupRef(body["postGroup"]),
    adminGroup: groupRef(body["adminGroup"]),
    metadataCid,
  };
  const ok =
    !isZeroWord(waveId) &&
    expectedVersion >= 1n &&
    isZeroWord(word(body["decisionId"])) &&
    uint(body["expectedConfigVersion"], 32) === 0n &&
    isZeroWord(word(body["newController"])) &&
    isZeroGroupRef(groupRef(body["submitGroup"])) &&
    isZeroGroupRef(groupRef(body["voteGroup"])) &&
    RAW_SHA256_CID.test(metadataCid) &&
    isAbsentDecision(body["decision"]);
  if (!ok) return fail();
  return {
    title: "WavePolicyReplace",
    summary: { wave: waveId, document: metadataCid },
    wave,
  };
}

/**
 * An operation with a pinned lane (`NETWORK_OPERATION_LANES`) signs on that
 * lane only.
 */
function checkLane(operation: NetworkOperation, header: NetworkHeader): void {
  const lane = NETWORK_OPERATION_LANES[operation];
  if (lane !== undefined && header.nonceLane !== BigInt(lane)) fail();
}

/** The body's field names, in order, from its pinned type. */
type BodyFields = readonly string[];

function readBody(
  operation: NetworkOperation,
  body: Json,
  header: NetworkHeader,
  wallet: Address,
  nowMs: number | null
): BodyResult {
  switch (operation) {
    case "IdentityCreate":
      return identityCreate(body);
    case "HandleClaim":
      return handleClaim(body);
    case "ProfileReplace":
      return profileReplace(body);
    case "RatingSet":
      return ratingSet(body, header.principal);
    case "CapabilityGrant":
      return capabilityGrant(body, header);
    case "CapabilityRevoke":
      return capabilityRevoke(body);
    case "VoteSet":
      return voteSet(body);
    case "PollBallotSet":
      return pollBallotSet(body);
    case "SubmissionCreate":
      return submissionCreate(body);
    case "SubmissionWithdraw":
      return submissionWithdraw(body);
    case "SettlementRequest":
      return settlementRequest(body, header);
    case "BalanceTransfer":
      return balanceTransfer(body);
    case "IdentityRemove":
      return identityRemove(body, wallet);
    case "IdentityJoin":
      return identityJoin(body, wallet);
    case "DelegationSet":
      return delegationSet(body, header, wallet, nowMs);
    case "DelegationRevoke":
      return delegationRevoke(body, header, wallet);
    case "WavePolicyReplace":
      return wavePolicyReplace(body);
  }
}

/** A checked 6529 Network signature, in values the page shows. */
export interface NetworkSignature {
  readonly operation: NetworkOperation | typeof PROFILE_DOCUMENT;
  /** The sentence variant (an i18n key suffix). */
  readonly title: NetworkTitle;
  readonly summary: Summary;
  /**
   * The identity the change is for; null when it creates one, and for a
   * settle, which the wallet sends for itself.
   */
  readonly principal: Hex | null;
  /** The most fee it allows, in base units; null for a profile document. */
  readonly maxFee: bigint | null;
  /** When the signed change stops being valid (Unix ms); null for a document. */
  readonly expiresAtMs: bigint | null;
  readonly grant: NetworkGrant | null;
  /** The identity a transfer credits; null for every other change. */
  readonly recipient: Hex | null;
  /** The wallet a join adds (lower case); null for every other change. */
  readonly joining: Hex | null;
  /** A delegation's set or revoke; null for every other change. */
  readonly delegation: NetworkDelegation | null;
  /** A wave settings change; null for every other change. */
  readonly wave: NetworkWavePolicy | null;
}

type NetworkCheck =
  | { readonly ok: true; readonly value: NetworkSignature }
  | {
      readonly ok: false;
      readonly problem: "wrong-wallet" | "network-rule" | "settle-signer";
    };

const isOperation = (value: string): value is NetworkOperation =>
  (NETWORK_OPERATIONS as readonly string[]).includes(value);

/**
 * Checks the message of 6529 Network typed data whose domain and types are
 * already known to be exactly an allowed operation's. `nowMs`: the page's
 * clock, or null to check without one (as 6529 Desktop does).
 */
export function checkNetworkMessage(
  primaryType: string,
  message: Json,
  bodyFields: BodyFields | null,
  wallet: Address,
  nowMs: number | null
): NetworkCheck {
  try {
    if (primaryType === PROFILE_DOCUMENT) {
      const document = struct(message, ["principal", "version", "docHash"]);
      const principal = word(document["principal"]);
      const version = uint(document["version"], 32);
      word(document["docHash"]);
      if (isZeroWord(principal) || version < 1n)
        return { ok: false, problem: "network-rule" };
      return {
        ok: true,
        value: {
          operation: PROFILE_DOCUMENT,
          title: PROFILE_DOCUMENT,
          summary: { version: version.toString() },
          principal,
          maxFee: null,
          expiresAtMs: null,
          grant: null,
          recipient: null,
          joining: null,
          delegation: null,
          wave: null,
        },
      };
    }
    if (!isOperation(primaryType) || bodyFields === null) {
      return { ok: false, problem: "network-rule" };
    }
    const outer = struct(message, ["header", "body"]);
    const headerValue = struct(outer["header"], HEADER_FIELDS);
    // A settle is the wallet's own request: a session key (or any key type
    // but a wallet's) never signs one.
    const keyType = integer(headerValue["keyType"], DECIMAL);
    if (
      primaryType === "SettlementRequest" &&
      keyType !== null &&
      keyType !== WALLET_KEY_TYPE
    ) {
      return { ok: false, problem: "settle-signer" };
    }
    const walletWord = `0x${"00".repeat(12)}${wallet.slice(2).toLowerCase()}`;
    if (
      typeof headerValue["keyId"] === "string" &&
      headerValue["keyId"].toLowerCase() !== walletWord
    ) {
      return { ok: false, problem: "wrong-wallet" };
    }
    const header = readHeader(
      headerValue,
      wallet,
      principalRule(primaryType),
      nowMs
    );
    checkLane(primaryType, header);
    const body = struct(outer["body"], bodyFields);
    const read = readBody(primaryType, body, header, wallet, nowMs);
    return {
      ok: true,
      value: {
        operation: primaryType,
        title: read.title,
        summary: read.summary,
        principal: header.principal,
        maxFee: header.maxFee,
        expiresAtMs: header.expiresAt,
        grant: read.grant ?? null,
        recipient: read.recipient ?? null,
        joining: read.joining ?? null,
        delegation: read.delegation ?? null,
        wave: read.wave ?? null,
      },
    };
  } catch {
    return { ok: false, problem: "network-rule" };
  }
}
