import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import "@/i18n/namespaces/wave-art-submission";
import type { ChainEntryStage } from "@/lib/chain-waves/entryWriters";
import { inBlockWords } from "@/lib/chain-waves/inBlockWords";

/** What the form shows while an entry is on its way to the 6529 Network. */
const CHAIN_STAGE_KEY: Record<
  Exclude<ChainEntryStage, "in_block" | "waiting">,
  MessageKey
> = {
  preparing: "chainIdentity.waves.entry.preparing",
  wallet: "chainIdentity.waves.vote.stage.wallet",
  sending: "chainIdentity.waves.vote.stage.sending",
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
  return t(locale, CHAIN_STAGE_KEY[stage]);
};

/** Only translate a pending status when it matches the writer's exact notice. */
export function chainPendingLabel(
  locale: SupportedLocale,
  message: string,
  editing: boolean
): string {
  const key = editing
    ? "waves.artSubmission.upload.editPending"
    : "chainIdentity.waves.entry.pending";
  return message === t(DEFAULT_LOCALE, key) ? t(locale, key) : message;
}
