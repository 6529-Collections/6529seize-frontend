import type { ApiCompetitionDraftInput } from "@/generated/models/ApiCompetitionDraftInput";
import { ApiCompetitionRulesInputTypeEnum } from "@/generated/models/ApiCompetitionRulesInput";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import type { CreateWaveConfig } from "@/types/waves.types";

/** A form for the 6529 Network starts on a credit it takes: TDH unless REP. */
export function chainDecisionForm(form: CreateWaveConfig): CreateWaveConfig {
  return form.voting.type === ApiWaveCreditType.Tdh ||
    form.voting.type === ApiWaveCreditType.Rep
    ? form
    : { ...form, voting: { ...form.voting, type: ApiWaveCreditType.Tdh } };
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
