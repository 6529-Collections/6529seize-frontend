/**
 * The trades this 6529 Desktop forwards to the browser wallet (it reported
 * this website's market table), set by `loadDesktopTrades` in
 * `capability.ts`. None until then: those trades continue in the browser.
 * Kept apart from the table so a trade sheet can read it without loading
 * the table.
 */
let actions: readonly string[] = [];
const listeners = new Set<() => void>();

/** Whether this 6529 Desktop sends this trade (`buy`, ...) to the wallet. */
export const desktopWalletTrades = (action: string): boolean =>
  actions.includes(action);

/** The trades it sends now (a stable list until it changes). */
export const desktopTradeActions = (): readonly string[] => actions;

export function setDesktopTradeActions(next: readonly string[]): void {
  actions = next;
  for (const listener of listeners) listener();
}

export function subscribeDesktopTrades(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
