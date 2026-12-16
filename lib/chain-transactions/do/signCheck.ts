import "@/i18n/namespaces/transactions";
import type { ChainTypedData } from "@/lib/chain-identity/gateway";

import type { DraftCheckContext } from "../draftAsk";

import {
  isSay,
  type DoBody,
  type DoContext,
  type DoEntry,
  type DoFound,
  type DoSay,
} from "./entry";

/**
 * An entry's last look before the wallet is asked to sign (entry.ts
 * `DoEntry.beforeSign`). The screen runs it on the typed data of a draft
 * that has passed checkedDraft.ts, and asks the wallet only when it comes
 * back "sign". It fails closed: nothing is signed unless the entry says,
 * with null, that nothing stands in the way.
 */

/**
 * What it came to:
 * - sign: the entry has no beforeSign, or it gave null;
 * - refused: its words, and nothing is signed;
 * - unchecked: it threw, gave something that is neither null nor words,
 *   or gave an answer that couldn't be read, so the screen says it
 *   couldn't check the draft, and nothing is signed.
 */
type SignAnswer =
  | { readonly kind: "sign" }
  | { readonly kind: "refused"; readonly say: DoSay }
  | { readonly kind: "unchecked"; readonly say: DoSay };

/** What the screen has at Sign, for the entry's look. */
interface SignLook {
  /** The checked draft's typed data, as the wallet shows it. */
  readonly typedData: ChainTypedData;
  readonly body: DoBody;
  readonly reads: unknown;
  readonly ctx: DoContext;
  readonly found: DoFound;
  /** The context the draft was checked with (checkedDraft.ts). */
  readonly checked: Pick<DraftCheckContext, "mostFee" | "clock">;
}

const SIGN: SignAnswer = { kind: "sign" };
const UNCHECKED: SignAnswer = {
  kind: "unchecked",
  say: { words: "transactions.doSign.unchecked" },
};

/** The entry's beforeSign on the draft's typed data. */
export function signCheck(
  entry: Pick<DoEntry, "beforeSign">,
  look: SignLook
): SignAnswer {
  if (entry.beforeSign === undefined) {
    return SIGN;
  }
  const { typedData, body, reads, ctx, found, checked } = look;
  try {
    const answer: unknown = entry.beforeSign(
      typedData,
      body,
      reads,
      { ...ctx, mostFee: checked.mostFee, now: checked.clock },
      found
    );
    if (answer === null) {
      return SIGN;
    }
    // Inside the try: reading an answer that throws is an unchecked one.
    return isSay(answer) ? { kind: "refused", say: answer } : UNCHECKED;
  } catch {
    return UNCHECKED;
  }
}
