import type { E2eeEngine } from "@/lib/e2ee/types";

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
