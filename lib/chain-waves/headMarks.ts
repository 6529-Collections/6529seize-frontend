/**
 * The drops whose total last rose in a block that isn't final yet, by the
 * head reads this page follows (headBoard.ts). Their totals show the
 * stage on hover and focus.
 */

let marked: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

/** Sets the marked drops; the totals that show them hear the change. */
export function setHeadInBlock(next: ReadonlySet<string>): void {
  if (next.size === marked.size && [...next].every((id) => marked.has(id))) {
    return;
  }
  marked = next;
  for (const listener of [...listeners]) {
    listener();
  }
}

/** Hears the marked drops change; returns the unsubscribe. */
export function subscribeHeadInBlock(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Whether the drop's total last rose in a block not final yet. Marks are
 * kept by lowercase id, as the head reads name drops.
 */
export const isHeadInBlock = (dropId: string): boolean =>
  marked.size > 0 && marked.has(dropId.toLowerCase());
