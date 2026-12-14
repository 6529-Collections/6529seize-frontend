import type { MoneyOpName } from "./ops";

/**
 * The money operations whose bodies this client encodes but that no
 * screen offers yet. The 6529 Network has no read of a wallet's delayed
 * payments (PAYMENT_HOLD) or of what its awards hold and how they are
 * paid (AWARD_DELIVERY_SET, AWARD_CLAIM). Without one, a screen could not
 * show what a signature would change, nor offer only what the chain would
 * take.
 */
export const NOT_RUN_YET: ReadonlySet<MoneyOpName> = new Set<MoneyOpName>([
  "PAYMENT_HOLD",
  "AWARD_DELIVERY_SET",
  "AWARD_CLAIM",
]);

/** Whether a screen may offer `op` now. */
export const mayOffer = (op: MoneyOpName): boolean => !NOT_RUN_YET.has(op);
