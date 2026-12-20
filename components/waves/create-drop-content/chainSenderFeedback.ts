import "@/i18n/namespaces/chain-identity";
import "@/i18n/namespaces/wave-chain-settings";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { chainRefusalName } from "@/components/chain-identity/chainErrorMessage";
import {
  chainWriteDetails,
  chainWriteFailure,
} from "@/components/chain-waves/chainWavesErrorMessage";
import { formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import {
  MAX_OPEN_POLLS,
  MAX_POLL_OPTION_LENGTH,
  MAX_POLL_OPTIONS,
  MIN_POLL_OPTIONS,
} from "@/lib/chain-waves/pollOps";

const entryRefusals = new Map<string, MessageKey>([
  ["NOT_FOUND", "chainIdentity.waves.settle.refused.NOT_FOUND"],
  ["DECISION_NOT_OPEN", "chainIdentity.waves.entry.refused.notTaking"],
  ["PARTICIPATION_CLOSED", "chainIdentity.waves.entry.refused.notTakingNow"],
  ["NOT_ELIGIBLE", "chainIdentity.waves.entry.refused.notEligible"],
  ["ENTRY_LIMIT", "chainIdentity.waves.entry.refused.limit"],
  ["ACTIVE_ENTRY_LIMIT", "chainIdentity.waves.entry.refused.activeLimit"],
  ["STALE_VERSION", "chainIdentity.waves.entry.refused.stale"],
  ["RESULT_PENDING", "chainIdentity.waves.entry.refused.resultPending"],
  ["WAVE_CLOSED", "waves.chainSettings.refusal.closed"],
  ["UNKNOWN_OP", "chainIdentity.waves.sender.unsupported"],
]);

const pollRefusals = new Map<string, MessageKey>([
  ["NOT_FOUND", "waves.chainSettings.refusal.chainNotFound"],
  ["WAVE_CLOSED", "chainIdentity.waves.poll.refused.closed"],
  ["NOT_AUTHORIZED_FOR_OBJECT", "chainIdentity.waves.poll.refused.manager"],
  ["STALE_VERSION", "chainIdentity.waves.poll.refused.stale"],
  ["POLL_LIMIT", "chainIdentity.waves.poll.refused.limit"],
  ["POLL_COUNT_UNVERIFIED", "wavesMove.pollCountUnverified"],
  ["UNKNOWN_OP", "chainIdentity.waves.sender.unsupported"],
]);

// Local checks in entryGateway, entryWriters and pollWriters return complete
// sentences without a refusal code. Translate only these exact site messages.
// Unknown messages and the errors passed back to the caller stay intact.
const siteMessages = [
  "waves.chainSettings.refusal.noIdentity",
  "waves.chainSettings.refusal.chainNotFound",
  "chainIdentity.waves.settle.refused.NOT_FOUND",
  "chainIdentity.waves.sender.unsupported",
  "chainIdentity.waves.entry.refused.poll",
  "chainIdentity.waves.entry.refused.notTakingNow",
  "chainIdentity.waves.entry.refused.resultPending",
  "chainIdentity.waves.entry.refused.tooManyDecisions",
  "chainIdentity.waves.entry.refused.notTakingOnNetwork",
  "chainIdentity.waves.entry.refused.notMember",
  "chainIdentity.waves.entry.refused.singleEntry",
  "chainIdentity.waves.entry.refused.wrongWave",
  "chainIdentity.waves.entry.refused.noOpenDecision",
  "chainIdentity.waves.entry.refused.multipleOpen",
  "chainIdentity.waves.poll.refused.desktop",
  "chainIdentity.waves.poll.refused.choices",
  "chainIdentity.waves.poll.refused.length",
  "chainIdentity.waves.poll.refused.duplicate",
  "chainIdentity.waves.poll.refused.early",
  "chainIdentity.waves.poll.refused.late",
  "chainIdentity.waves.poll.refused.closed",
  "chainIdentity.waves.poll.refused.manager",
  "chainIdentity.waves.poll.refused.limit",
  "chainIdentity.waves.poll.refused.tdhMissing",
  "chainIdentity.waves.poll.refused.tdhDue",
  "chainIdentity.waves.poll.refused.tooLong",
  "chainIdentity.waves.poll.refused.lateDraft",
] as const satisfies readonly MessageKey[];

function sentence(locale: SupportedLocale, key: MessageKey): string {
  switch (key) {
    case "chainIdentity.waves.poll.refused.choices":
      return t(locale, key, {
        min: formatInteger(locale, MIN_POLL_OPTIONS),
        max: formatInteger(locale, MAX_POLL_OPTIONS),
      });
    case "chainIdentity.waves.poll.refused.length":
      return t(locale, key, {
        max: formatInteger(locale, MAX_POLL_OPTION_LENGTH),
      });
    case "chainIdentity.waves.poll.refused.limit":
      return t(locale, key, { max: formatInteger(locale, MAX_OPEN_POLLS) });
    default:
      return t(locale, key);
  }
}

export function senderMessage(
  locale: SupportedLocale,
  message: string
): string {
  if (locale === "en-US" || message === "") return message;
  const key = siteMessages.find(
    (candidate) => sentence("en-US", candidate) === message
  );
  if (key !== undefined) return sentence(locale, key);

  const limit = /\d+/.exec(message)?.[0];
  const countKey = "chainIdentity.waves.entry.refused.entryCount";
  if (
    limit !== undefined &&
    Number.isSafeInteger(Number(limit)) &&
    t("en-US", countKey, { limit }) === message
  ) {
    return t(locale, countKey, { limit: formatInteger(locale, Number(limit)) });
  }
  return message;
}

export function senderFailure(
  locale: SupportedLocale,
  error: unknown,
  write: "entry" | "poll"
): string {
  const keys = write === "entry" ? entryRefusals : pollRefusals;
  const reason = chainWriteFailure(locale, error, "", write, (name) => {
    const key = keys.get(name);
    return key === undefined ? undefined : sentence(locale, key);
  });
  return senderMessage(locale, reason);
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
