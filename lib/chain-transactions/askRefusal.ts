import { ChainOperationError } from "@/lib/chain-identity/operation";

import type { DraftAsk } from "./draftAsk";
import { SIGNED_OPS } from "./signedOps";
import { whole } from "./typedValues";

/**
 * The asks the page refuses before any draft (`askProblems`), and the
 * error it throws for one before its draft request (`refuseBeforeDraft`).
 *
 * Part of the draft check: only lib/chain-transactions/ imports it; a
 * screen imports checkedDraft or flow.
 */

/**
 * The refusal of an ask that more than the signer's own key signs, until
 * the page checks a draft's signature entries against the ask's.
 */
export const MORE_SIGNERS_PROBLEM =
  "this page can't yet sign a change that needs a signature other than this wallet's own";

/** The refusal of an ask at another version than the page's codec writes. */
export const OTHER_VERSION_PROBLEM =
  "this page doesn't sign that version of this change";

/**
 * The refusal of an ask for a form a variant body's action picks
 * (signedOps.ts `pair`) whose body carries another action.
 */
export const OTHER_ACTION_PROBLEM =
  "it carries another kind of change than this form signs";

/** Whether `ask` names any key but the signer's own. */
const moreSigners = (ask: DraftAsk): boolean =>
  ask.member !== undefined ||
  ask.signers !== undefined ||
  ask.cosigners !== undefined ||
  ask.mergeSources !== undefined;

/** Plain words for an ask the page won't sign, refused before its draft. */
const REFUSED_WORDS =
  "This page can't sign this change. Nothing was sent to the 6529 Network.";

/** Whether `ask`'s body carries the action its form signs, where one does. */
function sameAction(ask: DraftAsk): boolean {
  const { pair } = SIGNED_OPS[ask.opType];
  return (
    pair === undefined ||
    (whole(ask.body["opType"]) === BigInt(pair[0]) &&
      whole(ask.body["opVersion"]) === BigInt(pair[1]))
  );
}

/**
 * The problem with `ask` itself, before any draft: an operation the page
 * doesn't sign, a key besides the signer's own, another version than the
 * page's codec writes, or another action than its form signs. Empty when
 * the page may draft it.
 */
export function askProblems(ask: DraftAsk): string[] {
  if (!Object.hasOwn(SIGNED_OPS, ask.opType)) {
    return ["this page doesn't sign that kind of change"];
  }
  if (moreSigners(ask)) {
    return [MORE_SIGNERS_PROBLEM];
  }
  if (ask.opVersion !== SIGNED_OPS[ask.opType].codec.opVersion) {
    return [OTHER_VERSION_PROBLEM];
  }
  if (!sameAction(ask)) {
    return [OTHER_ACTION_PROBLEM];
  }
  return [];
}

/**
 * Throws for an ask the check refuses without a draft (`askProblems`),
 * before its draft request, so nothing is asked of the node for a change
 * the page won't sign: a ChainOperationError "draft_mismatch" whose
 * `values.detail` is the problem.
 */
export function refuseBeforeDraft(ask: DraftAsk): void {
  const [problem] = askProblems(ask);
  if (problem !== undefined) {
    throw new ChainOperationError(
      "draft_mismatch",
      REFUSED_WORDS,
      "DRAFT_REFUSED",
      { detail: problem, problems: problem }
    );
  }
}
