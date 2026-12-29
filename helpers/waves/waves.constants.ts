import "@/i18n/namespaces/wave-feedback";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/waves-right-panel";
import "@/i18n/namespaces/wave-create";
import { t, type MessageKey } from "@/i18n/messages";
import { ApiWaveCreditScope } from "@/generated/models/ApiWaveCreditScope";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { CreateWaveGroupConfigType, CreateWaveStep } from "@/types/waves.types";

export const WAVE_TYPE_LABEL_KEYS: Record<ApiWaveType, MessageKey> = {
  [ApiWaveType.Chat]: "waves.sidebar.rightPanel.settings.chat",
  [ApiWaveType.Rank]: "waveFeedback.type.rank",
  [ApiWaveType.Approve]: "waveFeedback.type.approve",
};

export const getWaveVoteScopeMaxLabel = (
  scope?: ApiWaveCreditScope | null,
  locale: SupportedLocale = DEFAULT_LOCALE
): string =>
  scope === ApiWaveCreditScope.Drop
    ? t(locale, "waveFeedback.vote.maxDrop")
    : t(locale, "waveFeedback.vote.maxWave");

// xTDH is retired: XTDH and TDH + XTDH waves count the voter's TDH alone.
export const WAVE_VOTING_LABELS: Record<ApiWaveCreditType, string> = {
  [ApiWaveCreditType.Tdh]: "TDH",
  [ApiWaveCreditType.Xtdh]: "TDH",
  [ApiWaveCreditType.TdhPlusXtdh]: "TDH",
  [ApiWaveCreditType.Rep]: "Rep",
  [ApiWaveCreditType.CardSetTdh]: "Card Set TDH",
};

// Perpetual rank waves never award outcomes, so their flow skips the
// Outcomes step entirely (steps already vary by wave type).
export const getCreateWaveMainSteps = ({
  waveType,
  ongoingRanking,
}: {
  readonly waveType: ApiWaveType;
  readonly ongoingRanking: boolean;
}): CreateWaveStep[] => {
  const steps = CREATE_WAVE_MAIN_STEPS[waveType];
  if (waveType === ApiWaveType.Rank && ongoingRanking) {
    return steps.filter((step) => step !== CreateWaveStep.OUTCOMES);
  }
  return steps;
};

const CREATE_WAVE_MAIN_STEPS: Record<ApiWaveType, CreateWaveStep[]> = {
  [ApiWaveType.Chat]: [
    CreateWaveStep.OVERVIEW,
    CreateWaveStep.GROUPS,
    CreateWaveStep.RULES,
    CreateWaveStep.DESCRIPTION,
    CreateWaveStep.REVIEW,
  ],
  [ApiWaveType.Rank]: [
    CreateWaveStep.OVERVIEW,
    CreateWaveStep.GROUPS,
    CreateWaveStep.DATES,
    CreateWaveStep.DROPS,
    CreateWaveStep.VOTING,
    CreateWaveStep.OUTCOMES,
    CreateWaveStep.RULES,
    CreateWaveStep.DESCRIPTION,
    CreateWaveStep.REVIEW,
  ],
  [ApiWaveType.Approve]: [
    CreateWaveStep.OVERVIEW,
    CreateWaveStep.GROUPS,
    CreateWaveStep.DATES,
    CreateWaveStep.DROPS,
    CreateWaveStep.VOTING,
    CreateWaveStep.OUTCOMES,
    CreateWaveStep.RULES,
    CreateWaveStep.DESCRIPTION,
    CreateWaveStep.REVIEW,
  ],
};

export const CREATE_WAVE_GROUPS: Record<
  ApiWaveType,
  CreateWaveGroupConfigType[]
> = {
  [ApiWaveType.Chat]: [
    CreateWaveGroupConfigType.CAN_VIEW,
    CreateWaveGroupConfigType.CAN_CHAT,
    CreateWaveGroupConfigType.ADMIN,
  ],
  [ApiWaveType.Rank]: [
    CreateWaveGroupConfigType.CAN_VIEW,
    CreateWaveGroupConfigType.CAN_DROP,
    CreateWaveGroupConfigType.CAN_VOTE,
    CreateWaveGroupConfigType.CAN_CHAT,
    CreateWaveGroupConfigType.ADMIN,
  ],
  [ApiWaveType.Approve]: [
    CreateWaveGroupConfigType.CAN_VIEW,
    CreateWaveGroupConfigType.CAN_DROP,
    CreateWaveGroupConfigType.CAN_VOTE,
    CreateWaveGroupConfigType.CAN_CHAT,
    CreateWaveGroupConfigType.ADMIN,
  ],
};

const CREATE_WAVE_STEP_KEYS: Record<CreateWaveStep, MessageKey> = {
  [CreateWaveStep.OVERVIEW]: "waves.create.review.setup",
  [CreateWaveStep.GROUPS]: "waves.create.groups.title",
  [CreateWaveStep.DATES]: "waves.create.dates.title",
  [CreateWaveStep.DROPS]: "waves.create.drops.title",
  [CreateWaveStep.RULES]: "waves.create.rules.title",
  [CreateWaveStep.VOTING]: "waves.sidebar.rightPanel.specs.voting",
  [CreateWaveStep.APPROVAL]: "waveFeedback.type.approval",
  [CreateWaveStep.OUTCOMES]: "waves.create.outcomes.title",
  [CreateWaveStep.DESCRIPTION]: "waves.create.description.title",
  [CreateWaveStep.REVIEW]: "waves.create.review.title",
};

export const getCreateWaveStepLabel = ({
  step,
  waveType,
  locale,
}: {
  readonly step: CreateWaveStep;
  readonly waveType: ApiWaveType;
  readonly locale: SupportedLocale;
}): string => {
  if (step === CreateWaveStep.VOTING && waveType === ApiWaveType.Chat) {
    return t(locale, "waveFeedback.type.rating");
  }
  return t(locale, CREATE_WAVE_STEP_KEYS[step]);
};

const CREATE_WAVE_GROUP_KEYS: Record<CreateWaveGroupConfigType, MessageKey> = {
  [CreateWaveGroupConfigType.CAN_VIEW]: "waves.create.groups.viewGroupName",
  [CreateWaveGroupConfigType.CAN_DROP]: "waveFeedback.access.drop",
  [CreateWaveGroupConfigType.CAN_VOTE]: "waveFeedback.access.vote",
  [CreateWaveGroupConfigType.CAN_CHAT]: "waveFeedback.access.chat",
  [CreateWaveGroupConfigType.ADMIN]: "waves.create.groups.adminGroupName",
};

export const getCreateWaveGroupLabel = (
  locale: SupportedLocale,
  waveType: ApiWaveType,
  groupType: CreateWaveGroupConfigType
): string =>
  groupType === CreateWaveGroupConfigType.CAN_VOTE &&
  waveType === ApiWaveType.Chat
    ? t(locale, "waveFeedback.access.rate")
    : t(locale, CREATE_WAVE_GROUP_KEYS[groupType]);

export const getCreateWaveDefaultGroupLabel = (
  locale: SupportedLocale,
  groupType: CreateWaveGroupConfigType
): string =>
  groupType === CreateWaveGroupConfigType.ADMIN
    ? t(locale, "waveFeedback.access.onlyMe")
    : t(
        locale,
        "waves.sidebar.rightPanel.configuration.chat.replies.audience.everyone"
      );
