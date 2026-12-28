import "@/i18n/namespaces/chain-identity";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { chainRefusalName } from "@/components/chain-identity/chainErrorMessage";
import {
  chainWriteDetails,
  chainWriteFailure,
  senderMessage,
} from "@/components/chain-waves/chainWavesErrorMessage";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";

export { senderMessage };

export function senderFailure(
  locale: SupportedLocale,
  error: unknown,
  write: "entry" | "poll"
): string {
  return chainWriteFailure(locale, error, "", write, (name) =>
    write === "poll" && name === "POLL_COUNT_UNVERIFIED"
      ? t(locale, "wavesMove.pollCountUnverified")
      : undefined
  );
}

// Inspect the writer's original refusal, never a translated sentence. A
// count that cannot be checked is also refused before any signature.
export function pollRefusedBeforeSigning(error: unknown): boolean {
  return (
    chainRefusalName(error) === "POLL_COUNT_UNVERIFIED" ||
    (error instanceof ChainOperationError &&
      error.reason === "rejected" &&
      error.resultName === null &&
      /Nothing was (?:signed|sent)\./.test(error.message))
  );
}

export function senderDetails(
  locale: SupportedLocale,
  error: unknown
): string | undefined {
  const details = chainWriteDetails(error);
  const key = "chainIdentity.waves.sender.walletError";
  return details === t("en-US", key) ? t(locale, key) : details;
}
