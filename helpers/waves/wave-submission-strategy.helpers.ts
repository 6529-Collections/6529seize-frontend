import "@/i18n/namespaces/wave-feedback";
import type { MessageKey } from "@/i18n/messages";
import { ApiWaveParticipationIdentitySubmissionAllowDuplicates } from "@/generated/models/ApiWaveParticipationIdentitySubmissionAllowDuplicates";
import { ApiWaveParticipationIdentitySubmissionWhoCanBeSubmitted } from "@/generated/models/ApiWaveParticipationIdentitySubmissionWhoCanBeSubmitted";

type WaveIdentitySubmissionOptionCopy = {
  readonly label: MessageKey;
  readonly summary: MessageKey;
  readonly description: MessageKey;
};

export const WAVE_IDENTITY_WHO_CAN_BE_SUBMITTED_COPY: Record<
  ApiWaveParticipationIdentitySubmissionWhoCanBeSubmitted,
  WaveIdentitySubmissionOptionCopy
> = {
  [ApiWaveParticipationIdentitySubmissionWhoCanBeSubmitted.OnlyMyself]: {
    label: "waveFeedback.identity.onlyMyself.label",
    summary: "waveFeedback.identity.onlyMyself.summary",
    description: "waveFeedback.identity.onlyMyself.description",
  },
  [ApiWaveParticipationIdentitySubmissionWhoCanBeSubmitted.OnlyOthers]: {
    label: "waveFeedback.identity.onlyOthers.label",
    summary: "waveFeedback.identity.onlyOthers.summary",
    description: "waveFeedback.identity.onlyOthers.description",
  },
  [ApiWaveParticipationIdentitySubmissionWhoCanBeSubmitted.Everyone]: {
    label: "waveFeedback.identity.everyone.label",
    summary: "waveFeedback.identity.everyone.summary",
    description: "waveFeedback.identity.everyone.description",
  },
};

export const WAVE_IDENTITY_DUPLICATES_COPY: Record<
  ApiWaveParticipationIdentitySubmissionAllowDuplicates,
  WaveIdentitySubmissionOptionCopy
> = {
  [ApiWaveParticipationIdentitySubmissionAllowDuplicates.NeverAllow]: {
    label: "waveFeedback.identity.neverAllow.label",
    summary: "waveFeedback.identity.neverAllow.label",
    description: "waveFeedback.identity.neverAllow.description",
  },
  [ApiWaveParticipationIdentitySubmissionAllowDuplicates.AllowAfterWin]: {
    label: "waveFeedback.identity.allowAfterWin.label",
    summary: "waveFeedback.identity.allowAfterWin.label",
    description: "waveFeedback.identity.allowAfterWin.description",
  },
  [ApiWaveParticipationIdentitySubmissionAllowDuplicates.AlwaysAllow]: {
    label: "waveFeedback.identity.alwaysAllow.label",
    summary: "waveFeedback.identity.alwaysAllow.label",
    description: "waveFeedback.identity.alwaysAllow.description",
  },
};
