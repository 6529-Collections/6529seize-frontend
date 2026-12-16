import { ChainOperationError } from "@/lib/chain-identity/operation";

import type { CheckedDraft } from "./checkedDraft";

/** Plain words for a draft that isn't the change asked for. */
export const MISMATCH_WORDS =
  "The 6529 Network prepared something other than what you asked for. Nothing was signed.";

/** A draft refused for `detail`, in the plain words above. */
export const mismatch = (detail: string): ChainOperationError =>
  new ChainOperationError("draft_mismatch", MISMATCH_WORDS, "DRAFT_MISMATCH", {
    detail,
    problems: detail,
  });

/**
 * A change refused before its draft because the 6529 Network doesn't take
 * it yet (`detail`): nothing was drafted, so it has words of its own.
 */
export const notYet = (detail: string): ChainOperationError =>
  new ChainOperationError(
    "draft_mismatch",
    "The 6529 Network doesn't take this kind of change yet. Nothing was signed.",
    "NOT_YET",
    { detail, problems: detail }
  );

/**
 * The drafts checkedDraft returned, each frozen: the only ones the page
 * signs. signAndSubmit (flow.ts) asks assertChecked before the wallet
 * opens, as the 6529 validator app signs only the drafts it checked
 * itself (wallet-api.js CHECKED).
 */
const CHECKED = new WeakSet<CheckedDraft>();

/** Keeps `checked` as a draft the page checked; checkedDraft only. */
export function markChecked<T extends CheckedDraft>(checked: T): T {
  CHECKED.add(checked);
  return checked;
}

/** Throws unless `checked` is a draft checkedDraft returned. */
export function assertChecked(checked: CheckedDraft): void {
  if (!CHECKED.has(checked)) {
    throw mismatch("it wasn't checked");
  }
}
