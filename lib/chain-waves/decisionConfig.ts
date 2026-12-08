import type { Hex } from "viem";
import { repCategoryId } from "@/lib/chain/codec/ids";
import {
  DECISION_CREATE,
  type DecisionConfig,
  type DecisionCreateBody,
} from "@/lib/chain/codec/ops";
import {
  checkBodyRules,
  isRepCategoryName,
  PHASE1_PARAMS,
} from "@/lib/chain/codec/rules";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import type { ApiCompetitionDraftInput } from "@/generated/models/ApiCompetitionDraftInput";
import { ApiCompetitionRulesInputTypeEnum } from "@/generated/models/ApiCompetitionRulesInput";
import { ApiWaveCreditScope } from "@/generated/models/ApiWaveCreditScope";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import { docBytes, docCid, docCommitment, DocClass } from "./docs";

/**
 * A 6529.io decision draft (the competition editor's input) as the 6529
 * Network's DECISION_CREATE takes it: the DecisionConfig, the groups and
 * creditor to resolve, and the two documents the site's index reads back
 * (the decision document, docClass 10, and its outcome template, docClass
 * 7). The chain holds the rules; the documents hold the rest of the draft.
 *
 * The values follow the waves import's mapping of 6529.io decisions. A
 * setting the chain refuses is refused here first, in plain words, so
 * nobody pays a fee for it. What turns on the chain's state when the
 * block runs (the wave's decision limit, a REP category nobody has rated
 * in, an identity whose REP it counts that isn't active) is left to the
 * chain, and the page words its refusal.
 */

const ZERO_WORD: Hex = `0x${"00".repeat(32)}`;
const KIND_RANK = 1;
const KIND_APPROVE = 2;
const CREDIT_TDH = 1;
const CREDIT_REP = 4;
const SCOPE_DECISION = 1;
const SCOPE_ENTRY = 2;
/** 6529.io's "no limit" on entries per person, as the import writes it. */
const NO_ENTRY_LIMIT = PHASE1_PARAMS.MAX_ENTRIES_PER_AUTHOR;
const MAX_GAPS = 16;
/** The first result must leave time for both transactions to land. */
export const FIRST_RESULT_MARGIN_MS = 10 * 60_000;

/** Rules a decision document carries that the chain or the wave owns. */
const WAVE_RULE_KEYS = [
  "admin_group",
  "admin_drop_deletion_enabled",
  "period",
  "winning_thresholds",
];

const refuse = (sentence: string): never => {
  throw new ChainOperationError("rejected", sentence);
};

const ms = (value: number | null | undefined): bigint =>
  value === null || value === undefined ? 0n : BigInt(Math.trunc(value));

/** The most places any outcome pays: a RANK decision's winners a result. */
function winnersOf(draft: ApiCompetitionDraftInput): number {
  const places = draft.outcomes.map((outcome) =>
    Math.max(outcome.distribution?.length ?? 0, 1)
  );
  return places.length === 0 ? 1 : Math.max(...places);
}

function creditOf(draft: ApiCompetitionDraftInput): {
  readonly source: number;
  readonly param: Hex;
} {
  const type = draft.voting.credit_type;
  if (type === ApiWaveCreditType.Tdh) {
    return { source: CREDIT_TDH, param: ZERO_WORD };
  }
  if (type !== ApiWaveCreditType.Rep) {
    return refuse(
      "On the 6529 Network a decision counts TDH or REP votes for now. Choose TDH or REP."
    );
  }
  const category = draft.voting.credit_category?.trim() ?? "";
  if (category === "") {
    return refuse(
      "Choose a REP category. On the 6529 Network a decision's REP votes come from one category."
    );
  }
  if (!isRepCategoryName(category)) {
    return refuse(
      "On the 6529 Network a category uses only letters A-Z, numbers, spaces and & ' . - _ , ! ? ( ), and starts with a letter or number."
    );
  }
  return { source: CREDIT_REP, param: repCategoryId(category) };
}

function scheduleOf(
  draft: ApiCompetitionDraftInput,
  approve: boolean,
  nowMs: number
): Pick<DecisionConfig, "firstResult" | "gaps" | "rolling"> {
  const strategy = approve ? null : draft.rules.decisions_strategy;
  if (!strategy) {
    return { firstResult: 0n, gaps: [], rolling: false };
  }
  if (strategy.first_decision_time < nowMs + FIRST_RESULT_MARGIN_MS) {
    refuse("Pick a first result time at least 10 minutes from now.");
  }
  if (strategy.subsequent_decisions.length > MAX_GAPS) {
    refuse("On the 6529 Network a schedule has at most 16 intervals.");
  }
  const gaps = strategy.subsequent_decisions.map((gap) => ms(gap));
  if (
    gaps.some(
      (gap) => gap < PHASE1_PARAMS.MIN_GAP_MS || gap > PHASE1_PARAMS.MAX_GAP_MS
    )
  ) {
    refuse(
      "On the 6529 Network results are between an hour and 200 years apart."
    );
  }
  return {
    firstResult: ms(strategy.first_decision_time),
    gaps,
    rolling: strategy.is_rolling && gaps.length > 0,
  };
}

/** Throws unless an approval draft asks only what the chain takes. */
function assertApprovalTakes(draft: ApiCompetitionDraftInput): void {
  if ((draft.rules.winning_threshold_min_duration_ms ?? 0) > 0) {
    refuse(
      "On the 6529 Network an approval decision can't ask its threshold to hold for a time yet."
    );
  }
  if ((draft.rules.time_lock_ms ?? 0) > 0) {
    refuse(
      "On the 6529 Network an approval decision can't use time-weighted voting yet."
    );
  }
  const threshold = draft.rules.winning_threshold;
  if (threshold === null || threshold < 1) {
    refuse("An approval decision needs a threshold of at least 1.");
  }
}

/** Entries one person may make; none set is the chain's most, 255. */
function entriesOf(draft: ApiCompetitionDraftInput): number {
  const entries =
    draft.participation.no_of_applications_allowed_per_participant ??
    NO_ENTRY_LIMIT;
  if (entries < 1 || entries > PHASE1_PARAMS.MAX_ENTRIES_PER_AUTHOR) {
    refuse(
      "On the 6529 Network a person makes at most 255 entries in a decision."
    );
  }
  return entries;
}

/** The DecisionConfig of a draft, without its creditor and template. */
export function decisionConfigOf(
  draft: ApiCompetitionDraftInput,
  nowMs: number
): DecisionConfig {
  const approve = draft.rules.type === ApiCompetitionRulesInputTypeEnum.Approve;
  if (draft.participation.anonymous_submissions) {
    refuse(
      "Entries on the 6529 Network show who made them, so a decision there can't take anonymous entries."
    );
  }
  if (approve) {
    assertApprovalTakes(draft);
  }
  const winners = approve ? 1 : winnersOf(draft);
  if (winners > PHASE1_PARAMS.MAX_WINNERS) {
    refuse("On the 6529 Network a decision names at most 16 winners a result.");
  }
  const entries = entriesOf(draft);
  const credit = creditOf(draft);
  const max = PHASE1_PARAMS.MAX_VOTE_ABS;
  return {
    kind: approve ? KIND_APPROVE : KIND_RANK,
    creditSource: credit.source,
    creditParam: credit.param,
    creditor: ZERO_WORD,
    creditScope:
      draft.voting.credit_scope === ApiWaveCreditScope.Drop
        ? SCOPE_ENTRY
        : SCOPE_DECISION,
    creditMode: 1,
    minVote: draft.voting.forbid_negative_votes ? 0n : -max,
    maxVote: max,
    perEntryCap: ms(draft.rules.max_votes_per_identity_to_drop),
    participationStart: ms(draft.participation.period?.min),
    participationEnd: ms(draft.participation.period?.max),
    votingStart: ms(draft.voting.period?.min),
    votingEnd: ms(draft.voting.period?.max),
    ...scheduleOf(draft, approve, nowMs),
    scheduleEnd: 0n,
    timeLock: approve ? 0n : ms(draft.rules.time_lock_ms),
    winnersPerResult: winners,
    maxEntriesPerAuthor: entries,
    outcomeTemplateHash: ZERO_WORD,
    ballots: 1,
    threshold: approve ? BigInt(draft.rules.winning_threshold ?? 0) : 0n,
    holdMs: 0n,
    maxWinners: approve ? (draft.rules.max_winners ?? 0) : 0,
  };
}

/** A document ready to store: its bytes and the CID they have. */
interface DecisionDocumentBytes {
  readonly bytes: Uint8Array;
  readonly cid: Hex;
}

interface DecisionDocuments {
  readonly decision: DecisionDocumentBytes;
  /** Null when the draft has no outcomes. */
  readonly template: DecisionDocumentBytes | null;
  /** The template's commitment, zero without one. */
  readonly outcomeTemplateHash: Hex;
}

/**
 * The decision document (docClass 10) and the outcome template (docClass
 * 7) the site's index reads: the draft itself, its outcomes apart under a
 * fresh nonce (`nonceWord`, from `freshDocNonce`).
 */
export function decisionDocuments(
  draft: ApiCompetitionDraftInput,
  nonceWord: Hex
): DecisionDocuments {
  let template: DecisionDocumentBytes | null = null;
  let outcomeTemplateHash: Hex = ZERO_WORD;
  if (draft.outcomes.length > 0) {
    const bytes = docBytes({
      nonce: nonceWord.slice(0, 34).toLowerCase(),
      outcomes: draft.outcomes,
    });
    template = { bytes, cid: docCid(bytes) };
    outcomeTemplateHash = docCommitment(
      DocClass.OUTCOME_TEMPLATE,
      nonceWord,
      bytes
    );
  }
  const rules = Object.fromEntries(
    Object.entries(draft.rules).filter(([key]) => !WAVE_RULE_KEYS.includes(key))
  );
  const bytes = docBytes({
    v: 1,
    kind: "decision",
    title: draft.title,
    description: draft.description,
    participation: draft.participation,
    voting: draft.voting,
    rules,
    presentation: draft.presentation,
    outcome_template_cid: template?.cid ?? null,
  });
  return {
    decision: { bytes, cid: docCid(bytes) },
    template,
    outcomeTemplateHash,
  };
}

/**
 * Throws, in plain words, when the chain would refuse `body` for its own
 * rules (P61 1.16: DECISION_CREATE's step 6, the config's 25 rules), so
 * nothing is signed. The cases the editor can reach are refused earlier
 * with their own sentence; this is the backstop.
 */
export function assertDecisionCreatable(
  body: DecisionCreateBody,
  principal: Hex
): void {
  const problem = checkBodyRules(DECISION_CREATE, body, {
    principal,
    headerNotBefore: 0n,
  });
  if (problem !== null) {
    refuse(
      "The 6529 Network wouldn't take these decision settings. Check the dates, votes and winners, then try again."
    );
  }
}
