import {
  chainErrorMessage,
  ledgerMismatchMessage,
} from "@/components/chain-identity/chainErrorMessage";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import { ChainGatewayError } from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { isUserRejection } from "@/lib/provenance-governance/wallet";
import { refusalKey } from "@/lib/chain-transactions/records";
import type { Say } from "@/lib/chain-transactions/send";
import { refusalOf, refusalWords } from "@/lib/chain-transactions/status";

/** A submit the gateway may still have taken: no answer, or a gateway error. */
export const unanswered = (error: unknown): boolean =>
  error instanceof ChainGatewayError &&
  (error.status === 0 || error.status >= 502);

/**
 * The chain's refusal in words: a transfer's or a claim's own, or, for
 * any other operation (`{ op }`, by its name), its record's words for
 * that refusal, else the shared ones (records/index.ts refusalKey).
 */
function refusalSay(
  error: unknown,
  kind: "send" | "claim" | { readonly op: string }
): Say | null {
  if (typeof kind === "string") {
    return refusalWords(error, kind);
  }
  const key = refusalKey(kind.op, refusalOf(error));
  return key === null ? null : { tone: "bad", key };
}

/** Why a change didn't go out, in one sentence. */
export function signErrorText(
  locale: SupportedLocale,
  error: unknown,
  kind: "send" | "claim" | { readonly op: string }
): string {
  if (isUserRejection(error)) {
    return (
      ledgerMismatchMessage(locale, error) ?? t(locale, "transactions.declined")
    );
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
  const words = refusalSay(error, kind);
  if (words !== null) {
    return t(locale, words.key, words.values ?? {});
  }
  return chainErrorMessage(locale, error) ?? t(locale, "transactions.error");
}
