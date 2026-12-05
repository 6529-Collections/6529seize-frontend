import { getNodeEnv } from "@/config/env";
import type {
  PendingSigningDecision,
  SigningDecision,
} from "./signing-decision";

/**
 * The queue of writes waiting on a signing decision, kept small because
 * every page loads it: the prompt host subscribes here at app start, while
 * the code that asks (./signing-decision) and the prompts themselves load
 * with the first write that needs them.
 */

type QueuedDecision = PendingSigningDecision & {
  readonly resolve: (decision: SigningDecision) => void;
};

let queue: readonly QueuedDecision[] = [];
/** Stable snapshot of the head of the queue, for useSyncExternalStore. */
let current: PendingSigningDecision | null = null;
/** The one host that shows prompts; later hosts stay inert. */
let activeHostId: string | null = null;
const listeners = new Set<() => void>();
const unavailableListeners = new Set<() => void>();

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

export function enqueueSigningDecision(entry: QueuedDecision): void {
  queue = [...queue, entry];
  emit();
}

/** Continues every waiting write that matches with the decision. */
export function settleSigningDecisions(
  matches: (entry: PendingSigningDecision) => boolean,
  decision: SigningDecision
): void {
  const settled = queue.filter(matches);
  if (settled.length === 0) {
    return;
  }
  queue = queue.filter((entry) => !matches(entry));
  emit();
  for (const entry of settled) {
    entry.resolve(decision);
  }
}

/** Answers a pending prompt. Unknown or settled ids are ignored. */
export function resolveSigningDecision(
  id: number,
  decision: SigningDecision
): void {
  settleSigningDecisions((entry) => entry.id === id, decision);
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
