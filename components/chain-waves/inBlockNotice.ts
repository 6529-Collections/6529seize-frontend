import { chainFailureText } from "@/components/chain-identity/chainErrorMessage";
import type { AppToastInput } from "@/components/utils/toast/AppToast";
import type { SupportedLocale } from "@/i18n/locales";
import { formatDate } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import {
  isRefusedInBlock,
  type InBlockPhase,
  type InBlockRecord,
} from "@/lib/chain-waves/inBlock";
import {
  inBlockWords,
  type InBlockWrite,
} from "@/lib/chain-waves/inBlockWords";
import {
  chainWavesErrorMessage,
  type ChainWavesWrite,
} from "./chainWavesErrorMessage";
import { settingsRefusalWords } from "./settingsRefusalWords";
import { settleRefusalWords } from "./settleRefusalWords";

const EXPIRY_TIME: Intl.DateTimeFormatOptions = { timeStyle: "short" };

/** Which write a record is, by its typed-data type. */
const WRITE_OF: Readonly<Record<string, InBlockWrite>> = {
  VoteSet: "vote",
  PollBallotSet: "ballot",
  RatingSet: "rating",
  SubmissionCreate: "entry",
  SubmissionWithdraw: "withdrawal",
  SubmissionEdit: "edit",
  DecisionCreate: "decision",
  DecisionOpen: "decision",
  WavePauseSet: "pause",
  WavePauseRemove: "decisionChange",
  DecisionArchive: "decisionChange",
  WavePolicyReplace: "settings",
  ModerationDecide: "disqualify",
  WaveCreate: "wave",
  SettlementRequest: "settle",
  GroupCreate: "group",
  GroupReplace: "group",
  PollCreate: "poll",
};

/** The refusal sentences a write's failure takes. */
const REASONS_OF: Readonly<Record<InBlockWrite, ChainWavesWrite>> = {
  vote: "vote",
  ballot: "ballot",
  rating: "rating",
  entry: "entry",
  withdrawal: "withdrawal",
  edit: "edit",
  decision: "decision",
  pause: "decisionAdmin",
  decisionChange: "decisionAdmin",
  settings: "settings",
  disqualify: "disqualify",
  wave: "waveCreate",
  settle: "settle",
  group: "group",
  poll: "poll",
};

/**
 * What to tell the sender when a write a block took moves on, or null
 * when nothing is said: a write that was done and is now final already
 * shows as done, and a refusal in a block not final isn't done, nor yet a
 * failure. Each notice names its write, since it shows on any page.
 * `wasRefused`: it left a refusal in a block not final, which didn't stand
 * (the sender was told of the refusal, so it says the write is done).
 */
export function inBlockNotice(
  locale: SupportedLocale,
  record: InBlockRecord,
  previous: InBlockPhase,
  nowMs: number,
  wasRefused = false
): AppToastInput | null {
  const words = inBlockWords(locale);
  // A record that names itself (an identity change, a REP or NIC rating)
  // says so; else its type names it.
  const named = record.write !== undefined;
  const write = named
    ? (record.write ?? null)
    : (WRITE_OF[record.primaryType] ?? null);
  // Named without a wave write: it is told in identity words.
  const identity = named && write === null;
  const name = words.write(write);
  switch (record.phase) {
    case "waiting":
      return {
        type: "warning",
        title: words.titled(name, words.waiting),
        description:
          nowMs < record.expiresAt
            ? words.notKeptUntil(
                formatDate(locale, record.expiresAt, EXPIRY_TIME)
              )
            : words.notKept,
      };
    case "lapsed":
      if (record.height === 0 && record.scope?.startsWith("rating:")) {
        return {
          type: "warning",
          title: name,
          description: t(locale, "chainIdentity.error.EXPIRED"),
        };
      }
      return {
        type: "warning",
        title: name,
        // An identity change isn't in a wave to check: the page shows it.
        description: identity
          ? t(locale, "chainIdentity.action.notKeptLapsed")
          : words.notKeptLapsed,
      };
    case "in_block":
      // Back in a block after one that wasn't kept, or taken OK after a
      // refusal that didn't stand; nothing for a block that refused it.
      if (isRefusedInBlock(record)) {
        return null;
      }
      return previous === "waiting" || wasRefused
        ? {
            type: "success",
            title: words.titled(name, words.done),
            description: words.note,
          }
        : null;
    case "final":
      // Final straight from waiting (a hidden tab, a sleep, a reload), or
      // from a refusal that didn't stand: the last word wasn't done, so it
      // says it is done.
      return previous === "waiting" || wasRefused
        ? { type: "success", title: words.titled(name, words.done) }
        : null;
    case "failed":
      return failedNotice(
        locale,
        record,
        words.titled(name, words.failed),
        write,
        identity
      );
  }
}

/**
 * The notice for a write a final block refused, which keeps the refusal:
 * its fee was charged. An identity change gives the reason in identity
 * words, a wave write in its own; a settings change in the settings
 * messages, as the save's toast does, and a count of a result in the
 * count's, as its dialog does.
 */
function failedNotice(
  locale: SupportedLocale,
  record: InBlockRecord,
  title: string,
  write: InBlockWrite | null,
  identity: boolean
): AppToastInput {
  const refusal = new ChainOperationError(
    "failed",
    "The 6529 Network refused this change.",
    record.resultName
  );
  const reasons = write === null ? "vote" : REASONS_OF[write];
  let ownWords: ((name: string) => string | undefined) | undefined;
  if (write === "settings") ownWords = settingsRefusalWords(locale);
  else if (write === "settle") ownWords = settleRefusalWords(locale);
  const reason = identity
    ? chainFailureText(locale, refusal)
    : chainWavesErrorMessage(locale, refusal, reasons, ownWords);
  return {
    type: "error",
    title,
    ...(reason === null ? {} : { description: reason }),
  };
}
