import type { ApiCompetitionDraftInput } from "@/generated/models/ApiCompetitionDraftInput";
import { ApiCompetitionRulesInputTypeEnum } from "@/generated/models/ApiCompetitionRulesInput";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import type { CreateWaveConfig } from "@/types/waves.types";

/** Whether the 6529 Network counts votes of this credit: TDH or REP. */
const takesCredit = (credit: ApiWaveCreditType | null): boolean =>
  credit === ApiWaveCreditType.Tdh || credit === ApiWaveCreditType.Rep;

/** A form for the 6529 Network starts on a credit it takes: TDH unless REP. */
export function chainDecisionForm(form: CreateWaveConfig): CreateWaveConfig {
  return takesCredit(form.voting.type)
    ? form
    : { ...form, voting: { ...form.voting, type: ApiWaveCreditType.Tdh } };
}

/**
 * What a draft saved before its wave moved asks for that the 6529 Network
 * doesn't take yet, so its editor leaves it out there: a vote credit other
 * than TDH or REP (TDH counts instead), anonymous entries, and an
 * approval's threshold hold and time weighting.
 */
export interface ChainLeftOut {
  readonly credit: ApiWaveCreditType | null;
  readonly anonymous: boolean;
  readonly hold: boolean;
  readonly timeWeighted: boolean;
}

export function chainLeftOut(
  draft: ApiCompetitionDraftInput | undefined
): ChainLeftOut {
  if (draft === undefined) {
    return { credit: null, anonymous: false, hold: false, timeWeighted: false };
  }
  const approve = draft.rules.type === ApiCompetitionRulesInputTypeEnum.Approve;
  return {
    credit: takesCredit(draft.voting.credit_type)
      ? null
      : draft.voting.credit_type,
    anonymous: draft.participation.anonymous_submissions === true,
    hold: approve && (draft.rules.winning_threshold_min_duration_ms ?? 0) > 0,
    timeWeighted: approve && (draft.rules.time_lock_ms ?? 0) > 0,
  };
}

/**
 * A draft for the 6529 Network leaves out what it can't take, which its
 * editor doesn't show: entries are never anonymous, and an approval has no
 * time weighting and no threshold hold.
 */
export function chainDecisionDraft(
  draft: ApiCompetitionDraftInput
): ApiCompetitionDraftInput {
  const participation = {
    ...draft.participation,
    anonymous_submissions: false,
  };
  return draft.rules.type === ApiCompetitionRulesInputTypeEnum.Approve
    ? {
        ...draft,
        participation,
        rules: {
          ...draft.rules,
          time_lock_ms: null,
          winning_threshold_min_duration_ms: null,
        },
      }
    : { ...draft, participation };
}
