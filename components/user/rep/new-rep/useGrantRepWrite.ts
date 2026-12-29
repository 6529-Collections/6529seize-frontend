import { useContext } from "react";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { AuthContext } from "@/components/auth/Auth";
import {
  chainRatingBlockedText,
  chainRatingFailureText,
  pendingRatingToast,
} from "@/components/chain-identity/chainErrorMessage";
import {
  ratingSavedToast,
  refreshRatings,
  useChainRatingWriter,
} from "@/components/chain-identity/useChainRatingWriter";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/profile-rep";
import { t } from "@/i18n/messages";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import {
  commonApiPost,
  getStructuredApiErrorBody,
  getStructuredApiErrorStatus,
} from "@/services/api/common-api";
import { localizeSanitizedError } from "@/i18n/localizeSanitizedError";
import { sanitizeErrorForUser } from "@/utils/error-sanitizer";

/** Refusals about the connected wallet, not about the rating. */
const WALLET_REFUSALS: ReadonlySet<string | null> = new Set([
  "NO_WALLET",
  "OTHER_IDENTITY_WALLET",
  "WRONG_WALLET",
]);

/**
 * How the Grant Rep form saves a REP rating: on the 6529 Network once its
 * flows are on and the switch-on has passed, where the rating carries its
 * own signature, else through 6529.io's API after the site's sign-in. Also
 * the failure text for each way, and the text for a rating the
 * 6529 Network won't take.
 */
export function useGrantRepWrite(profile: ApiIdentity) {
  const locale = useBrowserLocale();
  const { requestAuth } = useContext(AuthContext);
  const chainWrite = useChainRatingWriter();

  const pendingToast = (error: unknown) =>
    chainWrite ? pendingRatingToast(locale, error) : null;
  const failureField = (error: unknown): "save" | "wallet" =>
    error instanceof ChainOperationError &&
    error.reason === "signer_mismatch" &&
    WALLET_REFUSALS.has(error.resultName)
      ? "wallet"
      : "save";
  const failureDescription = (error: unknown, surface: "inline" | "toast") => {
    // The signer check runs before submission. Only the open dialog can
    // promise that the current draft is still available.
    if (
      chainWrite &&
      surface === "inline" &&
      error instanceof ChainOperationError &&
      error.reason === "signer_mismatch" &&
      error.resultName === "NO_WALLET"
    ) {
      return t(locale, "rep.categories.grant.errors.connectWallet");
    }
    if (chainWrite) return chainRatingFailureText(locale, error);
    const status = getStructuredApiErrorStatus(error);
    if (status === 401)
      return t(locale, "rep.categories.grant.toast.loginRequired");
    if (status === 403)
      return t(locale, "rep.categories.grant.errors.forbidden");
    if (status === 429)
      return t(locale, "rep.categories.grant.errors.rateLimited");
    if (status === 400) {
      const body = getStructuredApiErrorBody(error);
      const message = body?.["error"] ?? body?.["message"];
      if (typeof message === "string" && message.trim()) {
        return localizeSanitizedError(locale, sanitizeErrorForUser(message));
      }
    }
    return t(locale, "rep.categories.grant.errors.unconfirmed");
  };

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
            errorMode: "structured",
          }),
    // On the 6529 Network the rating carries its own signature.
    signIn: async (): Promise<{ success: boolean }> =>
      chainWrite ? { success: true } : await requestAuth(),
    failureField,
    failureDescription,
    isPending: (error: unknown) => pendingToast(error) !== null,
    failureToast: (error: unknown) =>
      pendingToast(error) ?? {
        type: "error" as const,
        title: t(
          locale,
          failureField(error) === "wallet"
            ? "rep.categories.grant.errors.walletTitle"
            : "rep.categories.grant.toast.updateFailed"
        ),
        description: failureDescription(error, "toast"),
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
