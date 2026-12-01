import { getNodeEnv } from "@/config/env";

/**
 * When a write that this browser is expected to sign cannot be signed, the
 * write waits here for the user's explicit choice. A single host component
 * (SignedWriteDecisionHost) shows the prompts one at a time.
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

interface QueuedDecision extends PendingSigningDecision {
  readonly resolve: (decision: SigningDecision) => void;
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

let queue: readonly QueuedDecision[] = [];
/** Stable snapshot of the head of the queue, for useSyncExternalStore. */
let current: PendingSigningDecision | null = null;
let nextId = 1;
/** The one host that shows prompts; later hosts stay inert. */
let activeHostId: string | null = null;
const listeners = new Set<() => void>();

const emit = () => {
  const head = queue[0];
  if (head?.id !== current?.id) {
    current = head
      ? {
          id: head.id,
          action: head.action,
          reason: head.reason,
          signatureRequired: head.signatureRequired,
        }
      : null;
  }
  for (const listener of listeners) {
    listener();
  }
};

const settle = (id: number, decision: SigningDecision): void => {
  const entry = queue.find((candidate) => candidate.id === id);
  if (!entry) {
    return;
  }
  queue = queue.filter((candidate) => candidate.id !== id);
  emit();
  entry.resolve(decision);
};

/**
 * Asks the user how to continue. Resolves "cancel" when the signal aborts.
 * Rejects when no host is mounted.
 */
export function requestSigningDecision(
  request: SigningDecisionRequest,
  signal?: AbortSignal
): Promise<SigningDecision> {
  if (activeHostId === null) {
    return Promise.reject(new SigningDecisionUnavailableError());
  }
  if (signal?.aborted) {
    return Promise.resolve("cancel");
  }
  return new Promise<SigningDecision>((resolve) => {
    const id = nextId++;
    queue = [...queue, { ...request, id, resolve }];
    signal?.addEventListener("abort", () => settle(id, "cancel"), {
      once: true,
    });
    emit();
  });
}

/** Answers a pending prompt. Unknown or settled ids are ignored. */
export function resolveSigningDecision(
  id: number,
  decision: SigningDecision
): void {
  settle(id, decision);
}

/**
 * Answers every waiting "sign in again" prompt at once: one sign-in sets up
 * the grant that all of their writes then sign with.
 */
export function resolveSetupRequests(decision: SigningDecision): void {
  const setups = queue.filter((entry) => entry.reason === "setup-required");
  if (setups.length === 0) {
    return;
  }
  queue = queue.filter((entry) => entry.reason !== "setup-required");
  emit();
  for (const entry of setups) {
    entry.resolve(decision);
  }
}

const unavailableListeners = new Set<() => void>();

/**
 * Says that this page couldn't load the code a write needs (after a deploy,
 * or a dropped connection: a failed chunk stays failed until reload). The
 * host tells the user to reload; the write itself is cancelled.
 */
export function reportSigningUnavailable(): void {
  for (const listener of unavailableListeners) {
    listener();
  }
}

export function subscribeToSigningUnavailable(
  listener: () => void
): () => void {
  unavailableListeners.add(listener);
  return () => {
    unavailableListeners.delete(listener);
  };
}

/** The prompt to show now, or null. */
export function getCurrentSigningDecision(): PendingSigningDecision | null {
  return current;
}

export function subscribeToSigningDecisions(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The id of the host that shows prompts, or null when none is mounted. */
export function getActiveSigningDecisionHost(): string | null {
  return activeHostId;
}

/**
 * Makes this host the one that shows prompts until the returned cleanup
 * runs. The first registered host wins: a second host stays inert, so a
 * prompt never renders in two dialogs.
 */
export function registerSigningDecisionHost(hostId: string): () => void {
  if (activeHostId !== null && activeHostId !== hostId) {
    if (getNodeEnv() !== "production") {
      console.warn(
        "A signed-write prompt host is already mounted; this one stays inert."
      );
    }
    return () => undefined;
  }
  activeHostId = hostId;
  emit();
  return () => {
    if (activeHostId === hostId) {
      activeHostId = null;
      emit();
    }
  };
}
