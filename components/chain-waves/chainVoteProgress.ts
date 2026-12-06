import { toast, type Id } from "react-toastify";
import {
  showAppToast,
  type AppToastInput,
} from "@/components/utils/toast/AppToast";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { voteStageOf } from "@/lib/chain-waves/heldWrites";
import { inBlockWords } from "@/lib/chain-waves/inBlockWords";
import type {
  ChainVoteResult,
  ChainVoteStage,
} from "@/lib/chain-waves/writers";

/** What a vote on its way to the 6529 Network shows, from the wallet on. */
export interface ChainVoteProgress {
  /** The wallet is asked, or the vote is sent. */
  readonly stage: (stage: ChainVoteStage) => void;
  /** The vote is in a block, or already was the vote. */
  readonly done: (result: ChainVoteResult, dropId: string) => void;
  /** The vote stopped: the caller says why. */
  readonly stop: () => void;
}

const STAGE_KEY = {
  wallet: "chainIdentity.waves.vote.stage.wallet",
  sending: "chainIdentity.waves.vote.stage.sending",
} as const;

/**
 * One toast per vote that follows it: waiting for the wallet, sent, then
 * in, with the note until its block is final and the reminder that voting
 * again replaces the vote. Each step takes the last one's place.
 */
export function startChainVoteProgress(
  locale: SupportedLocale
): ChainVoteProgress {
  let shown: Id | null = null;
  let current: ChainVoteStage | null = null;
  const show = (input: AppToastInput) => {
    if (shown !== null) {
      toast.dismiss(shown);
    }
    shown = showAppToast(input);
  };
  const again = t(locale, "chainIdentity.waves.vote.again");
  return {
    stage: (stage) => {
      if (stage === current) {
        return;
      }
      current = stage;
      show({
        type: "info",
        message: t(locale, STAGE_KEY[stage]),
        autoClose: false,
      });
    },
    done: (result, dropId) => {
      if (result === "sent") {
        show({
          type: "success",
          title: t(locale, "chainIdentity.waves.vote.in"),
          description: `${inBlockWords(locale).note} ${again}`,
        });
        return;
      }
      // Already the vote: the note too while its block isn't final.
      const waiting = voteStageOf(dropId)?.stage === "in_block";
      show({
        type: "info",
        title: t(locale, "chainIdentity.waves.vote.already"),
        description: waiting ? `${inBlockWords(locale).note} ${again}` : again,
      });
    },
    stop: () => {
      if (shown !== null) {
        toast.dismiss(shown);
        shown = null;
      }
    },
  };
}
