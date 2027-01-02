/**
 * Checks a 6529 Network typed-data request for 6529 Desktop's browser page:
 * the exact domain (this build's network), the exact types of an operation
 * on the list (`table.ts`), a header the connected wallet signs for itself
 * with bounded fees and no tip, and the body rules of each operation. The
 * result says in plain values what the signature does, read only from the
 * signed message. 6529 Desktop applies the same rules before it opens the
 * browser.
 *
 * This module reads the header and hands the body to its operation's rule:
 * `checkIdentity.ts` (identities, handles, details, ratings, session keys,
 * leaving, joining and cancelling a waiting change), `checkWaves.ts` (votes,
 * polls, entries, settles, wave settings, disqualifying an entry, making a
 * wave),
 * `checkDecisions.ts` (pause, resume and archive),
 * `checkGroups.ts` (making and changing a group), `checkTransfer.ts` and
 * `checkDelegation.ts` and `checkProxyTdh.ts`. `checkValues.ts` holds the value readers and types
 * they share.
 */

import type { Address, Hex } from "viem";
import {
  DECIMAL,
  fail,
  integer,
  isZeroWord,
  struct,
  uint,
  word,
  type BodyResult,
  type Json,
  type NetworkGrant,
  type NetworkHeader,
  type NetworkTitle,
  type NetworkDecisionAdmin,
  type NetworkDelegation,
  type NetworkProxyTdh,
  type NetworkWavePolicy,
  type Summary,
} from "./checkValues";
import {
  decisionArchive,
  wavePauseRemove,
  wavePauseSet,
} from "./checkDecisions";
import { delegationRevoke, delegationSet } from "./checkDelegation";
import { groupCreate, groupReplace } from "./checkGroups";
import {
  capabilityGrant,
  capabilityRevoke,
  handleClaim,
  identityCreate,
  identityJoin,
  identityRemove,
  policyCancel,
  profileReplace,
  ratingSet,
} from "./checkIdentity";
import { ptdhGrant, ptdhRevoke, ptdhEndSet, ptdhRate } from "./checkProxyTdh";
import { balanceTransfer } from "./checkTransfer";
import {
  moderationDecide,
  pollBallotSet,
  settlementRequest,
  submissionCreate,
  submissionEdit,
  submissionWithdraw,
  voteSet,
  waveCreate,
  wavePolicyReplace,
} from "./checkWaves";
import {
  NETWORK_LIMITS,
  NETWORK_OPERATION_LANES,
  NETWORK_OPERATIONS,
  PROFILE_DOCUMENT,
  type NetworkOperation,
} from "./table";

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
export const MAX_START_AHEAD_MS = 10n * 60_000n;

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
 *
 * A grant requires an identity. A wallet holding a grant on its own
 * can also end it, shorten it or rate through it with principal zero.
 */
const PRINCIPAL_EITHER_OPERATIONS: ReadonlySet<string> = new Set([
  "DelegationSet",
  "DelegationRevoke",
  "PtdhRevoke",
  "PtdhEndSet",
  "PtdhRate",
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
  const ruleVersion = uint(header["ruleVersion"], 32);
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
    ruleVersion,
    principal: principalZero ? null : principal,
    nonceLane,
    maxFee,
    notBefore,
    expiresAt,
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
      return handleClaim(body, header.ruleVersion);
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
    case "PolicyCancel":
      return policyCancel(body);
    case "SubmissionEdit":
      return submissionEdit(body);
    case "WavePauseSet":
      return wavePauseSet(body, header);
    case "WavePauseRemove":
      return wavePauseRemove(body);
    case "DecisionArchive":
      return decisionArchive(body);
    case "GroupCreate":
      return groupCreate(body);
    case "GroupReplace":
      return groupReplace(body);
    case "ModerationDecide":
      return moderationDecide(body);
    case "WaveCreate":
      return waveCreate(body);
    case "PtdhGrant":
      return ptdhGrant(body, header, wallet, nowMs);
    case "PtdhRevoke":
      return ptdhRevoke(body);
    case "PtdhEndSet":
      return ptdhEndSet(body, nowMs);
    case "PtdhRate":
      return ptdhRate(body, header.principal);
  }
}

/** A checked 6529 Network signature, in values the page shows. */
export interface NetworkSignature {
  /** The rule version from the checked header of a handle claim. */
  readonly handleRuleVersion?: bigint;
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
  /** A decision's pause, resume or archive; null for every other change. */
  readonly decisionAdmin: NetworkDecisionAdmin | null;
  /** A proxy TDH grant or end; null for every other change. */
  readonly proxyTdh: NetworkProxyTdh | null;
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
          decisionAdmin: null,
          proxyTdh: null,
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
        ...(primaryType === "HandleClaim"
          ? { handleRuleVersion: header.ruleVersion }
          : {}),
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
        decisionAdmin: read.decisionAdmin ?? null,
        proxyTdh: read.proxyTdh ?? null,
      },
    };
  } catch {
    return { ok: false, problem: "network-rule" };
  }
}
