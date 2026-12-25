import { bytesToString, keccak256, type Hex } from "viem";
import { repCategoryId } from "@/lib/chain/codec/ids";
import { PHASE1_PARAMS } from "@/lib/chain/codec/rules";
import type { ApiCompetitionDraftInput } from "@/generated/models/ApiCompetitionDraftInput";
import { ApiCompetitionRulesInputTypeEnum } from "@/generated/models/ApiCompetitionRulesInput";
import { ApiWaveCreditScope } from "@/generated/models/ApiWaveCreditScope";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import { ApiWaveOutcomeType } from "@/generated/models/ApiWaveOutcomeType";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import {
  assertDecisionCreatable,
  decisionConfigOf,
  decisionDocuments,
  FIRST_RESULT_MARGIN_MS,
} from "@/lib/chain-waves/decisionConfig";
import { docCid, docCommitment, DocClass } from "@/lib/chain-waves/docs";

const NOW = 1_800_000_000_000;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const ZERO: Hex = `0x${"00".repeat(32)}`;
const MAX = PHASE1_PARAMS.MAX_VOTE_ABS;
const NONCE: Hex = `0x${"ab".repeat(16)}${"00".repeat(16)}`;
const PRINCIPAL: Hex = `0x${"11".repeat(32)}`;

function rankDraft(
  patch: {
    readonly participation?: Partial<ApiCompetitionDraftInput["participation"]>;
    readonly voting?: Partial<ApiCompetitionDraftInput["voting"]>;
    readonly rules?: Partial<ApiCompetitionDraftInput["rules"]>;
    readonly outcomes?: ApiCompetitionDraftInput["outcomes"];
  } = {}
): ApiCompetitionDraftInput {
  return {
    title: "Pick of the week",
    description: "Weekly pick",
    participation: {
      scope: { group_id: "group-submit" },
      no_of_applications_allowed_per_participant: 2,
      required_media: [],
      required_metadata: [],
      signature_required: false,
      terms: null,
      period: { min: NOW, max: NOW + 7 * DAY },
      ...patch.participation,
    },
    voting: {
      scope: { group_id: null },
      credit_type: ApiWaveCreditType.Tdh,
      credit_scope: ApiWaveCreditScope.Wave,
      credit_category: null,
      creditor_id: null,
      signature_required: false,
      period: { min: NOW, max: null },
      forbid_negative_votes: false,
      ...patch.voting,
    },
    rules: {
      type: ApiCompetitionRulesInputTypeEnum.Rank,
      winning_threshold: null,
      winning_threshold_min_duration_ms: null,
      max_winners: null,
      max_votes_per_identity_to_drop: 1000,
      time_lock_ms: HOUR,
      decisions_strategy: {
        first_decision_time: NOW + DAY,
        subsequent_decisions: [DAY, 2 * DAY],
        is_rolling: true,
      },
      ...patch.rules,
    },
    outcomes: patch.outcomes ?? [],
    presentation: [],
  } as ApiCompetitionDraftInput;
}

const approveRules = {
  type: ApiCompetitionRulesInputTypeEnum.Approve,
  winning_threshold: 5,
  winning_threshold_min_duration_ms: null,
  max_winners: 3,
  time_lock_ms: null,
  decisions_strategy: null,
};

const refusal = (run: () => unknown): string => {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(ChainOperationError);
    return (error as Error).message;
  }
  throw new Error("expected a refusal");
};

describe("decisionConfigOf", () => {
  it("maps a RANK draft as the waves import does", () => {
    expect(decisionConfigOf(rankDraft(), NOW)).toEqual({
      kind: 1,
      creditSource: 1,
      creditParam: ZERO,
      creditor: ZERO,
      creditScope: 1,
      creditMode: 1,
      minVote: -MAX,
      maxVote: MAX,
      perEntryCap: 1000n,
      participationStart: BigInt(NOW),
      participationEnd: BigInt(NOW + 7 * DAY),
      votingStart: BigInt(NOW),
      votingEnd: 0n,
      firstResult: BigInt(NOW + DAY),
      gaps: [BigInt(DAY), BigInt(2 * DAY)],
      rolling: true,
      scheduleEnd: 0n,
      timeLock: BigInt(HOUR),
      winnersPerResult: 1,
      maxEntriesPerAuthor: 2,
      outcomeTemplateHash: ZERO,
      ballots: 1,
      threshold: 0n,
      holdMs: 0n,
      maxWinners: 0,
    });
  });

  it("maps an APPROVE draft: threshold and max winners, no schedule", () => {
    const config = decisionConfigOf(rankDraft({ rules: approveRules }), NOW);
    expect(config).toMatchObject({
      kind: 2,
      firstResult: 0n,
      gaps: [],
      rolling: false,
      timeLock: 0n,
      winnersPerResult: 1,
      threshold: 5n,
      maxWinners: 3,
    });
  });

  it("maps REP to its category, entry scope and no negative votes", () => {
    const config = decisionConfigOf(
      rankDraft({
        voting: {
          credit_type: ApiWaveCreditType.Rep,
          credit_category: "Curation",
          credit_scope: ApiWaveCreditScope.Drop,
          forbid_negative_votes: true,
        },
      }),
      NOW
    );
    expect(config).toMatchObject({
      creditSource: 4,
      creditParam: repCategoryId("Curation"),
      creditScope: 2,
      minVote: 0n,
    });
  });

  it("keeps an ongoing ranking with no result time and no end", () => {
    const config = decisionConfigOf(
      rankDraft({ rules: { decisions_strategy: null } }),
      NOW
    );
    expect(config).toMatchObject({
      firstResult: 0n,
      gaps: [],
      rolling: false,
      votingEnd: 0n,
    });
  });

  it("gives no entry limit as 255 and names the longest outcome's places", () => {
    const config = decisionConfigOf(
      rankDraft({
        participation: { no_of_applications_allowed_per_participant: null },
        outcomes: [
          {
            type: ApiWaveOutcomeType.Manual,
            description: "Prize",
            distribution: [{ amount: 1 }, { amount: 2 }, { amount: 3 }],
          },
        ],
      }),
      NOW
    );
    expect(config.maxEntriesPerAuthor).toBe(255);
    expect(config.winnersPerResult).toBe(3);
  });

  it.each([
    [
      "xTDH",
      rankDraft({ voting: { credit_type: ApiWaveCreditType.Xtdh } }),
      "counts TDH or REP votes",
    ],
    [
      "TDH + xTDH",
      rankDraft({ voting: { credit_type: ApiWaveCreditType.TdhPlusXtdh } }),
      "counts TDH or REP votes",
    ],
    [
      "REP with no category",
      rankDraft({ voting: { credit_type: ApiWaveCreditType.Rep } }),
      "Choose a REP category",
    ],
    [
      "anonymous entries",
      rankDraft({ participation: { anonymous_submissions: true } }),
      "can't take anonymous entries",
    ],
    [
      "an APPROVE hold",
      rankDraft({
        rules: { ...approveRules, winning_threshold_min_duration_ms: HOUR },
      }),
      "hold for a time",
    ],
    [
      "APPROVE time-weighted voting",
      rankDraft({ rules: { ...approveRules, time_lock_ms: HOUR } }),
      "time-weighted voting",
    ],
    [
      "APPROVE with no threshold",
      rankDraft({ rules: { ...approveRules, winning_threshold: null } }),
      "threshold of at least 1",
    ],
    [
      "a first result too soon",
      rankDraft({
        rules: {
          decisions_strategy: {
            first_decision_time: NOW + FIRST_RESULT_MARGIN_MS - 1,
            subsequent_decisions: [],
            is_rolling: false,
          },
        },
      }),
      "at least 10 minutes from now",
    ],
    [
      "a gap under an hour",
      rankDraft({
        rules: {
          decisions_strategy: {
            first_decision_time: NOW + DAY,
            subsequent_decisions: [HOUR - 1],
            is_rolling: false,
          },
        },
      }),
      "between an hour and 200 years apart",
    ],
    [
      "a gap over 200 years",
      rankDraft({
        rules: {
          decisions_strategy: {
            first_decision_time: NOW + DAY,
            subsequent_decisions: [200 * 365 * DAY + 1],
            is_rolling: false,
          },
        },
      }),
      "between an hour and 200 years apart",
    ],
    [
      "17 winners a result",
      rankDraft({
        outcomes: [
          {
            type: ApiWaveOutcomeType.Manual,
            description: "Prize",
            distribution: Array.from({ length: 17 }, () => ({ amount: 1 })),
          },
        ],
      }),
      "at most 16 winners",
    ],
    [
      "256 entries per person",
      rankDraft({
        participation: { no_of_applications_allowed_per_participant: 256 },
      }),
      "at most 255 entries",
    ],
  ])("refuses %s before anything is signed", (_name, draft, words) => {
    expect(refusal(() => decisionConfigOf(draft, NOW))).toContain(words);
  });
});

describe("decisionDocuments", () => {
  it("writes the draft as the decision document the index reads", () => {
    const draft = rankDraft();
    const { decision, template, outcomeTemplateHash } = decisionDocuments(
      draft,
      NONCE
    );
    expect(template).toBeNull();
    expect(outcomeTemplateHash).toBe(ZERO);
    expect(decision.cid).toBe(docCid(decision.bytes));
    const doc = JSON.parse(bytesToString(decision.bytes)) as Record<
      string,
      unknown
    >;
    expect(doc).toMatchObject({
      v: 1,
      kind: "decision",
      title: "Pick of the week",
      description: "Weekly pick",
      participation: draft.participation,
      voting: draft.voting,
      outcome_template_cid: null,
    });
    expect(doc["rules"]).toEqual(draft.rules);
  });

  it("keeps outcomes in a committed template the document names", () => {
    const outcomes = [
      {
        type: ApiWaveOutcomeType.Manual,
        description: "Prize",
        distribution: [{ amount: 1 }],
      },
    ];
    const { decision, template, outcomeTemplateHash } = decisionDocuments(
      rankDraft({ outcomes }),
      NONCE
    );
    expect(template).not.toBeNull();
    const bytes = template?.bytes ?? new Uint8Array();
    expect(JSON.parse(bytesToString(bytes))).toEqual({
      nonce: `0x${"ab".repeat(16)}`,
      outcomes,
    });
    expect(outcomeTemplateHash).toBe(
      docCommitment(DocClass.OUTCOME_TEMPLATE, NONCE, bytes)
    );
    expect(keccak256(bytes)).not.toBe(outcomeTemplateHash);
    const doc = JSON.parse(bytesToString(decision.bytes)) as Record<
      string,
      unknown
    >;
    expect(doc["outcome_template_cid"]).toBe(template?.cid);
    expect(doc).not.toHaveProperty("outcomes");
  });
});

describe("assertDecisionCreatable", () => {
  const body = (patch: Record<string, unknown> = {}) => ({
    waveId: `0x${"22".repeat(32)}` as Hex,
    expectedVersion: 1,
    submitGroup: { groupId: ZERO, version: 0 },
    voteGroup: { groupId: ZERO, version: 0 },
    metadataCid: "0x" as Hex,
    decision: { ...decisionConfigOf(rankDraft(), NOW), ...patch },
  });

  it("passes a body the chain takes", () => {
    expect(() => assertDecisionCreatable(body(), PRINCIPAL)).not.toThrow();
  });

  it("refuses, with plain words, a body the chain's rules refuse", () => {
    expect(
      refusal(() => assertDecisionCreatable(body({ holdMs: 1n }), PRINCIPAL))
    ).toContain("wouldn't take these decision settings");
  });
});
