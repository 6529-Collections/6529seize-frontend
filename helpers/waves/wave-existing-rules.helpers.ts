import "@/i18n/namespaces/wave-results-panel";
import "@/i18n/namespaces/wave-creation-settings";
import "@/i18n/namespaces/wave-feedback";
import type { ApiWave } from "@/generated/models/ApiWave";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import type { ApiWaveMetadata } from "@/generated/models/ApiWaveMetadata";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { getWaveChatRepliesSettings } from "@/helpers/waves/wave-chat-replies.helpers";
import {
  getWaveCustomRulesFromMetadata,
  normalizeWaveCustomRules,
} from "@/helpers/waves/wave-metadata.helpers";
import { WAVE_TYPE_LABEL_KEYS } from "@/helpers/waves/waves.constants";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/waves-right-panel";
import "@/i18n/namespaces/wave-create";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import {
  LOCAL_DISPLAY_TIME_ZONE,
  type DisplayTimeZone,
} from "@/lib/display-time-zone/displayTimeZone";
import {
  CREDIT_SCOPE_KEYS,
  getRuleCreditLabel,
  formatDuration,
  formatFiniteNumber,
  getApprovalThresholdLabel,
  getCardSetLabel,
  getChatStatusRow,
  getChatWaveSection,
  getCreditProfileLabel,
  getDecisionRows,
  getRequiredMediaLabel,
  getRequiredMetadataLabel,
  getScopeRuleValue,
  getSubmissionStrategyRows,
  getTermsLabel,
  getWaveChatAccessRow,
  getWavePeriod,
  type WaveRuleRow,
  type WaveRuleSection,
  type WaveRules,
} from "./wave-rules.shared";

interface WaveRulesContext {
  readonly locale: SupportedLocale;
  readonly wave: ApiWave;
  readonly metadata: readonly ApiWaveMetadata[] | null | undefined;
  readonly creditLabel: string;
  readonly isChatWave: boolean;
  /** The zone that schedule times render in. */
  readonly zone: DisplayTimeZone;
}

const getOptionalRulesText = (value: string): string | null =>
  value.length > 0 ? value : null;

const getWaveScopeRow = ({
  locale,
  id,
  label,
  scope,
  fallback,
}: {
  readonly locale: SupportedLocale;
  readonly id: string;
  readonly label: string;
  readonly scope: ApiWave["visibility"]["scope"];
  readonly fallback: string;
}): WaveRuleRow => ({
  id,
  label,
  ...getScopeRuleValue({ locale, scope, fallback }),
});

const getWaveOverviewSection = ({
  locale,
  wave,
}: WaveRulesContext): WaveRuleSection => ({
  id: "overview",
  title: t(locale, "waves.sidebar.rightPanel.configuration.wave"),
  rows: [
    {
      id: "wave-type",
      label: t(locale, "waves.sidebar.rightPanel.specs.type"),
      // A rank wave with no decision strategy never announces winners: it is
      // a perpetual (ongoing) leaderboard.
      value:
        wave.wave.type === ApiWaveType.Rank && !wave.wave.decisions_strategy
          ? t(locale, "waves.rules.schedule.perpetualRankType")
          : t(locale, WAVE_TYPE_LABEL_KEYS[wave.wave.type]),
    },
  ],
});

const getWaveDropAndVoteRows = ({
  locale,
  isChatWave,
  wave,
}: WaveRulesContext): WaveRuleRow[] => {
  if (isChatWave) {
    return [];
  }

  return [
    getWaveScopeRow({
      locale,
      id: "can-drop",
      label: t(locale, "waveFeedback.access.drop"),
      scope: wave.participation.scope,
      fallback: t(locale, "waves.chatSettings.access.public"),
    }),
    getWaveScopeRow({
      locale,
      id: "can-vote",
      label: t(locale, "waveFeedback.access.vote"),
      scope: wave.voting.scope,
      fallback: t(locale, "waves.chatSettings.access.public"),
    }),
  ];
};

const getWaveChatRows = ({
  locale,
  isChatWave,
  wave,
}: WaveRulesContext): WaveRuleRow[] => {
  const chatAccessRow = getWaveChatAccessRow({
    locale,
    scope: wave.chat.scope,
  });

  if (isChatWave) {
    return [chatAccessRow];
  }

  return [
    getChatStatusRow({ locale, enabled: wave.chat.enabled }),
    chatAccessRow,
  ];
};

const getWaveAccessSection = (context: WaveRulesContext): WaveRuleSection => {
  const { locale } = context;
  return {
    id: "access",
    title: t(locale, "waves.create.groups.title"),
    rows: [
      getWaveScopeRow({
        locale,
        id: "can-view",
        label: t(locale, "waves.chatSettings.groups.view"),
        scope: context.wave.visibility.scope,
        fallback: t(locale, "waves.chatSettings.access.public"),
      }),
      ...getWaveDropAndVoteRows(context),
      ...getWaveChatRows(context),
      getWaveScopeRow({
        locale,
        id: "admin",
        label: t(locale, "waves.create.groups.adminGroupName"),
        scope: context.wave.wave.admin_group,
        fallback: t(locale, "waveFeedback.access.creatorAdmins"),
      }),
    ],
  };
};

const getWaveTimingSection = ({
  locale,
  wave,
  zone,
}: WaveRulesContext): WaveRuleSection => ({
  id: "timing",
  title: t(locale, "waves.create.dates.title"),
  rows: [
    {
      id: "submission-window",
      label: t(locale, "waveFeedback.schedule.submissionWindow"),
      value: getWavePeriod(wave.participation.period, zone, locale),
    },
    {
      id: "voting-window",
      label: t(locale, "waveFeedback.schedule.votingWindow"),
      value: getWavePeriod(wave.voting.period, zone, locale),
    },
    ...getDecisionRows(wave.wave.decisions_strategy, zone, locale),
  ],
});

const getWaveSubmissionsSection = ({
  locale,
  wave,
}: WaveRulesContext): WaveRuleSection => ({
  id: "submissions",
  title: t(locale, "waveFeedback.submission.heading"),
  rows: [
    ...getSubmissionStrategyRows(
      wave.participation.submission_strategy,
      locale
    ),
    {
      id: "required-media",
      label: t(locale, "waveFeedback.submission.media"),
      value: getRequiredMediaLabel(wave.participation.required_media, locale),
    },
    {
      id: "required-metadata",
      label: t(locale, "waves.creationSettings.metadata.requiredHeading"),
      value: getRequiredMetadataLabel(
        wave.participation.required_metadata,
        locale
      ),
    },
    {
      id: "max-submissions",
      label: t(locale, "waves.create.drops.maxSimultaneousSubmissions.label"),
      value:
        formatFiniteNumber(
          wave.participation.no_of_applications_allowed_per_participant,
          locale
        ) ?? t(locale, "waveFeedback.voting.unlimited"),
    },
    {
      id: "terms",
      label: t(locale, "waveFeedback.submission.signatureHeading"),
      value: getTermsLabel({
        locale,
        signatureRequired: wave.participation.signature_required,
        terms: wave.participation.terms,
      }),
    },
    {
      id: "admin-delete",
      label: t(locale, "waveFeedback.submission.adminDelete"),
      value: wave.wave.admin_drop_deletion_enabled
        ? t(locale, "waves.chatSettings.status.enabled")
        : t(locale, "waves.chatSettings.status.disabled"),
    },
  ],
});

const getWaveVotingSection = ({
  locale,
  creditLabel,
  wave,
}: WaveRulesContext): WaveRuleSection => ({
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
      value: t(locale, CREDIT_SCOPE_KEYS[wave.voting.credit_scope]),
    },
    {
      id: "credit-category",
      label: t(locale, "waveFeedback.voting.category"),
      value:
        wave.voting.credit_category ??
        t(locale, "waveFeedback.voting.allCategories"),
    },
    {
      id: "credit-profile",
      label: t(locale, "waveFeedback.voting.profile"),
      value: getCreditProfileLabel({
        locale,
        profileId: wave.voting.creditor?.id,
        profileHandle: wave.voting.creditor?.handle,
      }),
    },
    {
      id: "card-set",
      label: t(locale, "waveFeedback.voting.cards"),
      value:
        wave.voting.credit_type === ApiWaveCreditType.CardSetTdh
          ? getCardSetLabel(wave.voting.credit_nfts, locale)
          : t(locale, "waveFeedback.voting.unused"),
    },
    {
      id: "negative-voting",
      label: t(locale, "waveFeedback.voting.negative"),
      value: wave.voting.forbid_negative_votes
        ? t(locale, "waveFeedback.voting.blocked")
        : t(locale, "waveFeedback.voting.allowed"),
    },
    {
      id: "max-votes",
      label: t(locale, "waveFeedback.voting.max"),
      value:
        formatFiniteNumber(wave.wave.max_votes_per_identity_to_drop, locale) ??
        t(locale, "waveFeedback.voting.unlimited"),
    },
    {
      id: "time-weighted",
      label: t(locale, "waveFeedback.voting.weighted"),
      value:
        formatDuration(wave.wave.time_lock_ms, locale) ??
        t(locale, "waves.sidebar.rightPanel.configuration.chat.slowMode.off"),
    },
  ],
});

const getWaveApprovalSection = ({
  locale,
  creditLabel,
  wave,
  zone,
}: WaveRulesContext): WaveRuleSection => ({
  id: "approval",
  title: t(locale, "waveFeedback.type.approval"),
  rows: [
    {
      id: "approval-threshold",
      label: t(locale, "waves.creationSettings.vote.approvalThresholdLabel"),
      value: getApprovalThresholdLabel({
        locale,
        approvalThreshold: formatFiniteNumber(
          wave.wave.winning_threshold,
          locale
        ),
        creditLabel,
      }),
    },
    {
      id: "approval-hold",
      label: t(locale, "waves.resultsPanel.approvalHelp.holdTime"),
      value:
        formatDuration(wave.wave.winning_threshold_min_duration_ms, locale) ??
        t(locale, "waveFeedback.schedule.immediate"),
    },
    {
      id: "approval-max",
      label: t(locale, "waveFeedback.approval.max"),
      value:
        formatFiniteNumber(wave.wave.max_winners, locale) ??
        t(locale, "waveFeedback.voting.unlimited"),
    },
    {
      id: "approval-window",
      label: t(locale, "waves.resultsPanel.approvalHelp.approvalWindow"),
      value: getWavePeriod(wave.voting.period, zone, locale),
    },
  ],
});

const getWaveAutomaticSections = (
  context: WaveRulesContext
): WaveRuleSection[] => {
  const sections = [
    getWaveOverviewSection(context),
    getWaveAccessSection(context),
  ];

  if (context.isChatWave) {
    sections.push(
      getChatWaveSection({
        locale: context.locale,
        linksDisabled: context.wave.chat.links_disabled,
        slowModeCooldownMs: context.wave.chat.slow_mode_cooldown_ms,
        replies: getWaveChatRepliesSettings(context.wave.chat),
      })
    );
    return sections;
  }

  sections.push(
    getWaveTimingSection(context),
    getWaveSubmissionsSection(context),
    getWaveVotingSection(context)
  );

  if (context.wave.wave.type === ApiWaveType.Approve) {
    sections.push(getWaveApprovalSection(context));
  }

  return sections;
};

export const getWaveRules = ({
  locale = DEFAULT_LOCALE,
  wave,
  metadata,
  zone = LOCAL_DISPLAY_TIME_ZONE,
}: {
  readonly locale?: SupportedLocale | undefined;
  readonly wave: ApiWave;
  readonly metadata: readonly ApiWaveMetadata[] | null | undefined;
  /** The display time zone for schedule times; defaults to the device zone. */
  readonly zone?: DisplayTimeZone | undefined;
}): WaveRules => {
  const isChatWave = wave.wave.type === ApiWaveType.Chat;
  const bindingRules = normalizeWaveCustomRules(wave.participation.terms);
  const context: WaveRulesContext = {
    locale,
    wave,
    metadata,
    creditLabel: getRuleCreditLabel(locale, wave.voting.credit_type),
    isChatWave,
    zone,
  };

  return {
    automatic: getWaveAutomaticSections(context),
    custom: {
      binding: isChatWave ? null : getOptionalRulesText(bindingRules),
      display: getWaveCustomRulesFromMetadata(metadata),
      signatureRequired: isChatWave
        ? false
        : wave.participation.signature_required,
    },
  };
};
