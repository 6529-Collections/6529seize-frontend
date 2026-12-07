import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { ChainOperationError } from "@/lib/chain-identity/operation";

/**
 * Whether a part of the page knows where its wave's writes go. "known": the
 * wave's own word decides (or nothing is held for the move). "checking": the
 * wave says nothing and is being read before any write goes anywhere.
 * "unavailable": it couldn't be read, so writes are refused. Only a scope that
 * reads its wave says anything but "known"; display keeps its own rule.
 */
export type WavesMoveWriteCheck = "known" | "checking" | "unavailable";

/**
 * The refusal of a vote, entry or withdrawal while its wave's part in the
 * move isn't confirmed: thrown before anything is signed or sent, worded
 * as this site's own refusals are.
 */
export function wavesMoveWriteRefusal(
  locale: SupportedLocale,
  check: Exclude<WavesMoveWriteCheck, "known">
): ChainOperationError {
  return new ChainOperationError(
    "rejected",
    t(
      locale,
      check === "checking"
        ? "wavesMove.writeCheck.checking"
        : "wavesMove.writeCheck.unavailable"
    )
  );
}
