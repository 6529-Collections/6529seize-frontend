import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/e2ee-pq";
import type { E2eeEngine, E2eePqState } from "@/lib/e2ee/types";

/** Catch changes between the initial render and subscribing, too. */
export function observePqState(
  engine: E2eeEngine,
  listener: (state: ReturnType<E2eeEngine["getPqState"]>) => void
) {
  const check = () => listener(engine.getPqState());
  const stop = engine.subscribe(check);
  check();
  return stop;
}

export function isStaleOptIn(
  pq: E2eePqState | null,
  acceptedId: string | null,
  errorKey: MessageKey | null,
  signing: boolean
): boolean {
  if (acceptedId !== null && pq?.enrolmentId === acceptedId) {
    return false;
  }
  if (pq?.enrolmentEnabled !== true || pq.thisDevice.keyConflict) {
    return true;
  }
  // Allow the signing response to explain a mismatch without offering retry.
  if (errorKey === "e2ee.pq.error.badResponse") {
    return false;
  }
  return pq.enrolled && (!signing || pq.enrolmentId !== null);
}
