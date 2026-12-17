import {
  chainErrorMessage,
  chainRefusalName,
  feeRefusalCause,
} from "@/components/chain-identity/chainErrorMessage";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { ChainGatewayError } from "@/lib/chain-identity/gateway";
import {
  ChainOperationError,
  isRefusedNotFinal,
} from "@/lib/chain-identity/operation";
import { getWavesOnChainRefusedMessage } from "@/utils/6529-network-message";
import { sanitizeErrorForUser } from "@/utils/error-sanitizer";

/**
 * The 6529 Network's refusals of votes, poll ballots, wave REP, entries and
 * their withdrawal, in plain words (chain-tx `codes`). Other refusals (fees,
 * browser keys, ratings) and errors before the chain answered are worded as
 * the identity flows word them.
 */
const WAVES_REFUSALS: Readonly<Record<string, string>> = {
  NOT_FOUND: "This isn't on the 6529 Network.",
  DECISION_NOT_OPEN: "This decision isn't open.",
  ENTRY_NOT_IN_DECISION: "This entry isn't in this decision.",
  STALE_VERSION:
    "This changed on the 6529 Network since you opened it. Try again.",
  WAVE_CLOSED: "This wave is closed.",
  RESULT_PENDING:
    "This decision's result hasn't been counted yet, so this can't change until it is.",
  VOTING_CLOSED: "Voting is closed in this decision.",
  OVER_CREDIT: "You don't have enough voting credit for this vote.",
  NEGATIVE_FORBIDDEN: "Negative votes aren't allowed in this decision.",
  ENTRY_NOT_ACTIVE: "This entry no longer takes votes.",
  OVER_CAP: "This vote is above the limit for one entry.",
  VOTE_OUT_OF_RANGE: "This vote is outside the range this decision allows.",
  VOTE_LIMIT: "You've voted on as many entries as this decision allows.",
  BUDGET_SCOPE_MISMATCH:
    "This decision's voting rules changed. Reload the page and try again.",
  CREDIT_STALE: "Your voting credit is being updated. Try again in a minute.",
  VOTES_REDUCING:
    "Votes are being reduced after a credit change. Try again in a minute.",
  POLL_CLOSED: "This poll is closed.",
  POLL_CHOICES: "That's more options than this poll allows.",
  POLL_NOT_ELIGIBLE: "You can't answer this poll.",
  // The node's rules don't run this operation, as with an entry edit before
  // a validator release runs SUBMISSION_EDIT. The node won't draft one (422
  // not_admitted, worded the same in refusalSentence), so nothing is signed;
  // one already signed gets 0x0106 UNKNOWN_OP when it is sent.
  UNKNOWN_OP: "The 6529 Network doesn't take this change yet.",
};

/**
 * A caller's own words for a chain refusal by its name (already
 * translated), or undefined to use the sentences below.
 */
type RefusalWords = (name: string) => string | undefined;

/** Which write a refusal answers, for the sentences that differ by write. */
export type ChainWavesWrite =
  | "vote"
  | "ballot"
  | "rating"
  | "entry"
  | "withdrawal"
  | "disqualify"
  | "edit"
  | "group"
  | "decision"
  | "decisionAdmin"
  | "settings"
  | "waveCreate"
  | "poll"
  | "settle";

/**
 * The sentences that differ by write; other names read as WAVES_REFUSALS
 * has them. NOT_ELIGIBLE: outside the decision's vote group, the poll's,
 * the wave's, or the decision's submit group. An entry's and a
 * withdrawal's names are SUBMISSION_CREATE's and SUBMISSION_WITHDRAW's, an
 * edit's SUBMISSION_EDIT's: 0x1001 STALE_VERSION, 0x2601 RESULT_PENDING,
 * 0x2608 PARTICIPATION_CLOSED, 0x2609 ENTRY_NOT_ACTIVE, 0x260A
 * NOT_ELIGIBLE and 0x261E EDIT_WINDOW_CLOSED. 0x0432 NOT_A_PAYMENT never
 * applies to an edit, which moves no value; it has words in case a node
 * ever returns it.
 */
const BY_WRITE: Readonly<
  Record<ChainWavesWrite, Readonly<Record<string, string>>>
> = {
  vote: { NOT_ELIGIBLE: "You can't vote in this decision." },
  ballot: { NOT_ELIGIBLE: "You can't answer this poll." },
  rating: { NOT_ELIGIBLE: "You can't rate this wave." },
  entry: {
    NOT_FOUND: "This decision isn't on the 6529 Network.",
    DECISION_NOT_OPEN: "This decision isn't taking entries.",
    PARTICIPATION_CLOSED: "This decision isn't taking entries right now.",
    NOT_ELIGIBLE: "You can't enter this decision.",
    ENTRY_LIMIT:
      "You already have as many entries in this decision as it allows.",
    ACTIVE_ENTRY_LIMIT: "This decision has as many entries as it can take.",
  },
  decision: {
    NOT_FOUND: "This wave or decision isn't on the 6529 Network.",
    NOT_AUTHORIZED_FOR_OBJECT:
      "Only a wave manager can create or open a decision here.",
    STALE_VERSION:
      "This changed on the 6529 Network since you opened it. Reload the page.",
    DECISION_LIMIT: "This wave has as many decisions as it can hold.",
    GROUP_NOT_FOUND:
      "A group this decision uses isn't on the 6529 Network yet.",
    CATEGORY_NOT_FOUND:
      "This REP category isn't on the 6529 Network yet. Choose one people have rated in.",
    TARGET_INACTIVE:
      "The identity whose REP this decision counts isn't on the 6529 Network yet.",
    SCHEDULE_IN_PAST:
      "This draft's first result time has passed, so it can't be opened.",
    DECISION_NOT_DRAFT:
      "This draft changed on the 6529 Network since you opened it. Reload the page.",
  },
  // WAVE_PAUSE_SET, WAVE_PAUSE_REMOVE and DECISION_ARCHIVE: their
  // handlers' refusals (P61 1.16), 0x2610 PAUSE_IN_PAST, 0x2611
  // PAUSE_ENDED, 0x2613 PAUSE_LIMIT and 0x2503 DESIGNATED among them.
  decisionAdmin: {
    NOT_FOUND: "This decision or its pause isn't on the 6529 Network.",
    NOT_AUTHORIZED_FOR_OBJECT:
      "Only a wave manager can pause, resume or archive a decision here, and only the wave's controller can archive one that has been published.",
    STALE_VERSION:
      "This decision changed on the 6529 Network since you opened it. Reload the page.",
    DECISION_NOT_OPEN:
      "This decision can't take that change now. Reload the page to see where it stands.",
    PAUSE_IN_PAST:
      "The pause's start time came before a block took it, so it didn't go in. Try again.",
    PAUSE_ENDED: "This pause has already ended.",
    PAUSE_LIMIT: "This decision has as many pauses as the 6529 Network allows.",
    DESIGNATED:
      "This decision is the wave's designated decision, so it can't be archived.",
  },
  // Wave settings word their own refusals (saveWaveSettingsOnChain.ts);
  // none of the votes' sentences applies to them.
  settings: {},
  // WAVE_CREATE's checks: 0x2401 for a group the chain doesn't hold, 0x1004
  // for an admin group that lets everyone in, and 0x100F for an identity
  // that isn't active.
  waveCreate: {
    GROUP_NOT_FOUND:
      "A group this wave uses isn't on the 6529 Network. Make the wave again with another group, or none.",
    NOT_AUTHORIZED_FOR_OBJECT:
      "The wave's admin group lets everyone in, so it can't manage a wave. Make the wave again with another admin group, or none.",
    TARGET_INACTIVE:
      "Your identity isn't active on the 6529 Network, so it can't make a wave. Connect a wallet of an active identity to make one.",
  },
  // A count of a result words its own refusals (settleRefusalWords.ts).
  settle: {},
  withdrawal: {
    NOT_FOUND: "This entry isn't on the 6529 Network.",
    NOT_AUTHORIZED_FOR_OBJECT: "Only the entry's author can withdraw it.",
    ENTRY_NOT_ACTIVE:
      "This entry is no longer in the running, so it can't be withdrawn.",
  },
  // MODERATION_DECIDE's checks: 0x1004 for a signer who doesn't moderate
  // the wave, 0x1001 for the wave's policy or the entry's version, 0x2504
  // SUBJECT_NOT_IN_WAVE and 0x2609 ENTRY_NOT_ACTIVE.
  disqualify: {
    NOT_FOUND: "This entry or its wave isn't on the 6529 Network.",
    NOT_AUTHORIZED_FOR_OBJECT:
      "Only a wave manager or moderator can disqualify an entry here.",
    STALE_VERSION:
      "This entry or its wave changed on the 6529 Network since you opened it. Reload the page.",
    WAVE_CLOSED: "This wave is closed, so its entries can't be disqualified.",
    SUBJECT_NOT_IN_WAVE: "This entry isn't in this wave.",
    ENTRY_NOT_ACTIVE:
      "This entry is no longer in the running, so it can't be disqualified.",
  },
  // GROUP_CREATE and GROUP_REPLACE (P40 7.1, 7.2): 0x2401 for a group
  // that isn't there, 0x1004 for a signer who isn't its controller,
  // 0x1001 for its version, 0x100C NO_CHANGE, 0x100F for a controller
  // that isn't active and 0x2703 for a REP category.
  group: {
    NOT_FOUND: "This group isn't on the 6529 Network.",
    GROUP_NOT_FOUND: "This group isn't on the 6529 Network.",
    NOT_AUTHORIZED_FOR_OBJECT:
      "Only the identity that controls this group on the 6529 Network can change it.",
    STALE_VERSION:
      "This group changed on the 6529 Network since you opened it. Reload the page.",
    NO_CHANGE: "This group already is what you set, so nothing changed.",
    TARGET_INACTIVE:
      "Your identity on the 6529 Network isn't active, so it can't control a group.",
    CATEGORY_NOT_FOUND:
      "This REP category isn't on the 6529 Network yet. Choose one people have rated in.",
  },
  // POLL_CREATE's checks in a block: 0x1002 for a wave not on the chain,
  // 0x2501 for a closed wave, 0x1004 for a signer who doesn't manage it,
  // 0x1001 field 8 for a TDH day that changed after the draft, and 0x261A
  // POLL_LIMIT for a wave with 16 open polls.
  poll: {
    NOT_FOUND: "This wave isn't on the 6529 Network.",
    WAVE_CLOSED: "This wave is closed, so it can't take new polls.",
    NOT_AUTHORIZED_FOR_OBJECT:
      "Only the wave's creator and admins can make polls here.",
    STALE_VERSION:
      "The daily TDH update ran while you were signing, so the poll wasn't made. Send it again.",
    POLL_LIMIT: "This wave already has 16 open polls. Wait for one to close.",
  },
  // SUBMISSION_EDIT (rule version 17): its handler's checks, and the
  // refusals before it that an edit can meet.
  edit: {
    NOT_FOUND: "This entry isn't on the 6529 Network.",
    NOT_AUTHORIZED_FOR_OBJECT: "Only the entry's author can edit it.",
    STALE_VERSION:
      "This entry changed since you opened it, most likely because another edit went in first. Reload the page to see it.",
    ENTRY_NOT_ACTIVE:
      "This entry is no longer in the running, so it can't be edited.",
    WAVE_CLOSED: "This wave is closed, so its entries can't be edited.",
    DECISION_NOT_OPEN:
      "This decision isn't taking entries, so its entries can't be edited.",
    RESULT_PENDING:
      "This decision's result hasn't been counted yet, so this can't change until it is.",
    PARTICIPATION_CLOSED:
      "This decision isn't taking entries right now, so its entries can't be edited.",
    NOT_ELIGIBLE:
      "You aren't in the group that can enter this decision, so you can't edit this entry.",
    EDIT_WINDOW_CLOSED:
      "The 15 minutes to edit this entry are over, so it can't be edited any more.",
    NOT_A_PAYMENT:
      "Your wallet's spending rules stopped this change. Edit the entry from a wallet of your identity that has no spending rules.",
    UNKNOWN_VERSION:
      "The 6529 Network doesn't take entry edits yet. Try again once it does.",
  },
};

/**
 * VOTE_SET's STALE_VERSION naming body field 5, priorVoteVersion (check
 * 11): the vote it replaces changed (another tab or device voted) since
 * the page read it. Field 2, expectedConfigVersion, is the decision's
 * settings changing, which the general sentence covers.
 */
const STALE_VOTE = "Your vote changed since this page read it. Try again.";
const PRIOR_VOTE_VERSION_FIELD = 5;

/** The refusal's detail (P40: body field `f` is `f << 16`), or null. */
function refusalDetail(error: unknown): number | null {
  if (error instanceof ChainOperationError) {
    const detail = error.context.status?.result?.detail;
    if (typeof detail === "number") {
      return detail;
    }
  }
  const match = /\bdetail (\d+)\b/.exec(
    error instanceof Error ? error.message : ""
  );
  return match?.[1] === undefined ? null : Number(match[1]);
}

/**
 * An edit's refusal by name, in the words the chain's refusal in a block
 * gets. A check this page makes before signing raises its refusal in
 * these words too, unless its own say more.
 */
export const editRefusalWords = (name: string): string | undefined =>
  BY_WRITE.edit[name];

const refusalSentence = (
  error: unknown,
  write: ChainWavesWrite
): string | undefined => {
  // The draft's refusal of an operation the node's rules don't run names
  // no code, only the rule version and the operation.
  if (error instanceof ChainGatewayError && error.code === "not_admitted") {
    return WAVES_REFUSALS["UNKNOWN_OP"];
  }
  const name = chainRefusalName(error);
  if (name === null) {
    return undefined;
  }
  // An edit this page refused before anything was signed comes with its
  // own words, which say what it was and that nothing was signed. The
  // words below are for the chain's refusal of an edit in a block.
  if (
    write === "edit" &&
    error instanceof ChainOperationError &&
    error.reason === "rejected"
  ) {
    return error.message;
  }
  if (name === "STALE_VERSION" && write === "vote") {
    const detail = refusalDetail(error);
    if (
      detail !== null &&
      Math.floor(detail / 0x10000) === PRIOR_VOTE_VERSION_FIELD
    ) {
      return STALE_VOTE;
    }
  }
  return BY_WRITE[write][name] ?? WAVES_REFUSALS[name];
};

/**
 * What to tell someone whose vote, ballot, wave REP change, entry or
 * withdrawal didn't go in, or null when they declined it in the wallet. A refusal from a block says
 * the fee was still charged.
 */
export function chainWavesErrorMessage(
  locale: SupportedLocale,
  error: unknown,
  write: ChainWavesWrite = "vote",
  refusalFor?: RefusalWords
): string | null {
  const name = chainRefusalName(error);
  const reason =
    (name === null ? undefined : refusalFor?.(name)) ??
    refusalSentence(error, write) ??
    chainErrorMessage(locale, error);
  if (reason === null) {
    return null;
  }
  const message =
    feeRefusalCause(error) === "balance"
      ? `${reason} ${t(locale, "chainIdentity.rating.feeHint")}`
      : reason;
  // The fee a refusal in a block took is certain once that block is final:
  // a node that says it isn't yet gets the reason alone; one that doesn't
  // say keeps today's fee-paid sentence.
  return error instanceof ChainOperationError &&
    error.reason === "failed" &&
    !isRefusedNotFinal(error)
    ? t(locale, "chainIdentity.action.failedCharged", { reason: message })
    : message;
}

const isChainError = (error: unknown): boolean =>
  error instanceof ChainOperationError ||
  error instanceof ChainGatewayError ||
  chainRefusalName(error) !== null;

/**
 * 6529.io's refusal of a change in a wave that moved (WAVES_ON_CHAIN), which
 * its sanitizer words as the site's own line. The refusal is final: trying
 * again can't help.
 */
const isWavesOnChainRefusalError = (error: unknown): boolean =>
  !isChainError(error) &&
  sanitizeErrorForUser(error) === getWavesOnChainRefusedMessage();

/**
 * The line under a failed write's title: the 6529 Network's reason in plain
 * words when the write went there; for 6529.io's refusal because the wave
 * moved, that line with no "try again"; else `fallback` (6529.io's own
 * writes).
 */
export function chainWriteFailure(
  locale: SupportedLocale,
  error: unknown,
  fallback: string,
  write: ChainWavesWrite = "vote",
  refusalFor?: RefusalWords
): string {
  if (isChainError(error)) {
    return chainWavesErrorMessage(locale, error, write, refusalFor) ?? fallback;
  }
  return isWavesOnChainRefusalError(error)
    ? t(locale, "wavesMove.onChainRefused")
    : fallback;
}

/**
 * A failed write's toast details: none when the write went to the 6529
 * Network, whose reason is already the description. 6529.io's sanitizer
 * would read "Network" or "wallet" in it as a connection problem. None for
 * 6529.io's refusal because the wave moved either: the description says it.
 */
export function chainWriteDetails(error: unknown): string | undefined {
  return isChainError(error) || isWavesOnChainRefusalError(error)
    ? undefined
    : getToastErrorDetails(error);
}
