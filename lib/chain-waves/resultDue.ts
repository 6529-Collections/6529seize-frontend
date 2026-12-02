import { ChainOperationError } from "@/lib/chain-identity/operation";

/**
 * What a vote, an entry or a withdrawal is refused with while its
 * decision's result is due and not counted yet: the chain's 0x2601
 * RESULT_PENDING, or this site's check before anything is signed.
 */
export const RESULT_DUE_REFUSAL =
  "This decision's result is due and not counted yet. Anyone in the wave can count it with Settle result. Votes and entries open again once it's counted.";

/**
 * The refusal before anything is signed. It carries the chain's name, so
 * the page words it and offers Settle result as for the chain's own.
 */
export const resultDueRefusal = (): ChainOperationError =>
  new ChainOperationError("rejected", RESULT_DUE_REFUSAL, "RESULT_PENDING");
