import { useContext } from "react";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { AuthContext } from "@/components/auth/Auth";
import {
  chainRatingBlockedText,
  chainRatingFailureText,
} from "@/components/chain-identity/chainErrorMessage";
import {
  ratingSavedToast,
  refreshRatings,
  useChainRatingWriter,
} from "@/components/chain-identity/useChainRatingWriter";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { commonApiPost } from "@/services/api/common-api";

/**
 * Whether a 6529 Network rating was sent and may still land: the page
 * stopped waiting before the chain made it final, or got no answer to the
 * submit. Neither is a refusal.
 */
const isSentNotFinal = (error: unknown): boolean =>
  error instanceof ChainOperationError && error.reason === "timeout";

/**
 * How the Grant Rep form saves a REP rating: on the 6529 Network once its
 * flows are on and the switch-on has passed, where the rating carries its
 * own signature, else through 6529.io's API after the site's sign-in. Also
 * the failure toast's text for each way, the heading and text for a save
 * that didn't complete, and the text for a rating the 6529 Network won't
 * take.
 */
export function useGrantRepWrite(profile: ApiIdentity) {
  const locale = useBrowserLocale();
  const { requestAuth } = useContext(AuthContext);
  const chainWrite = useChainRatingWriter();
  const sentNotFinal = (error: unknown): boolean =>
    !!chainWrite && isSentNotFinal(error);

  return {
    write: async ({
      amount,
      category,
    }: {
      amount: number;
      category: string;
    }) =>
      chainWrite
        ? await chainWrite({ matter: "REP", profile, category, amount })
        : await commonApiPost<{ amount: number; category: string }, void>({
            endpoint: `profiles/${profile.query ?? ""}/rep/rating`,
            body: { amount, category },
          }),
    // On the 6529 Network the rating carries its own signature.
    signIn: async (): Promise<{ success: boolean }> =>
      chainWrite ? { success: true } : await requestAuth(),
    failureToast: (error: unknown, siteMessage: string) =>
      chainWrite
        ? { description: chainRatingFailureText(locale, error) }
        : {
            description: t(locale, "rep.categories.grant.toast.tryAgain"),
            details: getToastErrorDetails(error, siteMessage),
          },
    /**
     * A save that didn't complete, as the form says it: sent and not final
     * yet, or not saved, with the reason. Never the category-name heading:
     * the category was already checked when it was chosen.
     */
    saveOutcome: (error: unknown, siteMessage: string) => {
      const pending = sentNotFinal(error);
      return {
        pending,
        title: t(
          locale,
          pending
            ? "rep.categories.grant.outcome.sentNotFinal"
            : "rep.categories.grant.toast.updateFailed"
        ),
        message: chainWrite
          ? chainRatingFailureText(locale, error)
          : siteMessage,
      };
    },
    blockedText: (chainError: unknown) =>
      chainRatingBlockedText(locale, chainError),
    // On the 6529 Network: final in a few minutes, and 6529.io's REP
    // refreshes once the rating's block is final.
    savedToast: (title: string) =>
      ratingSavedToast(locale, title, chainWrite !== null),
    refresh: (refresh: () => Promise<unknown>) =>
      refreshRatings(chainWrite !== null, refresh),
  };
}
