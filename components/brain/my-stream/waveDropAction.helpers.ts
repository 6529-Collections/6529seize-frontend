import type { HeaderWaveDropAction } from "@/contexts/HeaderContext";
import "@/i18n/namespaces/wave-stream-controls";
import { formatDate, formatInteger } from "@/i18n/format";
import { MEMES_NOMINEE_REQUIRED_REP } from "@/helpers/waves/memes-nomination";
import { SubmissionStatus } from "@/hooks/useWave";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import type { getWaveDropEligibility } from "@/components/waves/leaderboard/dropEligibility";
import {
  LOCAL_DISPLAY_TIME_ZONE,
  withDisplayTimeZone,
  type DisplayTimeZone,
} from "@/lib/display-time-zone/displayTimeZone";

const HOUR_MS = 60 * 60 * 1000;

export function getMemesSubmissionUrgency(
  endTime: number | null,
  now: number = Date.now()
) {
  const remaining = endTime === null ? 0 : endTime - now;
  if (remaining <= 0) return null;
  if (remaining < HOUR_MS) return "under-hour";
  if (remaining < 6 * HOUR_MS) return "under-six-hours";
  if (remaining < 24 * HOUR_MS) return "under-day";
  return null;
}

export const MEMES_SUBMISSION_CLOCK_CLASSES = {
  "under-hour": "tw-text-rose-700 motion-safe:tw-animate-pulse",
  "under-six-hours": "tw-text-amber-700 motion-safe:tw-animate-pulse",
  "under-day": "tw-text-amber-700",
};

// The fields `Date#toLocaleString()` prints by default, spelled out so the
// display time zone can be added without changing the device-zone output.
const SUBMISSION_WINDOW_TIME_FORMAT = {
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
} satisfies Intl.DateTimeFormatOptions;

/** Keep the selected display zone independent of the viewer's language. */
export const formatSubmissionWindowTime = (
  value: number,
  zone: DisplayTimeZone = LOCAL_DISPLAY_TIME_ZONE,
  locale: SupportedLocale = DEFAULT_LOCALE
): string =>
  formatDate(
    locale,
    value,
    withDisplayTimeZone(zone, SUBMISSION_WINDOW_TIME_FORMAT)
  );

export function getMemesSubmissionDeadlineMessage(
  urgency: NonNullable<ReturnType<typeof getMemesSubmissionUrgency>>,
  endTime: number,
  zone: DisplayTimeZone,
  locale: SupportedLocale
): string {
  const date = formatSubmissionWindowTime(endTime, zone, locale);
  if (urgency === "under-hour") {
    return t(locale, "waveStreamControls.deadlineUnderHour", { date });
  }
  if (urgency === "under-six-hours") {
    return t(locale, "waveStreamControls.deadlineUnderSixHours", { date });
  }
  return t(locale, "waveStreamControls.deadlineUnderDay", { date });
}

export const getChatSubmitDropRestrictionMessage = ({
  locale = DEFAULT_LOCALE,
  dropEligibility,
  isApprovalVotingControlsLocked,
}: {
  readonly locale?: SupportedLocale | undefined;
  readonly dropEligibility: ReturnType<typeof getWaveDropEligibility>;
  readonly isApprovalVotingControlsLocked: boolean;
}): string | null => {
  if (!dropEligibility.canCreateDrop) {
    return dropEligibility.restrictionMessage;
  }

  if (isApprovalVotingControlsLocked) {
    return t(locale, "waves.dropEligibility.approvalLocked");
  }

  return null;
};

type MemesHeaderDropActionState = Pick<
  HeaderWaveDropAction,
  | "canOpen"
  | "label"
  | "compactLabel"
  | "restrictionMessage"
  | "restrictionKind"
>;

interface MemesHeaderParticipationState {
  readonly canSubmitNow: boolean;
  readonly endTime: number;
  readonly hasReachedLimit: boolean;
  readonly isEligible: boolean;
  readonly maxSubmissions: number | null;
  readonly startTime: number;
  readonly status: SubmissionStatus;
  /** Entries are paused for the move to the 6529 Network. */
  readonly isPausedForMove?: boolean | undefined;
}

const getMemesSubmissionPeriodHeaderDropActionState = (
  {
    endTime,
    startTime,
    status,
  }: Pick<MemesHeaderParticipationState, "endTime" | "startTime" | "status">,
  zone: DisplayTimeZone,
  locale: SupportedLocale
): MemesHeaderDropActionState | null => {
  if (status === SubmissionStatus.ENDED) {
    const closingTime = endTime
      ? formatSubmissionWindowTime(endTime, zone, locale)
      : null;

    return {
      canOpen: false,
      label: t(locale, "waves.dropEligibility.closed"),
      compactLabel: t(locale, "waveStreamControls.submissionClosedShort"),
      restrictionMessage: closingTime
        ? t(locale, "waves.dropEligibility.closedAt", { date: closingTime })
        : t(locale, "waves.dropEligibility.closedReason"),
    };
  }

  if (status === SubmissionStatus.NOT_STARTED) {
    const openingTime = startTime
      ? formatSubmissionWindowTime(startTime, zone, locale)
      : null;

    return {
      canOpen: false,
      label: t(locale, "waves.dropEligibility.openSoon"),
      compactLabel: t(locale, "waveStreamControls.submissionOpensShort"),
      restrictionMessage: openingTime
        ? t(locale, "waves.dropEligibility.opensAt", { date: openingTime })
        : t(locale, "waves.dropEligibility.opensSoonReason"),
    };
  }

  return null;
};

export function getMemesSubmissionLimitReason(
  locale: SupportedLocale,
  maximum: number | null | undefined
): string {
  if (maximum === 1) {
    return t(locale, "waves.dropEligibility.limitOneReason");
  }
  return t(locale, "waves.dropEligibility.limitManyReason", {
    count: typeof maximum === "number" ? formatInteger(locale, maximum) : "?",
  });
}

export const getMemesHeaderDropActionState = ({
  participationState,
  isApprovalVotingControlsLocked,
  zone = LOCAL_DISPLAY_TIME_ZONE,
  locale = DEFAULT_LOCALE,
}: {
  readonly locale?: SupportedLocale | undefined;
  readonly participationState: MemesHeaderParticipationState;
  readonly isApprovalVotingControlsLocked: boolean;
  /** The zone for submission window times; defaults to the device zone. */
  readonly zone?: DisplayTimeZone | undefined;
}): MemesHeaderDropActionState => {
  const label = t(locale, "waves.dropEligibility.submitWorkToMemes");
  const compactLabel = t(locale, "common.submit");
  // Entries move to the 6529 Network. A closed or unopened window still says
  // so; otherwise the pause is the reason, ahead of the approval lock it sets.
  if (participationState.isPausedForMove) {
    return (
      getMemesSubmissionPeriodHeaderDropActionState(
        participationState,
        zone,
        locale
      ) ?? {
        canOpen: false,
        label,
        compactLabel,
        restrictionMessage: t(locale, "wavesMove.paused"),
      }
    );
  }

  if (isApprovalVotingControlsLocked) {
    return {
      canOpen: false,
      label,
      compactLabel,
      restrictionMessage: t(locale, "waves.dropEligibility.approvalLocked"),
    };
  }

  const periodActionState = getMemesSubmissionPeriodHeaderDropActionState(
    participationState,
    zone,
    locale
  );
  if (periodActionState) {
    return periodActionState;
  }

  if (!participationState.isEligible) {
    return {
      canOpen: false,
      label: t(locale, "waves.dropEligibility.howToSubmit"),
      compactLabel,
      restrictionMessage: t(locale, "waveStreamControls.nomineeEligibility", {
        required: formatInteger(locale, MEMES_NOMINEE_REQUIRED_REP),
      }),
      restrictionKind: "memes-nomination",
    };
  }

  if (participationState.hasReachedLimit) {
    return {
      canOpen: false,
      label: t(locale, "waves.dropEligibility.limitReached"),
      compactLabel: t(locale, "waveStreamControls.submissionLimitShort"),
      restrictionMessage: getMemesSubmissionLimitReason(
        locale,
        participationState.maxSubmissions
      ),
    };
  }

  if (!participationState.canSubmitNow) {
    return {
      canOpen: false,
      label,
      compactLabel,
      restrictionMessage: t(locale, "waves.dropEligibility.unavailableReason"),
    };
  }

  return {
    canOpen: true,
    label,
    compactLabel,
    restrictionMessage: null,
  };
};
