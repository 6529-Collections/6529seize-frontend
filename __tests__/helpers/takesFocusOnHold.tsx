import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import {
  countHoldsSnapshot,
  subscribeCountHolds,
} from "@/lib/chain-waves/countHolds";

/**
 * A field that takes focus once a count is held, in the same commit that
 * takes the count button away, as another part of a page might.
 */
export function TakesFocusOnHold() {
  const holds = useSyncExternalStore(
    subscribeCountHolds,
    countHoldsSnapshot,
    () => null
  );
  const field = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (holds !== null) {
      field.current?.focus();
    }
  }, [holds]);
  return <input ref={field} aria-label="Note" />;
}
