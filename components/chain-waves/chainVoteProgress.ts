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
  /** The vote of `amount` is in a block, or already was the vote. */
  readonly done: (
    result: ChainVoteResult,
    dropId: string,
    amount: number
  ) => void;
  /** The vote stopped: the caller says why. */
  readonly stop: () => void;
}

const STAGE_KEY = {
  wallet: "chainIdentity.waves.vote.stage.wallet",
  sending: "chainIdentity.waves.vote.stage.sending",
} as const;

/**
 * The toast the last vote showed: every vote shows one at a time, so votes
 * sent one after another (taking back several at once) don't queue a toast
 * each.
 */
let lastShown: Id | null = null;

/**
 * One toast per vote that follows it: waiting for the wallet, sent, then
 * in (or taken back), with the note until its block is final and the
 * reminder that voting again replaces the vote. Each step takes the last
 * one's place.
 */
export function startChainVoteProgress(
  locale: SupportedLocale
): ChainVoteProgress {
  let shown: Id | null = null;
  let current: ChainVoteStage | null = null;
  const show = (input: AppToastInput) => {
    if (lastShown !== null) {
      toast.dismiss(lastShown);
    }
    shown = showAppToast(input);
    lastShown = shown;
  };
  const again = t(locale, "chainIdentity.waves.vote.again");
  const note = inBlockWords(locale).note;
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
    done: (result, dropId, amount) => {
      if (result === "sent" && amount === 0) {
        show({
          type: "success",
          title: t(locale, "chainIdentity.waves.vote.removed"),
          description: note,
        });
        return;
      }
      if (result === "sent") {
        show({
          type: "success",
          title: t(locale, "chainIdentity.waves.vote.in"),
          description: `${note} ${again}`,
        });
        return;
      }
      // Already the vote: the note too while that vote's block isn't final.
      const shownStage = voteStageOf(dropId);
      const waiting =
        shownStage?.stage === "in_block" && shownStage.amount === amount;
      show({
        type: "info",
        title: t(locale, "chainIdentity.waves.vote.already"),
        description: waiting ? `${note} ${again}` : again,
      });
    },
    stop: () => {
      if (shown === null) {
        return;
      }
      toast.dismiss(shown);
      if (lastShown === shown) {
        lastShown = null;
      }
      shown = null;
    },
  };
}
