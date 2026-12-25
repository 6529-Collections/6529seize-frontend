import {
  chainErrorMessage,
  chainRefusalName,
  feeRefusalCause,
  withFeeHint,
} from "@/components/chain-identity/chainErrorMessage";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import { formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/wave-chain-settings";
import "@/i18n/namespaces/chain-identity";
import { ChainGatewayError } from "@/lib/chain-identity/gateway";
import {
  ChainOperationError,
  isRefusedNotFinal,
} from "@/lib/chain-identity/operation";
import {
  MAX_OPEN_POLLS,
  MAX_POLL_OPTION_LENGTH,
  MAX_POLL_OPTIONS,
  MIN_POLL_OPTIONS,
} from "@/lib/chain-waves/pollOps";
import { getWavesOnChainRefusedMessage } from "@/utils/6529-network-message";
import { sanitizeErrorForUser } from "@/utils/error-sanitizer";

/**
 * The 6529 Network's refusals of votes, poll ballots, wave REP, entries and
 * their withdrawal, in plain words (chain-tx `codes`). Other refusals (fees,
 * browser keys, ratings) and errors before the chain answered are worded as
 * the identity flows word them.
 */
const WAVES_REFUSALS: Readonly<Record<string, MessageKey>> = {
  NOT_FOUND: "chainIdentity.waves.refusal.shared.NOT_FOUND",
  DECISION_NOT_OPEN: "chainIdentity.waves.refusal.shared.DECISION_NOT_OPEN",
  ENTRY_NOT_IN_DECISION:
    "chainIdentity.waves.refusal.shared.ENTRY_NOT_IN_DECISION",
  STALE_VERSION: "chainIdentity.waves.entry.refused.stale",
  WAVE_CLOSED: "waves.chainSettings.refusal.closed",
  RESULT_PENDING: "chainIdentity.waves.entry.refused.resultPending",
  VOTING_CLOSED: "chainIdentity.waves.refusal.shared.VOTING_CLOSED",
  OVER_CREDIT: "chainIdentity.waves.refusal.shared.OVER_CREDIT",
  NEGATIVE_FORBIDDEN: "chainIdentity.waves.refusal.shared.NEGATIVE_FORBIDDEN",
  ENTRY_NOT_ACTIVE: "chainIdentity.waves.refusal.shared.ENTRY_NOT_ACTIVE",
  OVER_CAP: "chainIdentity.waves.refusal.shared.OVER_CAP",
  VOTE_OUT_OF_RANGE: "chainIdentity.waves.refusal.shared.VOTE_OUT_OF_RANGE",
  VOTE_LIMIT: "chainIdentity.waves.refusal.shared.VOTE_LIMIT",
  BUDGET_SCOPE_MISMATCH:
    "chainIdentity.waves.refusal.shared.BUDGET_SCOPE_MISMATCH",
  CREDIT_STALE: "chainIdentity.waves.refusal.shared.CREDIT_STALE",
  VOTES_REDUCING: "chainIdentity.waves.refusal.shared.VOTES_REDUCING",
  POLL_CLOSED: "chainIdentity.waves.refusal.shared.POLL_CLOSED",
  POLL_CHOICES: "chainIdentity.waves.refusal.shared.POLL_CHOICES",
  POLL_NOT_ELIGIBLE: "chainIdentity.waves.refusal.shared.POLL_NOT_ELIGIBLE",
  // The node's rules don't run this operation, as with an entry edit before
  // a validator release runs SUBMISSION_EDIT. The node won't draft one (422
  // not_admitted, worded the same in refusalSentence), so nothing is signed;
  // one already signed gets 0x0106 UNKNOWN_OP when it is sent.
  UNKNOWN_OP: "chainIdentity.waves.sender.unsupported",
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
  Record<ChainWavesWrite, Readonly<Record<string, MessageKey>>>
> = {
  vote: { NOT_ELIGIBLE: "chainIdentity.waves.refusal.vote.NOT_ELIGIBLE" },
  ballot: {
    NOT_ELIGIBLE: "chainIdentity.waves.refusal.shared.POLL_NOT_ELIGIBLE",
  },
  rating: { NOT_ELIGIBLE: "chainIdentity.waves.refusal.rating.NOT_ELIGIBLE" },
  entry: {
    NOT_FOUND: "chainIdentity.waves.settle.refused.NOT_FOUND",
    DECISION_NOT_OPEN: "chainIdentity.waves.entry.refused.notTaking",
    PARTICIPATION_CLOSED: "chainIdentity.waves.entry.refused.notTakingNow",
    NOT_ELIGIBLE: "chainIdentity.waves.entry.refused.notEligible",
    ENTRY_LIMIT: "chainIdentity.waves.entry.refused.limit",
    ACTIVE_ENTRY_LIMIT: "chainIdentity.waves.entry.refused.activeLimit",
  },
  decision: {
    NOT_FOUND: "chainIdentity.waves.refusal.decision.NOT_FOUND",
    NOT_AUTHORIZED_FOR_OBJECT:
      "chainIdentity.waves.refusal.decision.NOT_AUTHORIZED_FOR_OBJECT",
    STALE_VERSION: "chainIdentity.waves.refusal.decision.STALE_VERSION",
    DECISION_LIMIT: "chainIdentity.waves.refusal.decision.DECISION_LIMIT",
    GROUP_NOT_FOUND: "chainIdentity.waves.refusal.decision.GROUP_NOT_FOUND",
    CATEGORY_NOT_FOUND:
      "chainIdentity.waves.refusal.decision.CATEGORY_NOT_FOUND",
    TARGET_INACTIVE: "chainIdentity.waves.refusal.decision.TARGET_INACTIVE",
    SCHEDULE_IN_PAST: "chainIdentity.waves.refusal.decision.SCHEDULE_IN_PAST",
    DECISION_NOT_DRAFT:
      "chainIdentity.waves.refusal.decision.DECISION_NOT_DRAFT",
  },
  // WAVE_PAUSE_SET, WAVE_PAUSE_REMOVE and DECISION_ARCHIVE: their
  // handlers' refusals (P61 1.16), 0x2610 PAUSE_IN_PAST, 0x2611
  // PAUSE_ENDED, 0x2613 PAUSE_LIMIT and 0x2503 DESIGNATED among them.
  decisionAdmin: {
    NOT_FOUND: "chainIdentity.waves.refusal.decisionAdmin.NOT_FOUND",
    NOT_AUTHORIZED_FOR_OBJECT:
      "chainIdentity.waves.refusal.decisionAdmin.NOT_AUTHORIZED_FOR_OBJECT",
    STALE_VERSION: "chainIdentity.waves.refusal.decisionAdmin.STALE_VERSION",
    DECISION_NOT_OPEN:
      "chainIdentity.waves.refusal.decisionAdmin.DECISION_NOT_OPEN",
    PAUSE_IN_PAST: "chainIdentity.waves.refusal.decisionAdmin.PAUSE_IN_PAST",
    PAUSE_ENDED: "chainIdentity.waves.refusal.decisionAdmin.PAUSE_ENDED",
    PAUSE_LIMIT: "chainIdentity.waves.refusal.decisionAdmin.PAUSE_LIMIT",
    DESIGNATED: "chainIdentity.waves.refusal.decisionAdmin.DESIGNATED",
  },
  // Wave settings word their own refusals (saveWaveSettingsOnChain.ts);
  // none of the votes' sentences applies to them.
  settings: {},
  // WAVE_CREATE's checks: 0x2401 for a group the chain doesn't hold, 0x1004
  // for an admin group that lets everyone in, and 0x100F for an identity
  // that isn't active.
  waveCreate: {
    GROUP_NOT_FOUND: "chainIdentity.waves.refusal.waveCreate.GROUP_NOT_FOUND",
    NOT_AUTHORIZED_FOR_OBJECT:
      "chainIdentity.waves.refusal.waveCreate.NOT_AUTHORIZED_FOR_OBJECT",
    TARGET_INACTIVE: "chainIdentity.waves.refusal.waveCreate.TARGET_INACTIVE",
  },
  // A count of a result words its own refusals (settleRefusalWords.ts).
  settle: {},
  withdrawal: {
    NOT_FOUND: "chainIdentity.waves.refusal.withdrawal.NOT_FOUND",
    NOT_AUTHORIZED_FOR_OBJECT:
      "chainIdentity.waves.refusal.withdrawal.NOT_AUTHORIZED_FOR_OBJECT",
    ENTRY_NOT_ACTIVE: "chainIdentity.waves.refusal.withdrawal.ENTRY_NOT_ACTIVE",
  },
  // MODERATION_DECIDE's checks: 0x1004 for a signer who doesn't moderate
  // the wave, 0x1001 for the wave's policy or the entry's version, 0x2504
  // SUBJECT_NOT_IN_WAVE and 0x2609 ENTRY_NOT_ACTIVE.
  disqualify: {
    NOT_FOUND: "chainIdentity.waves.refusal.disqualify.NOT_FOUND",
    NOT_AUTHORIZED_FOR_OBJECT:
      "chainIdentity.waves.refusal.disqualify.NOT_AUTHORIZED_FOR_OBJECT",
    STALE_VERSION: "chainIdentity.waves.refusal.disqualify.STALE_VERSION",
    WAVE_CLOSED: "chainIdentity.waves.refusal.disqualify.WAVE_CLOSED",
    SUBJECT_NOT_IN_WAVE:
      "chainIdentity.waves.refusal.disqualify.SUBJECT_NOT_IN_WAVE",
    ENTRY_NOT_ACTIVE: "chainIdentity.waves.refusal.disqualify.ENTRY_NOT_ACTIVE",
  },
  // GROUP_CREATE and GROUP_REPLACE (P40 7.1, 7.2): 0x2401 for a group
  // that isn't there, 0x1004 for a signer who isn't its controller,
  // 0x1001 for its version, 0x100C NO_CHANGE, 0x100F for a controller
  // that isn't active and 0x2703 for a REP category.
  group: {
    NOT_FOUND: "chainIdentity.waves.refusal.group.NOT_FOUND",
    GROUP_NOT_FOUND: "chainIdentity.waves.refusal.group.NOT_FOUND",
    NOT_AUTHORIZED_FOR_OBJECT:
      "chainIdentity.waves.refusal.group.NOT_AUTHORIZED_FOR_OBJECT",
    STALE_VERSION: "chainIdentity.waves.refusal.group.STALE_VERSION",
    NO_CHANGE: "chainIdentity.waves.refusal.group.NO_CHANGE",
    TARGET_INACTIVE: "chainIdentity.waves.refusal.group.TARGET_INACTIVE",
    CATEGORY_NOT_FOUND:
      "chainIdentity.waves.refusal.decision.CATEGORY_NOT_FOUND",
  },
  // POLL_CREATE's checks in a block: 0x1002 for a wave not on the chain,
  // 0x2501 for a closed wave, 0x1004 for a signer who doesn't manage it,
  // 0x1001 field 8 for a TDH day that changed after the draft, and 0x261A
  // POLL_LIMIT for a wave with 16 open polls.
  poll: {
    NOT_FOUND: "waves.chainSettings.refusal.chainNotFound",
    WAVE_CLOSED: "chainIdentity.waves.poll.refused.closed",
    NOT_AUTHORIZED_FOR_OBJECT: "chainIdentity.waves.poll.refused.manager",
    STALE_VERSION: "chainIdentity.waves.poll.refused.stale",
    POLL_LIMIT: "chainIdentity.waves.poll.refused.limit",
  },
  // SUBMISSION_EDIT (rule version 17): its handler's checks, and the
  // refusals before it that an edit can meet.
  edit: {
    NOT_FOUND: "chainIdentity.waves.refusal.withdrawal.NOT_FOUND",
    NOT_AUTHORIZED_FOR_OBJECT:
      "chainIdentity.waves.refusal.edit.NOT_AUTHORIZED_FOR_OBJECT",
    STALE_VERSION: "chainIdentity.waves.refusal.edit.STALE_VERSION",
    ENTRY_NOT_ACTIVE: "chainIdentity.waves.refusal.edit.ENTRY_NOT_ACTIVE",
    WAVE_CLOSED: "chainIdentity.waves.refusal.edit.WAVE_CLOSED",
    DECISION_NOT_OPEN: "chainIdentity.waves.refusal.edit.DECISION_NOT_OPEN",
    RESULT_PENDING: "chainIdentity.waves.entry.refused.resultPending",
    PARTICIPATION_CLOSED:
      "chainIdentity.waves.refusal.edit.PARTICIPATION_CLOSED",
    NOT_ELIGIBLE: "chainIdentity.waves.entryEdit.notInGroup",
    EDIT_WINDOW_CLOSED: "chainIdentity.waves.entryEdit.closed",
    NOT_A_PAYMENT: "chainIdentity.waves.refusal.edit.NOT_A_PAYMENT",
    UNKNOWN_VERSION: "chainIdentity.waves.refusal.edit.UNKNOWN_VERSION",
  },
};

/**
 * VOTE_SET's STALE_VERSION naming body field 5, priorVoteVersion (check
 * 11): the vote it replaces changed (another tab or device voted) since
 * the page read it. Field 2, expectedConfigVersion, is the decision's
 * settings changing, which the general sentence covers.
 */
const STALE_VOTE = "chainIdentity.waves.refusal.vote.STALE_VOTE";
const PRIOR_VOTE_VERSION_FIELD = 5;

function sentence(locale: SupportedLocale, key: MessageKey): string {
  if (key === "chainIdentity.waves.poll.refused.choices") {
    return t(locale, key, {
      min: formatInteger(locale, MIN_POLL_OPTIONS),
      max: formatInteger(locale, MAX_POLL_OPTIONS),
    });
  }
  if (key === "chainIdentity.waves.poll.refused.length") {
    return t(locale, key, {
      max: formatInteger(locale, MAX_POLL_OPTION_LENGTH),
    });
  }
  if (key === "chainIdentity.waves.poll.refused.limit") {
    return t(locale, key, { max: formatInteger(locale, MAX_OPEN_POLLS) });
  }
  return t(locale, key);
}

// A pre-signing check may give its own sentence even when it carries a
// refusal code. Match only the complete site-authored English message, not
// the code alone. For example, a recent edit and a fee-paying refusal can
// both be STALE_VERSION, but only the former says nothing was signed.
const localKeys = new Set<MessageKey>([
  ...Object.values(WAVES_REFUSALS),
  ...Object.values(BY_WRITE).flatMap((keys) => Object.values(keys)),
  "waves.chainSettings.refusal.noIdentity",
  "chainIdentity.waves.entry.refused.poll",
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
  "chainIdentity.waves.poll.refused.tdhMissing",
  "chainIdentity.waves.poll.refused.tdhDue",
  "chainIdentity.waves.poll.refused.tooLong",
  "chainIdentity.waves.poll.refused.lateDraft",
  "chainIdentity.waves.refusal.entry.changed",
  "chainIdentity.waves.refusal.entry.versions",
  "chainIdentity.waves.refusal.edit.IMPORTED",
  "chainIdentity.waves.refusal.edit.RESULT_SOON",
  "chainIdentity.waves.refusal.edit.STALE_DRAFT",
  "chainIdentity.waves.refusal.edit.UNAVAILABLE",
]);

// Populate lazily, after browser namespace registration. Only source copy
// is cached. The current language is read for each display.
let bySource: Map<string, MessageKey> | undefined;
function localRefusal(
  locale: SupportedLocale,
  message: string
): string | undefined {
  if (locale === DEFAULT_LOCALE || message === "") return undefined;
  if (bySource === undefined) {
    bySource = new Map();
    for (const key of localKeys)
      bySource.set(sentence(DEFAULT_LOCALE, key), key);
  }
  const key = bySource.get(message);
  if (key !== undefined) return sentence(locale, key);
  const limit = /\d+/.exec(message)?.[0];
  const countKey = "chainIdentity.waves.entry.refused.entryCount";
  if (
    limit !== undefined &&
    Number.isSafeInteger(Number(limit)) &&
    t(DEFAULT_LOCALE, countKey, { limit }) === message
  ) {
    return t(locale, countKey, { limit: formatInteger(locale, Number(limit)) });
  }
  return undefined;
}

/** The composer also checks a draft before it calls the writer. */
export function senderMessage(
  locale: SupportedLocale,
  message: string
): string {
  return localRefusal(locale, message) ?? message;
}

/** A withdrawal sent but not yet included. Preserve any other status. */
export function withdrawalPendingMessage(
  locale: SupportedLocale,
  message: string
): string {
  const key = "chainIdentity.waves.withdraw.pending";
  return message === t(DEFAULT_LOCALE, key) ? t(locale, key) : message;
}

function refusalKey(
  keys: Readonly<Record<string, MessageKey>>,
  name: string
): MessageKey | undefined {
  return Object.hasOwn(keys, name) ? keys[name] : undefined;
}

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
export function editRefusalWords(name: string): string | undefined {
  // The edit route constructs its error in canonical English. Only the
  // presentation below translates its reason.
  const key = refusalKey(BY_WRITE.edit, name);
  return key === undefined ? undefined : t(DEFAULT_LOCALE, key);
}

const refusalSentence = (
  locale: SupportedLocale,
  error: unknown,
  write: ChainWavesWrite
): string | undefined => {
  // The draft's refusal of an operation the node's rules don't run names
  // no code, only the rule version and the operation.
  if (error instanceof ChainGatewayError && error.code === "not_admitted") {
    return t(locale, "chainIdentity.waves.sender.unsupported");
  }
  const name = chainRefusalName(error);
  if (name === null) {
    return error instanceof ChainOperationError && error.reason === "rejected"
      ? localRefusal(locale, error.message)
      : undefined;
  }
  // An edit this page refused before anything was signed comes with its
  // own words, which say what it was and that nothing was signed. The
  // words below are for the chain's refusal of an edit in a block.
  if (
    write === "edit" &&
    error instanceof ChainOperationError &&
    error.reason === "rejected"
  ) {
    return senderMessage(locale, error.message);
  }
  if (name === "STALE_VERSION" && write === "vote") {
    const detail = refusalDetail(error);
    if (
      detail !== null &&
      Math.floor(detail / 0x10000) === PRIOR_VOTE_VERSION_FIELD
    ) {
      return t(locale, STALE_VOTE);
    }
  }
  const key =
    refusalKey(BY_WRITE[write], name) ?? refusalKey(WAVES_REFUSALS, name);
  return key === undefined ? undefined : sentence(locale, key);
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
    refusalSentence(locale, error, write) ??
    chainErrorMessage(locale, error);
  if (reason === null) {
    return null;
  }
  const message =
    feeRefusalCause(error) === "balance" ? withFeeHint(locale, reason) : reason;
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
