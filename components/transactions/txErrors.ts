import { chainErrorMessage } from "@/components/chain-identity/chainErrorMessage";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import { ChainGatewayError } from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { isUserRejection } from "@/lib/provenance-governance/wallet";
import { refusalWords } from "@/lib/chain-transactions/status";

/** A submit the gateway may still have taken: no answer, or a gateway error. */
export const unanswered = (error: unknown): boolean =>
  error instanceof ChainGatewayError &&
  (error.status === 0 || error.status >= 502);

/** Why a transfer or a claim didn't go out, in one sentence. */
export function signErrorText(
  locale: SupportedLocale,
  error: unknown,
  kind: "send" | "claim"
): string {
  if (isUserRejection(error)) {
    return t(locale, "transactions.declined");
  }
  if (error instanceof ChainOperationError) {
    if (error.reason === "draft_mismatch") {
      if (error.resultName === "CLOCK") {
        return t(locale, "transactions.clock", {
          minutes: error.values["minutes"] ?? "10",
        });
      }
      // Refused before any draft: the network doesn't take it yet.
      return error.resultName === "NOT_YET"
        ? t(locale, "transactions.notYet")
        : t(locale, "transactions.mismatch");
    }
    if (error.reason === "signer_mismatch") {
      return t(locale, "transactions.switchWallet", {
        wallet: error.values["wallet"] ?? "",
      });
    }
  }
  const words = refusalWords(error, kind);
  if (words !== null) {
    return t(locale, words.key, words.values ?? {});
  }
  return chainErrorMessage(locale, error) ?? t(locale, "transactions.error");
}
