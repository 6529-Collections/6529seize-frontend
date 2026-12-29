import "@/i18n/namespaces/wave-results-panel";
import "@/i18n/namespaces/wave-creation-settings";
import "@/i18n/namespaces/wave-feedback";
import { formatNumber } from "@/i18n/format";
import type { ApiGroupDetails } from "@/generated/models/ApiGroupDetails";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { getCreateWaveEndDate } from "@/helpers/waves/create-wave.helpers";
import { normalizeWaveCustomRules } from "@/helpers/waves/wave-metadata.helpers";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/waves-right-panel";
import "@/i18n/namespaces/wave-create";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import { WAVE_TYPE_LABEL_KEYS } from "@/helpers/waves/waves.constants";
import type { CreateWaveConfig } from "@/types/waves.types";
import {
  CREDIT_SCOPE_KEYS,
  getRuleCreditLabel,
  formatDuration,
  formatFiniteNumber,
  formatPeriod,
  getApprovalThresholdLabel,
  getCardSetLabel,
  getChatStatusRow,
  getCreateChatAccessRow,
  getCreateGroupLabel,
  getCreditProfileLabel,
  getDecisionRows,
  getOutcomeCountLabel,
  getRequiredMediaLabel,
  getRequiredMetadataLabel,
  getSubmissionStrategyRows,
  getTermsLabel,
  type WaveRuleRow,
  type WaveRuleSection,
  type WaveRules,
} from "./wave-rules.shared";

interface CreateRulesContext {
  readonly locale: SupportedLocale;
  readonly config: CreateWaveConfig;
  readonly groupsCache: Readonly<Record<string, ApiGroupDetails>> | undefined;
  readonly endDate: number | null;
  readonly creditLabel: string;
  readonly isChatWave: boolean;
}

const getOptionalRulesText = (value: string): string | null =>
  value.length > 0 ? value : null;

const getRankScheduleRows = (
  config: CreateWaveConfig,
  locale: SupportedLocale
): WaveRuleRow[] => {
  if (config.overview.type !== ApiWaveType.Rank) {
    return [];
  }

  if (config.dates.ongoingRanking) {
    return [
      {
        id: "ongoing-ranking",
        label: t(locale, "waves.rules.schedule.winnerAnnouncements.label"),
        value: t(locale, "waves.rules.schedule.winnerAnnouncements.none"),
      },
    ];
  }

  return getDecisionRows(
    {
      first_decision_time: config.dates.firstDecisionTime,
      subsequent_decisions: config.dates.subsequentDecisions,
      is_rolling: config.dates.isRolling,
    },
    undefined,
    locale
  );
};

const getCreateOverviewSection = ({
  locale,
  config,
}: CreateRulesContext): WaveRuleSection => ({
  id: "overview",
  title: t(locale, "waves.sidebar.rightPanel.configuration.wave"),
  rows: [
    {
      id: "wave-type",
      label: t(locale, "waves.sidebar.rightPanel.specs.type"),
      value:
        config.overview.type === ApiWaveType.Rank && config.dates.ongoingRanking
          ? t(locale, "waves.rules.schedule.perpetualRankType")
          : t(locale, WAVE_TYPE_LABEL_KEYS[config.overview.type]),
    },
  ],
});

const getCreateDropAndVoteRows = ({
  locale,
  config,
  groupsCache,
  isChatWave,
}: CreateRulesContext): WaveRuleRow[] => {
  if (isChatWave) {
    return [];
  }

  return [
    {
      id: "can-drop",
      label: t(locale, "waveFeedback.access.drop"),
      value: getCreateGroupLabel({
        locale,
        groupId: config.groups.canDrop,
        groupsCache,
        fallback: t(locale, "waves.chatSettings.access.public"),
      }),
    },
    {
      id: "can-vote",
      label: t(locale, "waveFeedback.access.vote"),
      value: getCreateGroupLabel({
        locale,
        groupId: config.groups.canVote,
        groupsCache,
        fallback: t(locale, "waves.chatSettings.access.public"),
      }),
    },
  ];
};

const getCreateChatRows = ({
  locale,
  config,
  groupsCache,
  isChatWave,
}: CreateRulesContext): WaveRuleRow[] => {
  const chatAccessRow = getCreateChatAccessRow({
    locale,
    groupId: config.groups.canChat,
    groupsCache,
  });

  if (isChatWave) {
    return [chatAccessRow];
  }

  return [
    getChatStatusRow({ locale, enabled: config.chat.enabled }),
    chatAccessRow,
  ];
};

const getCreateAccessSection = (
  context: CreateRulesContext
): WaveRuleSection => {
  const { config, groupsCache, locale } = context;

  return {
    id: "access",
    title: t(locale, "waves.create.groups.title"),
    rows: [
      {
        id: "can-view",
        label: t(locale, "waves.chatSettings.groups.view"),
        value: getCreateGroupLabel({
          locale,
          groupId: config.groups.canView,
          groupsCache,
          fallback: t(locale, "waves.chatSettings.access.public"),
        }),
      },
      ...getCreateDropAndVoteRows(context),
      ...getCreateChatRows(context),
      {
        id: "admin",
        label: t(locale, "waves.create.groups.adminGroupName"),
        value: getCreateGroupLabel({
          locale,
          groupId: config.groups.admin,
          groupsCache,
          fallback: t(locale, "waveFeedback.access.onlyMe"),
        }),
      },
    ],
  };
};

const getCreateTimingSection = ({
  locale,
  config,
  endDate,
}: CreateRulesContext): WaveRuleSection => ({
  id: "timing",
  title: t(locale, "waves.create.dates.title"),
  rows: [
    {
      id: "submission-window",
      label: t(locale, "waveFeedback.schedule.submissionWindow"),
      value: formatPeriod(
        {
          min: config.dates.submissionStartDate,
          max: endDate,
        },
        undefined,
        locale
      ),
    },
    {
      id: "voting-window",
      label: t(locale, "waveFeedback.schedule.votingWindow"),
      value: formatPeriod(
        {
          min: config.dates.votingStartDate,
          max: endDate,
        },
        undefined,
        locale
      ),
    },
    ...getRankScheduleRows(config, locale),
  ],
});

const getCreateSubmissionsSection = ({
  locale,
  config,
}: CreateRulesContext): WaveRuleSection => ({
  id: "submissions",
  title: t(locale, "waveFeedback.submission.heading"),
  rows: [
    ...getSubmissionStrategyRows(config.drops.submissionStrategy, locale),
    {
      id: "required-media",
      label: t(locale, "waveFeedback.submission.media"),
      value: getRequiredMediaLabel(config.drops.requiredTypes, locale),
    },
    {
      id: "required-metadata",
      label: t(locale, "waves.creationSettings.metadata.requiredHeading"),
      value: getRequiredMetadataLabel(config.drops.requiredMetadata, locale),
    },
    {
      id: "max-submissions",
      label: t(locale, "waves.create.drops.maxSimultaneousSubmissions.label"),
      value:
        formatFiniteNumber(
          config.drops.noOfApplicationsAllowedPerParticipant,
          locale
        ) ?? t(locale, "waveFeedback.voting.unlimited"),
    },
    {
      id: "terms",
      label: t(locale, "waveFeedback.submission.signatureHeading"),
      value: getTermsLabel({
        locale,
        signatureRequired: config.drops.signatureRequired,
        terms: config.drops.terms,
      }),
    },
    {
      id: "admin-delete",
      label: t(locale, "waveFeedback.submission.adminDelete"),
      value: config.drops.adminCanDeleteDrops
        ? t(locale, "waves.chatSettings.status.enabled")
        : t(locale, "waves.chatSettings.status.disabled"),
    },
  ],
});

const formatAveragingInterval = (
  {
    averagingInterval,
    averagingIntervalUnit,
  }: CreateWaveConfig["voting"]["timeWeighted"],
  locale: SupportedLocale
): string =>
  locale === DEFAULT_LOCALE || locale === "en-GB"
    ? `${averagingInterval} ${averagingIntervalUnit}`
    : formatNumber(locale, averagingInterval, {
        style: "unit",
        unit: averagingIntervalUnit === "minutes" ? "minute" : "hour",
        unitDisplay: "long",
        maximumFractionDigits: 20,
      });

const getCreateVotingSection = ({
  locale,
  config,
  creditLabel,
}: CreateRulesContext): WaveRuleSection => ({
  id: "voting",
  title: t(locale, "waves.sidebar.rightPanel.specs.voting"),
  rows: [
    {
      id: "credit-type",
      label: t(locale, "waveFeedback.voting.creditType"),
      value: creditLabel,
    },
    {
      id: "credit-scope",
      label: t(locale, "waveFeedback.voting.scope"),
      value: t(locale, CREDIT_SCOPE_KEYS[config.voting.creditScope]),
    },
    {
      id: "credit-category",
      label: t(locale, "waveFeedback.voting.category"),
      value:
        config.voting.category ??
        t(locale, "waveFeedback.voting.allCategories"),
    },
    {
      id: "credit-profile",
      label: t(locale, "waveFeedback.voting.profile"),
      value: getCreditProfileLabel({
        locale,
        profileId: config.voting.profileId,
        profileHandle: null,
      }),
    },
    {
      id: "card-set",
      label: t(locale, "waveFeedback.voting.cards"),
      value:
        config.voting.type === ApiWaveCreditType.CardSetTdh
          ? getCardSetLabel(config.voting.creditNfts, locale)
          : t(locale, "waveFeedback.voting.unused"),
    },
    {
      id: "negative-voting",
      label: t(locale, "waveFeedback.voting.negative"),
      value: config.voting.allowNegativeVotes
        ? t(locale, "waveFeedback.voting.allowed")
        : t(locale, "waveFeedback.voting.blocked"),
    },
    {
      id: "max-votes",
      label: t(locale, "waveFeedback.voting.max"),
      value:
        formatFiniteNumber(config.voting.maxVotesPerIdentityPerDrop, locale) ??
        t(locale, "waveFeedback.voting.unlimited"),
    },
    {
      id: "time-weighted",
      label: t(locale, "waveFeedback.voting.weighted"),
      value: config.voting.timeWeighted.enabled
        ? formatAveragingInterval(config.voting.timeWeighted, locale)
        : t(locale, "waves.sidebar.rightPanel.configuration.chat.slowMode.off"),
    },
  ],
});

const getCreateOutcomesSection = ({
  locale,
  config,
}: CreateRulesContext): WaveRuleSection => {
  // Perpetual rank waves submit with no outcomes and a hidden outcomes tab
  // regardless of the stored config, so the summary reports the effective
  // state rather than the raw values.
  const isPerpetualRank =
    config.overview.type === ApiWaveType.Rank &&
    Boolean(config.dates.ongoingRanking);
  // "None yet" would imply outcomes are still coming; a perpetual wave never
  // has any.
  const outcomesCountLabel = isPerpetualRank
    ? t(locale, "waves.rules.schedule.outcomesNotAvailable")
    : getOutcomeCountLabel(config.outcomes.length, locale);

  return {
    id: "outcomes",
    title: t(locale, "waves.create.outcomes.title"),
    rows: [
      {
        id: "outcomes-count",
        label: t(locale, "waveFeedback.outcomes.summary"),
        value: outcomesCountLabel,
      },
    ],
  };
};

const getCreateApprovalSection = ({
  locale,
  config,
  creditLabel,
  endDate,
}: CreateRulesContext): WaveRuleSection => ({
  id: "approval",
  title: t(locale, "waveFeedback.type.approval"),
  rows: [
    {
      id: "approval-threshold",
      label: t(locale, "waves.creationSettings.vote.approvalThresholdLabel"),
      value: getApprovalThresholdLabel({
        locale,
        approvalThreshold: formatFiniteNumber(
          config.approval.threshold,
          locale
        ),
        creditLabel,
      }),
    },
    {
      id: "approval-hold",
      label: t(locale, "waves.resultsPanel.approvalHelp.holdTime"),
      value:
        formatDuration(config.approval.thresholdTimeMs, locale) ??
        t(locale, "waveFeedback.schedule.immediate"),
    },
    {
      id: "approval-max",
      label: t(locale, "waveFeedback.approval.max"),
      value:
        formatFiniteNumber(config.approval.maxWinners, locale) ??
        t(locale, "waveFeedback.voting.unlimited"),
    },
    {
      id: "approval-window",
      label: t(locale, "waves.resultsPanel.approvalHelp.approvalWindow"),
      value: formatPeriod(
        {
          min: config.dates.votingStartDate,
          max: endDate,
        },
        undefined,
        locale
      ),
    },
  ],
});

const getCreateAutomaticSections = (
  context: CreateRulesContext
): WaveRuleSection[] => {
  const sections = [
    getCreateOverviewSection(context),
    getCreateAccessSection(context),
  ];

  if (context.isChatWave) {
    return sections;
  }

  sections.push(
    getCreateTimingSection(context),
    getCreateSubmissionsSection(context),
    getCreateVotingSection(context)
  );

  if (context.config.overview.type === ApiWaveType.Approve) {
    sections.push(getCreateApprovalSection(context));
  }

  sections.push(getCreateOutcomesSection(context));
  return sections;
};

export const getCreateRules = ({
  locale = DEFAULT_LOCALE,
  config,
  groupsCache,
}: {
  readonly locale?: SupportedLocale | undefined;
  readonly config: CreateWaveConfig;
  readonly groupsCache: Readonly<Record<string, ApiGroupDetails>> | undefined;
}): WaveRules => {
  const isChatWave = config.overview.type === ApiWaveType.Chat;
  const bindingRules = normalizeWaveCustomRules(config.drops.terms);
  const displayRules = normalizeWaveCustomRules(config.display.customRules);
  const context: CreateRulesContext = {
    locale,
    config,
    groupsCache,
    endDate: getCreateWaveEndDate({ config }),
    creditLabel: getRuleCreditLabel(locale, config.voting.type),
    isChatWave,
  };

  return {
    automatic: getCreateAutomaticSections(context),
    custom: {
      binding: isChatWave ? null : getOptionalRulesText(bindingRules),
      display: getOptionalRulesText(displayRules),
      signatureRequired: isChatWave ? false : config.drops.signatureRequired,
    },
  };
};
