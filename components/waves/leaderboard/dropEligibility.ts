import { SubmissionStatus } from "@/hooks/useWave";
import "@/i18n/namespaces/wave-stream-controls";
import { formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";

interface LeaderboardParticipation {
  readonly isEligible?: boolean | undefined;
  readonly hasReachedLimit?: boolean | undefined;
  readonly status?: SubmissionStatus | undefined;
  readonly canSubmitNow?: boolean | undefined;
  readonly isPausedForMove?: boolean | undefined;
}

interface WaveDropEligibilityInput {
  readonly locale?: SupportedLocale | undefined;
  readonly isLoggedIn: boolean;
  readonly isProxy: boolean;
  readonly isCurationWave: boolean;
  readonly participation: LeaderboardParticipation | null | undefined;
}

interface WaveDropEligibility {
  readonly canCreateDrop: boolean;
  readonly restrictionMessage: string | null;
  readonly restrictionLink: {
    readonly href: string;
    readonly label: string;
  } | null;
}

const NETWORK_LEVELS_URL = "https://6529.io/network/levels";

export const getWaveDropEligibility = ({
  locale = DEFAULT_LOCALE,
  isLoggedIn,
  isProxy,
  isCurationWave,
  participation,
}: WaveDropEligibilityInput): WaveDropEligibility => {
  if (participation?.status === SubmissionStatus.ENDED) {
    return {
      canCreateDrop: false,
      restrictionMessage: t(locale, "waves.dropEligibility.ended"),
      restrictionLink: null,
    };
  }

  // Entries move to the 6529 Network. A window not yet open still says so;
  // otherwise the pause is the reason for everyone.
  if (participation?.isPausedForMove) {
    return {
      canCreateDrop: false,
      restrictionMessage:
        participation.status === SubmissionStatus.NOT_STARTED
          ? t(locale, "waves.chat.restriction.submissionsNotStarted")
          : t(locale, "wavesMove.paused"),
      restrictionLink: null,
    };
  }

  if (!isLoggedIn) {
    return {
      canCreateDrop: false,
      restrictionMessage: t(locale, "waves.dropEligibility.loginRequired"),
      restrictionLink: null,
    };
  }

  if (isProxy) {
    return {
      canCreateDrop: false,
      restrictionMessage: t(
        locale,
        "waveStreamControls.proxySubmissionRestricted"
      ),
      restrictionLink: null,
    };
  }

  const isEligible = participation?.isEligible ?? false;

  if (!isEligible) {
    if (isCurationWave) {
      return {
        canCreateDrop: false,
        restrictionMessage: t(
          locale,
          "waveStreamControls.curationMinimumLevel",
          {
            level: formatInteger(locale, 10),
          }
        ),
        restrictionLink: {
          href: NETWORK_LEVELS_URL,
          label: t(locale, "waveStreamControls.networkLevelsLink"),
        },
      };
    }

    return {
      canCreateDrop: false,
      restrictionMessage: t(
        locale,
        "waves.chat.restriction.noSubmitPermission"
      ),
      restrictionLink: null,
    };
  }

  if (participation?.hasReachedLimit) {
    return {
      canCreateDrop: false,
      restrictionMessage: t(locale, "waves.chat.restriction.maxDropsReached"),
      restrictionLink: null,
    };
  }

  if (participation?.status === SubmissionStatus.NOT_STARTED) {
    return {
      canCreateDrop: false,
      restrictionMessage: t(
        locale,
        "waves.chat.restriction.submissionsNotStarted"
      ),
      restrictionLink: null,
    };
  }

  const canSubmitNow = participation?.canSubmitNow ?? isEligible;

  if (!canSubmitNow) {
    return {
      canCreateDrop: false,
      restrictionMessage: t(locale, "waveStreamControls.submissionUnavailable"),
      restrictionLink: null,
    };
  }

  return {
    canCreateDrop: true,
    restrictionMessage: null,
    restrictionLink: null,
  };
};
