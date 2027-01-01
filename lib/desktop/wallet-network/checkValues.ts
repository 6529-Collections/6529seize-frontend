/**
 * The value readers and shared types of the 6529 Network checks
 * (`check.ts`): each reader returns the value in canonical form or fails
 * the check, so a request either matches a rule exactly or is refused.
 */

import type { Hex } from "viem";
import { isNetworkCid as isPhase1Cid } from "./rules";

export type Json = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** A failed rule; callers turn it into a refusal. */
class NetworkRuleError extends Error {}

export const fail = (): never => {
  throw new NetworkRuleError();
};

export const DECIMAL = /^(0|[1-9]\d*)$/;
const SIGNED_DECIMAL = /^(0|-?[1-9]\d*)$/;

/** A safe JSON integer, or a decimal string matching `pattern`, as a bigint. */
export function integer(value: unknown, pattern: RegExp): bigint | null {
  const isNumber = typeof value === "number" && Number.isSafeInteger(value);
  const isText = typeof value === "string" && pattern.test(value);
  return isNumber || isText ? BigInt(value) : null;
}

/** An unsigned integer of `bits`: a safe JSON number or a canonical decimal string. */
export function uint(value: unknown, bits: number): bigint {
  const parsed = integer(value, DECIMAL);
  if (parsed === null || parsed < 0n || parsed >= 1n << BigInt(bits)) {
    return fail();
  }
  return parsed;
}

const INT64_MAX = (1n << 63n) - 1n;

/** An int64 within +-(2^63 - 1), as the website writes it. */
export function int64(value: unknown): bigint {
  const parsed = integer(value, SIGNED_DECIMAL);
  if (parsed === null || parsed > INT64_MAX || parsed < -INT64_MAX) {
    return fail();
  }
  return parsed;
}

const HEX_DIGITS = /^[0-9a-fA-F]*$/;

/** `0x` and whole bytes, lower-cased. */
export function bytes(value: unknown): Hex {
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
export function fixedBytes(value: unknown, size: number): Hex {
  const hex = bytes(value);
  return hex.length === 2 + size * 2 ? hex : fail();
}

export const word = (value: unknown): Hex => fixedBytes(value, 32);

export function address(value: unknown): Hex {
  if (typeof value !== "string" || !/^0x[0-9a-fA-F]{40}$/.test(value)) {
    return fail();
  }
  return value.toLowerCase() as Hex;
}

export function text(value: unknown): string {
  return typeof value === "string" ? value : fail();
}

const ZERO_WORD: Hex = `0x${"00".repeat(32)}`;
export const isZeroWord = (value: Hex): boolean => value === ZERO_WORD;

/** The struct's own keys are exactly `names` (no field the wallet would not hash). */
export function struct(value: unknown, names: readonly string[]): Json {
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

export function list(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : fail();
}

/** A binary CIDv1 with a sha2-256 multihash (36 or 37 bytes). */
export function cid(value: unknown): Hex {
  const hex = bytes(value);
  return isPhase1Cid(hex) ? hex : fail();
}

export const ZERO_ADDRESS = `0x${"00".repeat(20)}`;

/** What a session-key grant allows, for the page's notice. */
export interface NetworkGrant {
  readonly ops: readonly number[];
  readonly expiresAtMs: bigint;
  readonly repBudget: bigint;
  readonly nicBudget: bigint;
  readonly feeBudget: bigint;
  readonly feeAsset: Hex;
}

export type Summary = Readonly<Record<string, string>>;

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
  | "SubmissionEdit"
  | "SettlementRequest"
  | "SettlementRequest.one"
  | "BalanceTransfer"
  | "IdentityRemove"
  | "IdentityJoin"
  | "DelegationSet.identity"
  | "DelegationSet.wallet"
  | "DelegationRevoke"
  | "WavePolicyReplace"
  | "PolicyCancel"
  | "WavePauseSet"
  | "WavePauseRemove"
  | "DecisionArchive"
  | "GroupCreate"
  | "GroupReplace"
  | "ModerationDecide"
  | "WaveCreate"
  | "PtdhGrant.identity"
  | "PtdhGrant.wallet"
  | "PtdhGrant.many"
  | "PtdhRevoke"
  | "PtdhRevoke.one"
  | "PtdhEndSet"
  | "PtdhRate.rep"
  | "PtdhRate.nic"
  | "PtdhRate.waveRep"
  | "PtdhRate.waveRepNoCategory";

export interface BodyResult {
  /** The sentence variant, e.g. `RatingSet.rep` or `HandleClaim.first`. */
  readonly title: NetworkTitle;
  readonly summary: Summary;
  readonly grant?: NetworkGrant;
  readonly recipient?: Hex;
  readonly joining?: Hex;
  readonly delegation?: NetworkDelegation;
  readonly wave?: NetworkWavePolicy;
  readonly decisionAdmin?: NetworkDecisionAdmin;
  readonly proxyTdh?: NetworkProxyTdh;
}

export interface NetworkHeader {
  readonly ruleVersion: bigint;
  /** The identity the change is for; null for principal zero. */
  readonly principal: Hex | null;
  readonly nonceLane: bigint;
  readonly maxFee: bigint;
  readonly notBefore: bigint;
  readonly expiresAt: bigint;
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

/**
 * What a decision's pause, resume or archive signs, for the page's check
 * against the decision: a pause's settings version and start (ms), the
 * pause a resume removes and its version, an archive's settings version.
 */
export type NetworkDecisionAdmin =
  | {
      readonly action: "pause";
      readonly decisionId: Hex;
      readonly expectedConfigVersion: number;
      readonly start: bigint;
    }
  | {
      readonly action: "resume";
      readonly decisionId: Hex;
      readonly pauseId: number;
      readonly pauseVersion: number;
    }
  | {
      readonly action: "archive";
      readonly decisionId: Hex;
      readonly expectedConfigVersion: number;
    };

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

/** One holder of a proxy TDH grant: an identity, or a wallet on its own. */
export interface NetworkProxyTdhHolder {
  readonly kind: "identity" | "wallet";
  /** The identity's id, or the wallet's address (lower case). */
  readonly id: Hex;
  /** The proxy TDH it holds, in whole TDH. */
  readonly amount: bigint;
}

/** What a proxy TDH grant covers, as signed (`GrantScope`). */
export interface NetworkProxyTdhScope {
  readonly flags: number;
  readonly categories: readonly Hex[];
  readonly repWaves: readonly Hex[];
  readonly waves: readonly Hex[];
  readonly decisions: readonly Hex[];
}

/**
 * A proxy TDH change, for the page's rows: a grant's holders, what it
 * covers and its end day, or the grants an end names.
 */
export type NetworkProxyTdh =
  | {
      readonly kind: "grant";
      readonly holders: readonly NetworkProxyTdhHolder[];
      readonly scope: NetworkProxyTdhScope;
      /** A TDH day: a UTC day number from 1 January 1970. */
      readonly endDay: number;
    }
  | {
      readonly kind: "expiry";
      readonly grantId: Hex;
      readonly endDay: number;
    }
  | {
      readonly kind: "rate";
      readonly grantId: Hex;
      readonly target: Hex;
    }
  | {
      readonly kind: "end";
      readonly grantIds: readonly Hex[];
    };
