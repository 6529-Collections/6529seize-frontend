import "@/i18n/namespaces/wave-creation-settings";
import "@/i18n/namespaces/wave-feedback";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import { WAVE_VOTING_LABELS } from "@/helpers/waves/waves.constants";
import type { ApiGroupDetails } from "@/generated/models/ApiGroupDetails";
import type { ApiIntRange } from "@/generated/models/ApiIntRange";
import { ApiWaveCreditScope } from "@/generated/models/ApiWaveCreditScope";
import { ApiWaveMetadataType } from "@/generated/models/ApiWaveMetadataType";
import { ApiWaveParticipationRequirement } from "@/generated/models/ApiWaveParticipationRequirement";
import type { ApiWaveParticipationSubmissionStrategy } from "@/generated/models/ApiWaveParticipationSubmissionStrategy";
import { ApiWaveParticipationSubmissionStrategyType } from "@/generated/models/ApiWaveParticipationSubmissionStrategyType";
import type { ApiWaveScope } from "@/generated/models/ApiWaveScope";
import { formatNumberWithCommas } from "@/helpers/Helpers";
import { Time } from "@/helpers/time";
import { formatSlowModeInterval } from "@/helpers/waves/slow-mode.helpers";
import { formatWaveIntervalUnit } from "@/helpers/waves/format-wave-interval";
import { formatDate, formatList, formatNumber } from "@/i18n/format";
import {
  getWaveChatRepliesValueLabel,
  type WaveChatRepliesSettings,
} from "@/helpers/waves/wave-chat-replies.helpers";
import { normalizeWaveCustomRules } from "@/helpers/waves/wave-metadata.helpers";
import {
  WAVE_IDENTITY_DUPLICATES_COPY,
  WAVE_IDENTITY_WHO_CAN_BE_SUBMITTED_COPY,
} from "@/helpers/waves/wave-submission-strategy.helpers";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import { formatWaveCount } from "@/i18n/wave-counts";
import "@/i18n/namespaces/waves-right-panel";
import "@/i18n/namespaces/wave-create";
import "@/i18n/namespaces/wave-thread";
import { t, type MessageKey } from "@/i18n/messages";
import {
  LOCAL_DISPLAY_TIME_ZONE,
  type DisplayTimeZone,
} from "@/lib/display-time-zone/displayTimeZone";

type WaveRuleValue =
  | { readonly value: string; readonly valueGroupId?: never }
  | { readonly valueGroupId: string; readonly value?: never };

export type WaveRuleRow = WaveRuleValue & {
  readonly id: string;
  readonly label: string;
  readonly description?: string | undefined;
};

export interface WaveRuleSection {
  readonly id: string;
  readonly title: string;
  readonly rows: readonly WaveRuleRow[];
}

export interface WaveCustomRules {
  readonly binding: string | null;
  readonly display: string | null;
  readonly signatureRequired: boolean;
}

export interface WaveRules {
  readonly automatic: readonly WaveRuleSection[];
  readonly custom: WaveCustomRules;
}

export const getRuleCreditLabel = (
  locale: SupportedLocale,
  type: ApiWaveCreditType | null | undefined
): string =>
  type === ApiWaveCreditType.CardSetTdh
    ? t(locale, "waveFeedback.voting.cardSetTdh")
    : WAVE_VOTING_LABELS[type ?? ApiWaveCreditType.Tdh];

export const CREDIT_SCOPE_KEYS: Record<ApiWaveCreditScope, MessageKey> = {
  [ApiWaveCreditScope.Wave]: "waves.create.voting.scope.wave.label",
  [ApiWaveCreditScope.Drop]: "waves.create.voting.scope.drop.label",
};

const METADATA_TYPE_KEYS: Record<ApiWaveMetadataType, MessageKey> = {
  [ApiWaveMetadataType.String]: "waveFeedback.submission.metadataText",
  [ApiWaveMetadataType.Number]: "waveFeedback.submission.metadataNumber",
};

const REQUIRED_MEDIA_KEYS: Record<ApiWaveParticipationRequirement, MessageKey> =
  {
    [ApiWaveParticipationRequirement.Image]:
      "waves.create.drops.requiredType.image",
    [ApiWaveParticipationRequirement.Audio]:
      "waves.create.drops.requiredType.audio",
    [ApiWaveParticipationRequirement.Video]:
      "waves.create.drops.requiredType.video",
  };

const MINUTE_IN_MS = 60 * 1000;
const HOUR_IN_MS = 60 * MINUTE_IN_MS;
const DAY_IN_MS = 24 * HOUR_IN_MS;

const formatRuleList = (
  locale: SupportedLocale,
  values: readonly string[]
): string =>
  locale === DEFAULT_LOCALE
    ? values.join(", ")
    : formatList(locale, values, { type: "unit", style: "short" });

export const formatFiniteNumber = (
  value: number | null | undefined,
  locale: SupportedLocale = DEFAULT_LOCALE
): string | null => {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return locale === DEFAULT_LOCALE
    ? formatNumberWithCommas(value)
    : formatNumber(locale, value, { maximumFractionDigits: 20 });
};

/** "2026-11-09 17:06" in `timeZone`, followed by its name: "... UTC". */
const formatZonedDateTime = (value: number, timeZone: string): string => {
  const parts = new Intl.DateTimeFormat(DEFAULT_LOCALE, {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZoneName: "short",
  }).formatToParts(value);
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")} ${part("timeZoneName")}`;
};

/**
 * A schedule instant in the display time zone. Preserve the original English layout. Outside
 * the device zone it names the zone, as every displayed clock time does.
 */
const formatDateTime = (
  value: number | null | undefined,
  zone: DisplayTimeZone,
  locale: SupportedLocale
): string | null => {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }
  if (locale !== DEFAULT_LOCALE) {
    return formatDate(locale, value, {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      ...(!zone.isLocal && zone.timeZone !== undefined
        ? { timeZone: zone.timeZone, timeZoneName: "short" as const }
        : {}),
    });
  }
  return zone.isLocal || zone.timeZone === undefined
    ? Time.millis(value).toLocaleDateTimeString()
    : formatZonedDateTime(value, zone.timeZone);
};

export const formatDuration = (
  durationMs: number | null | undefined,
  locale: SupportedLocale = DEFAULT_LOCALE
): string | null => {
  if (
    typeof durationMs !== "number" ||
    !Number.isFinite(durationMs) ||
    durationMs <= 0
  ) {
    return null;
  }

  const days = Math.floor(durationMs / DAY_IN_MS);
  const hours = Math.floor((durationMs % DAY_IN_MS) / HOUR_IN_MS);
  const minutes = Math.floor((durationMs % HOUR_IN_MS) / MINUTE_IN_MS);

  const parts: string[] = [];
  if (days > 0) {
    parts.push(formatWaveIntervalUnit(locale, days, "day"));
  }
  if (hours > 0) {
    parts.push(formatWaveIntervalUnit(locale, hours, "hour"));
  }
  if (minutes > 0 || parts.length === 0) {
    parts.push(formatWaveIntervalUnit(locale, minutes, "minute"));
  }

  return parts.join(" ");
};

export const formatPeriod = (
  {
    min,
    max,
  }: {
    readonly min: number | null | undefined;
    readonly max: number | null | undefined;
  },
  zone: DisplayTimeZone = LOCAL_DISPLAY_TIME_ZONE,
  locale: SupportedLocale = DEFAULT_LOCALE
): string => {
  const minLabel = formatDateTime(min, zone, locale);
  const maxLabel = formatDateTime(max, zone, locale);

  if (minLabel !== null && maxLabel !== null) {
    return t(locale, "waveFeedback.schedule.range", {
      start: minLabel,
      end: maxLabel,
    });
  }

  if (minLabel !== null) {
    return t(locale, "waveFeedback.schedule.opens", { start: minLabel });
  }

  if (maxLabel !== null) {
    return t(locale, "waveFeedback.schedule.until", { end: maxLabel });
  }

  return t(locale, "waveFeedback.schedule.open");
};

const formatDurationList = (
  durations: readonly number[],
  locale: SupportedLocale
): string =>
  formatRuleList(
    locale,
    durations.map(
      (duration) =>
        formatDuration(duration, locale) ??
        t(locale, "waveFeedback.schedule.immediate")
    )
  );

export const getScopeRuleValue = ({
  locale = DEFAULT_LOCALE,
  scope,
  fallback,
}: {
  readonly locale?: SupportedLocale | undefined;
  readonly scope: ApiWaveScope | null | undefined;
  readonly fallback: string;
}): WaveRuleValue => {
  const group = scope?.group;
  if (!group) return { value: fallback };
  if (group.is_hidden || group.is_direct_message)
    return { value: t(locale, "waves.chatSettings.access.privateGroup") };

  const groupId = group.id?.trim();
  if (!groupId)
    return { value: t(locale, "waves.chatSettings.access.unavailableGroup") };

  return { valueGroupId: groupId };
};

export const getChatStatusRow = ({
  locale = DEFAULT_LOCALE,
  enabled,
}: {
  readonly locale?: SupportedLocale | undefined;
  readonly enabled: boolean;
}): WaveRuleRow => ({
  id: "chat-status",
  label: t(locale, "waves.chatSettings.status.label"),
  value: t(
    locale,
    enabled
      ? "waves.chatSettings.status.enabled"
      : "waves.chatSettings.status.disabled"
  ),
});

const getChatAccessRow = (
  locale: SupportedLocale,
  value: WaveRuleValue
): WaveRuleRow => ({
  id: "chat-access",
  label: t(locale, "waves.chatSettings.access.label"),
  ...value,
});

export const getCreateGroupLabel = ({
  locale = DEFAULT_LOCALE,
  groupId,
  groupsCache,
  fallback,
}: {
  readonly locale?: SupportedLocale | undefined;
  readonly groupId: string | null | undefined;
  readonly groupsCache: Readonly<Record<string, ApiGroupDetails>> | undefined;
  readonly fallback: string;
}): string => {
  if (groupId === null || groupId === undefined || groupId.length === 0) {
    return fallback;
  }

  return (
    groupsCache?.[groupId]?.name ??
    t(locale, "waves.create.groups.selectedGroup")
  );
};

export const getCreateChatAccessRow = ({
  locale = DEFAULT_LOCALE,
  groupId,
  groupsCache,
}: {
  readonly locale?: SupportedLocale | undefined;
  readonly groupId: string | null | undefined;
  readonly groupsCache: Readonly<Record<string, ApiGroupDetails>> | undefined;
}): WaveRuleRow =>
  getChatAccessRow(locale, {
    value: getCreateGroupLabel({
      locale,
      groupId,
      groupsCache,
      fallback: t(locale, "waves.chatSettings.access.public"),
    }),
  });

export const getWaveChatAccessRow = ({
  locale = DEFAULT_LOCALE,
  scope,
}: {
  readonly locale?: SupportedLocale | undefined;
  readonly scope: ApiWaveScope | null | undefined;
}): WaveRuleRow =>
  getChatAccessRow(
    locale,
    getScopeRuleValue({
      locale,
      scope,
      fallback: t(locale, "waves.chatSettings.access.public"),
    })
  );

export const getRequiredMediaLabel = (
  media: readonly ApiWaveParticipationRequirement[] | null | undefined,
  locale: SupportedLocale = DEFAULT_LOCALE
): string => {
  if (media === null || media === undefined || media.length === 0) {
    return t(locale, "waves.create.drops.requiredType.none");
  }

  return formatRuleList(
    locale,
    media.map((item) => t(locale, REQUIRED_MEDIA_KEYS[item]))
  );
};

export const getRequiredMetadataLabel = (
  metadata:
    | readonly {
        readonly name?: string | null | undefined;
        readonly key?: string | null | undefined;
        readonly type: ApiWaveMetadataType;
      }[]
    | null
    | undefined,
  locale: SupportedLocale = DEFAULT_LOCALE
): string => {
  const rows =
    metadata
      ?.map((item) => {
        const name = (item.name ?? item.key ?? "").trim();
        if (name.length === 0) {
          return null;
        }

        return `${name} (${t(locale, METADATA_TYPE_KEYS[item.type])})`;
      })
      .filter((item): item is string => item !== null) ?? [];

  return rows.length > 0
    ? formatRuleList(locale, rows)
    : t(locale, "waves.create.drops.requiredType.none");
};

export const getSubmissionStrategyRows = (
  strategy: ApiWaveParticipationSubmissionStrategy | null | undefined,
  locale: SupportedLocale = DEFAULT_LOCALE
): WaveRuleRow[] => {
  if (strategy?.type !== ApiWaveParticipationSubmissionStrategyType.Identity) {
    return [
      {
        id: "submission-type",
        label: t(locale, "waves.creationSettings.submission.typeHeading"),
        value: t(locale, "waveFeedback.submission.standard"),
      },
    ];
  }

  return [
    {
      id: "submission-type",
      label: t(locale, "waves.creationSettings.submission.typeHeading"),
      value: t(locale, "waveFeedback.submission.nominations"),
    },
    {
      id: "identity-who",
      label: t(locale, "waveFeedback.submission.who"),
      value: t(
        locale,
        WAVE_IDENTITY_WHO_CAN_BE_SUBMITTED_COPY[
          strategy.config.who_can_be_submitted
        ].summary
      ),
    },
    {
      id: "identity-duplicates",
      label: t(locale, "waveFeedback.submission.duplicates"),
      value: t(
        locale,
        WAVE_IDENTITY_DUPLICATES_COPY[strategy.config.duplicates].summary
      ),
    },
  ];
};

export const getTermsLabel = ({
  locale = DEFAULT_LOCALE,
  signatureRequired,
  terms,
}: {
  readonly locale?: SupportedLocale | undefined;
  readonly signatureRequired: boolean;
  readonly terms: string | null | undefined;
}): string => {
  if (normalizeWaveCustomRules(terms).length > 0) {
    return signatureRequired
      ? t(locale, "waveFeedback.submission.termsAndSignature")
      : t(locale, "waveFeedback.submission.terms");
  }

  return signatureRequired
    ? t(locale, "waveFeedback.submission.signature")
    : t(locale, "waveFeedback.submission.optional");
};

export const getCreditProfileLabel = ({
  locale = DEFAULT_LOCALE,
  profileId,
  profileHandle,
}: {
  readonly locale?: SupportedLocale | undefined;
  readonly profileId: string | null | undefined;
  readonly profileHandle: string | null | undefined;
}): string =>
  profileHandle ?? profileId ?? t(locale, "waveFeedback.voting.unrestricted");

export const getCardSetLabel = (
  creditNfts:
    | readonly {
        readonly token_id: number;
      }[]
    | null
    | undefined,
  locale: SupportedLocale = DEFAULT_LOCALE
): string => {
  if (
    creditNfts === null ||
    creditNfts === undefined ||
    creditNfts.length === 0
  ) {
    return t(locale, "waveFeedback.voting.noCards");
  }

  const tokenLabels = formatRuleList(
    locale,
    creditNfts.slice(0, 6).map((nft) => `#${nft.token_id}`)
  );
  const remaining = creditNfts.length - 6;

  return remaining > 0
    ? t(locale, "waveFeedback.voting.moreCards", {
        cards: tokenLabels,
        count: formatNumber(locale, remaining, { useGrouping: false }),
      })
    : tokenLabels;
};

export const getDecisionRows = (
  decisionsStrategy:
    | {
        readonly first_decision_time: number;
        readonly subsequent_decisions: readonly number[];
        readonly is_rolling: boolean;
      }
    | null
    | undefined,
  zone: DisplayTimeZone = LOCAL_DISPLAY_TIME_ZONE,
  locale: SupportedLocale = DEFAULT_LOCALE
): WaveRuleRow[] => {
  if (decisionsStrategy === null || decisionsStrategy === undefined) {
    return [];
  }

  const cadenceLabel = getDecisionCadenceLabel({
    locale,
    subsequentDecisions: decisionsStrategy.subsequent_decisions,
    isRolling: decisionsStrategy.is_rolling,
  });

  return [
    {
      id: "first-decision",
      label: t(locale, "waveFeedback.schedule.firstResult"),
      value:
        formatDateTime(decisionsStrategy.first_decision_time, zone, locale) ??
        t(locale, "waveFeedback.schedule.unset"),
    },
    {
      id: "decision-cadence",
      label: t(locale, "waveFeedback.schedule.cadence"),
      value: cadenceLabel,
    },
  ];
};

const getDecisionCadenceLabel = ({
  locale = DEFAULT_LOCALE,
  subsequentDecisions,
  isRolling,
}: {
  readonly locale?: SupportedLocale | undefined;
  readonly subsequentDecisions: readonly number[];
  readonly isRolling: boolean;
}): string => {
  if (subsequentDecisions.length === 0) {
    return t(locale, "waveFeedback.schedule.single");
  }

  if (isRolling) {
    return t(locale, "waveFeedback.schedule.rolling", {
      intervals: formatDurationList(subsequentDecisions, locale),
    });
  }

  return formatWaveCount(
    locale,
    "waveFeedback.schedule.decisions",
    subsequentDecisions.length + 1
  );
};

export const getApprovalThresholdLabel = ({
  locale = DEFAULT_LOCALE,
  approvalThreshold,
  creditLabel,
}: {
  readonly locale?: SupportedLocale | undefined;
  readonly approvalThreshold: string | null;
  readonly creditLabel: string;
}): string => {
  if (approvalThreshold === null) {
    return t(locale, "waveFeedback.schedule.unset");
  }

  return `${approvalThreshold} ${creditLabel}`;
};

export const getOutcomeCountLabel = (
  count: number,
  locale: SupportedLocale = DEFAULT_LOCALE
): string => {
  if (count === 0) {
    return t(locale, "waveFeedback.outcomes.none");
  }

  return formatWaveCount(locale, "waveFeedback.outcomeCount", count);
};

export const getWavePeriod = (
  period: ApiIntRange | null | undefined,
  zone: DisplayTimeZone = LOCAL_DISPLAY_TIME_ZONE,
  locale: SupportedLocale = DEFAULT_LOCALE
): string =>
  formatPeriod(
    {
      min: period?.min ?? null,
      max: period?.max ?? null,
    },
    zone,
    locale
  );

export const getChatWaveSection = ({
  locale = DEFAULT_LOCALE,
  linksDisabled,
  slowModeCooldownMs,
  replies,
}: {
  readonly locale?: SupportedLocale | undefined;
  readonly linksDisabled: boolean;
  readonly slowModeCooldownMs: number | null | undefined;
  readonly replies?: WaveChatRepliesSettings | undefined;
}): WaveRuleSection => ({
  id: "chat",
  title: t(locale, "waves.sidebar.rightPanel.settings.chat"),
  rows: [
    {
      id: "chat-links",
      label: t(
        locale,
        "waves.sidebar.rightPanel.configuration.chat.links.label"
      ),
      value: linksDisabled
        ? t(
            locale,
            "waves.sidebar.rightPanel.configuration.chat.links.disabled"
          )
        : t(
            locale,
            "waves.sidebar.rightPanel.configuration.chat.links.allowed"
          ),
    },
    {
      id: "chat-slow-mode",
      label: t(
        locale,
        "waves.sidebar.rightPanel.configuration.chat.slowMode.label"
      ),
      value: formatSlowModeInterval(slowModeCooldownMs, locale),
    },
    ...(replies
      ? [
          {
            id: "chat-replies",
            label: t(
              locale,
              "waves.sidebar.rightPanel.configuration.chat.replies.label"
            ),
            value: getWaveChatRepliesValueLabel(replies, locale),
          },
        ]
      : []),
  ],
});
