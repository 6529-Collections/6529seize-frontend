import "@/i18n/namespaces/chain-identity";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { ChainDecisionStep } from "@/lib/chain-waves/decisionWriters";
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

/** Where each step stands. */
export type Steps = Readonly<Record<ChainDecisionStep, StepStage>>;

export const IDLE: Steps = { 1: "idle", 2: "idle" };

/**
 * A block held the step, then it didn't stand: refused once final, or its
 * block wasn't kept and its time to go into another passed.
 */
export const fell = (stage: StepStage): boolean =>
  stage === "failed" || stage === "lapsed";

/**
 * Whether step 2 can be sent (again): it hasn't been, it didn't go in, or
 * its block didn't stand while step 1's is final.
 */
export const stepTwoOpen = (steps: Steps): boolean =>
  steps[2] === "idle" ||
  steps[2] === "error" ||
  (steps[1] === "final" && fell(steps[2]));

/** Whether the page is hidden; a step 1 sent isn't read then. */
export const hidden = (): boolean =>
  typeof document !== "undefined" && document.visibilityState === "hidden";
