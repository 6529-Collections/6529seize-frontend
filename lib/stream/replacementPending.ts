import type { Hex, Transaction } from "viem";

/** A hint from the waiter's same-nonce search, never evidence of displacement. */
export class ReplacementPending extends Error {
  constructor(
    readonly original: Pick<Transaction, "hash" | "from" | "to" | "input" | "value" | "nonce" | "chainId">,
    readonly candidate: Hex,
  ) {
    super("Waiting for the replacement receipt");
  }
}
