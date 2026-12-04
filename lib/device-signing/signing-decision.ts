import {
  enqueueSigningDecision,
  getActiveSigningDecisionHost,
  resolveSigningDecision,
  settleSigningDecisions,
} from "./signing-decision-store";

export {
  getActiveSigningDecisionHost,
  getCurrentSigningDecision,
  registerSigningDecisionHost,
  reportSigningUnavailable,
  resolveSigningDecision,
  subscribeToSigningDecisions,
  subscribeToSigningUnavailable,
} from "./signing-decision-store";

/**
 * When a write that this browser is expected to sign cannot be signed, the
 * write waits here for the user's explicit choice. A single host component
 * (SignedWriteDecisionHost) shows the prompts one at a time. The queue lives
 * in ./signing-decision-store, which every page loads; this module loads
 * with the code that signs a write.
 */

/** What the user did, named in the prompt. */
export type SignedWriteAction = "post" | "edit" | "delete" | "react";

/** Why a write that was expected to be signed is not (yet) signed. */
export type SigningFailureReason =
  /** Signing did not finish within the budget. */
  | "timeout"
  /** The cross-tab key lock could not be taken. */
  | "lock"
  /** IndexedDB failed while reading or updating the key record. */
  | "storage-error"
  /** WebCrypto failed to sign. */
  | "crypto-error"
  /** 6529.io rejected the signature; the grant can still sign. */
  | "rejected"
  /**
   * 6529.io did not accept device signatures at all (for example after a
   * backend rollback); the grant can still sign.
   */
  | "unsupported"
  /** The grant can no longer sign (revoked, expired, unknown or gone). */
  | "grant-unusable"
  /**
   * The wave needs this device's signature and the browser has no usable
   * grant: signing in again sets one up, then the write is signed.
   */
  | "setup-required"
  /** The wave needs this device's signature; this browser has no Ed25519. */
  | "browser-unsupported";

export type SigningDecision = "retry" | "unsigned" | "cancel";

/** A write its wave needs signed by this device, with nothing to sign it yet. */
export const isSetupReason = (reason: SigningFailureReason): boolean =>
  reason === "setup-required" || reason === "browser-unsupported";

interface SigningDecisionRequest {
  readonly action: SignedWriteAction;
  readonly reason: SigningFailureReason;
  /**
   * 6529.io refuses this write unless this device signs it (a wave that
   * moved), so the prompt offers no unsigned send.
   */
  readonly signatureRequired?: boolean | undefined;
}

export interface PendingSigningDecision extends SigningDecisionRequest {
  readonly id: number;
}

/**
 * Thrown when the user cancels a write at a signing prompt, or its request is
 * aborted while it waits. Nothing was sent, so callers roll back quietly
 * instead of reporting a failure. Named like a DOM AbortError.
 */
export class SignedWriteCancelledError extends Error {
  constructor() {
    super("The signed write was cancelled");
    this.name = "AbortError";
  }
}

export const isSignedWriteCancelled = (error: unknown): boolean =>
  error instanceof SignedWriteCancelledError;

/** Thrown when no prompt host is mounted, so a write never goes unsigned silently. */
export class SigningDecisionUnavailableError extends Error {
  constructor() {
    super("This write could not be signed and no prompt is available");
    this.name = "SigningDecisionUnavailableError";
  }
}

let nextId = 1;

/**
 * Asks the user how to continue. Resolves "cancel" when the signal aborts.
 * Rejects when no host is mounted.
 */
export function requestSigningDecision(
  request: SigningDecisionRequest,
  signal?: AbortSignal
): Promise<SigningDecision> {
  if (getActiveSigningDecisionHost() === null) {
    return Promise.reject(new SigningDecisionUnavailableError());
  }
  if (signal?.aborted) {
    return Promise.resolve("cancel");
  }
  return new Promise<SigningDecision>((resolve) => {
    const id = nextId++;
    signal?.addEventListener(
      "abort",
      () => resolveSigningDecision(id, "cancel"),
      { once: true }
    );
    enqueueSigningDecision({ ...request, id, resolve });
  });
}

/**
 * Answers every waiting "turn on signed posts" prompt at once: one wallet
 * signature sets up the grant that all of their writes then sign with.
 */
export function resolveSetupRequests(decision: SigningDecision): void {
  settleSigningDecisions(
    (entry) => entry.reason === "setup-required",
    decision
  );
}
