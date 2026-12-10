import type { SupportedLocale } from "@/i18n/locales";
import type { ChainEntryStage } from "@/lib/chain-waves/entryWriters";
import { inBlockWords } from "@/lib/chain-waves/inBlockWords";

/** What the form shows while an entry is on its way to the 6529 Network. */
const CHAIN_STAGE_LABEL: Record<
  Exclude<ChainEntryStage, "in_block" | "waiting">,
  string
> = {
  preparing: "Getting your entry ready.",
  wallet: "Waiting for your wallet.",
  sending: "Sending to the 6529 Network.",
};

/** The line under the form for where the entry stands. */
export const chainStageLabel = (
  locale: SupportedLocale,
  stage: ChainEntryStage
): string => {
  if (stage === "in_block") {
    return inBlockWords(locale).stageDone;
  }
  if (stage === "waiting") {
    return inBlockWords(locale).stageWaiting;
  }
  return CHAIN_STAGE_LABEL[stage];
};
