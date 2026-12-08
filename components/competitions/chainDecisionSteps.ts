import "@/i18n/namespaces/chain-identity";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { ChainEntryStage } from "@/lib/chain-waves/entryWriters";

/** Where one step stands. */
export type StepStage =
  | "idle"
  | ChainEntryStage
  | "final"
  | "failed"
  | "lapsed"
  | "pending"
  | "error";

/** The words a step's line shows for where it stands. */
export function stageWords(locale: SupportedLocale, stage: StepStage): string {
  switch (stage) {
    case "idle":
      return t(locale, "chainIdentity.waves.decision.stage.idle");
    case "preparing":
      return t(locale, "chainIdentity.waves.decision.stage.preparing");
    case "wallet":
      return t(locale, "chainIdentity.waves.decision.stage.wallet");
    case "sending":
      return t(locale, "chainIdentity.waves.decision.stage.sending");
    case "waiting":
      return t(locale, "chainIdentity.waves.decision.stage.waiting");
    case "in_block":
      return t(locale, "chainIdentity.waves.decision.stage.inBlock");
    case "final":
      return t(locale, "chainIdentity.waves.decision.stage.final");
    case "lapsed":
      return t(locale, "chainIdentity.waves.decision.stage.notKept");
    case "pending":
      return t(locale, "chainIdentity.waves.decision.stage.pending");
    case "failed":
    case "error":
      return t(locale, "chainIdentity.waves.decision.stage.failed");
  }
}
