import { toast, type Id } from "react-toastify";
import {
  showAppToast,
  type AppToastInput,
} from "@/components/utils/toast/AppToast";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import "@/i18n/namespaces/transactions";
import type { ChainRatingStage } from "@/lib/chain-identity/ratingWriter";

/** What a REP or NIC rating on its way to a block shows. */
export interface ChainRatingProgress {
  /** The rating reached this step. */
  readonly stage: (stage: ChainRatingStage) => void;
  /** The rating is in a block or stopped: the caller says which. */
  readonly stop: () => void;
}

const stageToast = (
  locale: SupportedLocale,
  stage: ChainRatingStage
): AppToastInput => {
  const base = { type: "info", autoClose: false } as const;
  switch (stage) {
    case "wallet":
      return {
        ...base,
        title: t(locale, "chainIdentity.waves.vote.stage.wallet"),
      };
    case "sending":
      return {
        ...base,
        title: t(locale, "chainIdentity.waves.vote.stage.sending"),
      };
    case "waiting":
      return {
        ...base,
        title: t(locale, "chainIdentity.waves.decision.stage.pending"),
        description: t(locale, "transactions.state.waiting"),
      };
  }
};

function dismissProgress(id: Id) {
  try {
    toast.dismiss(id);
  } catch {
    // A notification failure must not change the rating's result.
  }
}

/**
 * One toast per rating that follows it: waiting for the wallet, signed and
 * being sent, then sent with how long a block usually takes. Each step takes
 * the last one's place. A toast that can't show never stops the rating,
 * which may already be sent.
 */
export function startChainRatingProgress(
  locale: SupportedLocale
): ChainRatingProgress {
  let shown: Id | null = null;
  const stop = () => {
    const id = shown;
    shown = null;
    if (id !== null) dismissProgress(id);
  };
  return {
    stage: (stage) => {
      try {
        stop();
        const id = showAppToast(stageToast(locale, stage));
        shown = id;
        // When all five slots are full, dismiss cannot reach queued toasts.
        // Retire only this stage if it first appears after it has ended.
        if (!toast.isActive(id)) {
          const unsubscribe = toast.onChange((item) => {
            if (item.id !== id || item.status !== "added") return;
            unsubscribe();
            if (shown !== id) dismissProgress(id);
          });
        }
      } catch {
        // No toast.
      }
    },
    stop,
  };
}
