"use client";
import "@/i18n/namespaces/wave-stream-controls";

import React, { useMemo } from "react";
import {
  ClockIcon,
  LockClosedIcon,
  PlusIcon,
} from "@heroicons/react/24/outline";
import Button from "@/components/utils/button/Button";
import {
  COMPACT_ACTION_ICON_CLASS,
  COMPACT_ACTION_ICON_STROKE_WIDTH,
  COMPACT_ACTION_TOUCH_TARGET_CLASS,
} from "@/components/utils/button/compactActionButtonStyles";
import WaveHeaderRestrictionButton, {
  WAVE_HEADER_RESTRICTION_BUTTON_CLASS,
} from "@/components/waves/header/WaveHeaderRestrictionButton";
import MainStageNominationPopover from "./MainStageNominationPopover";
import { COMPACT_WAVE_ACTION_CLASSES } from "./CompactWaveActions";
import type { ApiWave } from "@/generated/models/ApiWave";
import { useWave, SubmissionStatus } from "@/hooks/useWave";
import { useCountdownState } from "@/hooks/useCountdown";
import { useDisplayTimeZone } from "@/hooks/useDisplayTimeZone";
import {
  getMemesSubmissionDeadlineMessage,
  getMemesSubmissionUrgency,
  MEMES_SUBMISSION_CLOCK_CLASSES,
} from "../waveDropAction.helpers";
import type { WaveSubmissionHelpAction } from "@/components/waves/header/WaveSubmissionHelpDialog";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { t, type MessageKey } from "@/i18n/messages";
import { formatInteger, selectPluralCategory } from "@/i18n/format";
import { getMemesSubmissionHelp } from "./memesSubmissionHelp";

interface MyStreamWaveTabsMemeSubmitProps {
  readonly wave: ApiWave;
  readonly handleMemesSubmit: () => void;
  readonly iconOnly?: boolean;
  readonly phoneMenu?: boolean | undefined;
  readonly onShowSubmissionHelp?:
    | ((action: WaveSubmissionHelpAction) => void)
    | undefined;
}

const HEADER_ACTION_BUTTON_CLASS = `${COMPACT_ACTION_TOUCH_TARGET_CLASS} tw-h-8 tw-min-w-8 tw-max-w-[2rem] tw-whitespace-nowrap tw-text-xs sm:tw-min-w-0 sm:tw-max-w-[11.5rem] lg:tw-max-w-[13.5rem] xl:tw-max-w-none`;
const HEADER_ACTION_BUTTON_TEXT_CLASS =
  "tw-sr-only tw-min-w-0 tw-truncate sm:tw-not-sr-only sm:tw-inline";
const WIDE_SUBMIT_BUTTON_CLASS = `${COMPACT_ACTION_TOUCH_TARGET_CLASS} tw-h-8 tw-max-w-[11.5rem] tw-whitespace-nowrap tw-px-2.5 tw-text-xs lg:tw-max-w-[13.5rem] xl:tw-max-w-none`;
const NOT_ELIGIBLE_BUTTON_CLASS =
  "tw-group tw-flex tw-cursor-help tw-items-center tw-justify-center tw-gap-x-1.5 tw-rounded-lg tw-border-0 tw-bg-transparent tw-p-0 tw-text-xs tw-font-medium tw-text-iron-300 tw-transition-colors tw-duration-[180ms] tw-ease-out desktop-hover:hover:tw-text-white focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400";
const ACTIVE_LABEL_SUBMIT_MEME = "waves.dropEligibility.submitMeme";
const HOW_TO_SUBMIT_LABEL_KEY = "waves.dropEligibility.howToSubmit";
const MENU_CLOCK_CLASSES = {
  "under-hour": "tw-text-rose-400 motion-safe:tw-animate-pulse",
  "under-six-hours": "tw-text-amber-500 motion-safe:tw-animate-pulse",
  "under-day": "tw-text-amber-400",
};

const getActiveLabelKeys = ({
  canSubmit,
  isEndingVerySoon,
  isEndingHighlyUrgent,
  isEndingSoon,
}: {
  canSubmit: boolean;
  isEndingVerySoon: boolean;
  isEndingHighlyUrgent: boolean;
  isEndingSoon: boolean;
}): { activeLabelFull: MessageKey; activeLabelCompact: MessageKey } => {
  if (!canSubmit) {
    return {
      activeLabelFull: "waves.dropEligibility.submitWorkToMemes",
      activeLabelCompact: "waves.dropEligibility.submitWork",
    };
  }

  if (isEndingVerySoon) {
    return {
      activeLabelFull: ACTIVE_LABEL_SUBMIT_MEME,
      activeLabelCompact: ACTIVE_LABEL_SUBMIT_MEME,
    };
  }

  if (isEndingHighlyUrgent) {
    return {
      activeLabelFull: ACTIVE_LABEL_SUBMIT_MEME,
      activeLabelCompact: ACTIVE_LABEL_SUBMIT_MEME,
    };
  }

  if (isEndingSoon) {
    return {
      activeLabelFull: "waves.dropEligibility.submitMemeClosingSoon",
      activeLabelCompact: ACTIVE_LABEL_SUBMIT_MEME,
    };
  }

  return {
    activeLabelFull: "waves.dropEligibility.submitWorkToMemes",
    activeLabelCompact: "waves.dropEligibility.submitWork",
  };
};

/**
 * Button component for The Memes submissions with multiple states:
 * - Coming soon (restriction details with opening time)
 * - Active (primary button)
 *   - With submission count indicator when limited submissions remaining
 *   - With urgency indicator when submission period is ending soon
 * - Maximum submissions reached (restriction details)
 * - Not eligible (interactive nomination progress popover)
 * - Closed (restriction details)
 *
 * Uses useWave hook to determine submission status, eligibility,
 * time windows, and submission limits
 */
const MyStreamWaveTabsMemeSubmit: React.FC<MyStreamWaveTabsMemeSubmitProps> = ({
  wave,
  handleMemesSubmit,
  iconOnly = false,
  phoneMenu = false,
  onShowSubmissionHelp,
}) => {
  // Get wave information including participation status
  const waveInfo = useWave(wave);
  const zone = useDisplayTimeZone();
  const locale = useBrowserLocale();

  // Get end time for ending soon countdown - must be called before any returns
  const endTimeForCountdown = waveInfo?.participation.endTime ?? null;
  const { now, text: closingBadge } = useCountdownState(
    endTimeForCountdown,
    (hours, minutes) => {
      const minuteCount = formatInteger(locale, minutes);
      if (hours === 0) {
        return t(locale, "waveStreamControls.closingMinutes", {
          minutes: minuteCount,
        });
      }
      return t(locale, "waveStreamControls.closingHoursMinutes", {
        hours: formatInteger(locale, hours),
        minutes: minuteCount,
      });
    }
  );

  const canSubmit = useMemo(
    () => waveInfo?.participation.canSubmitNow ?? false,
    [waveInfo?.participation.canSubmitNow]
  );

  // If wave info is still loading, don't render anything yet
  if (!waveInfo) {
    return null;
  }

  // Determine submission status
  const submissionStatus = waveInfo.participation.status;
  const isClosed = submissionStatus === SubmissionStatus.ENDED;
  const isComingSoon = submissionStatus === SubmissionStatus.NOT_STARTED;

  const restrictedClass = phoneMenu
    ? `${COMPACT_WAVE_ACTION_CLASSES} !tw-justify-start tw-text-iron-300`
    : WAVE_HEADER_RESTRICTION_BUTTON_CLASS;

  const renderRestriction = (
    action: WaveSubmissionHelpAction,
    testId?: string
  ) => {
    if (phoneMenu && onShowSubmissionHelp) {
      return (
        <button
          type="button"
          className={restrictedClass}
          onClick={() => onShowSubmissionHelp(action)}
        >
          <LockClosedIcon className="tw-size-4 tw-flex-shrink-0" />
          <span>{t(locale, HOW_TO_SUBMIT_LABEL_KEY)}</span>
        </button>
      );
    }
    return (
      <WaveHeaderRestrictionButton
        label={action.label}
        reason={action.restrictionMessage ?? action.label}
        className={restrictedClass}
        data-testid={testId}
        data-full-width="false"
      >
        <LockClosedIcon className="tw-size-4 tw-flex-shrink-0" />
        {phoneMenu && <span>{action.label}</span>}
      </WaveHeaderRestrictionButton>
    );
  };

  const restriction = getMemesSubmissionHelp(
    waveInfo.participation,
    zone,
    locale
  );
  if (restriction) {
    if (
      restriction.restrictionKind === "memes-nomination" &&
      !(phoneMenu && onShowSubmissionHelp)
    ) {
      return (
        <MainStageNominationPopover>
          <button
            type="button"
            aria-haspopup="dialog"
            className={`${NOT_ELIGIBLE_BUTTON_CLASS} ${
              iconOnly
                ? `${COMPACT_ACTION_TOUCH_TARGET_CLASS} tw-size-8 tw-min-w-8`
                : `tw-w-auto sm:tw-px-2.5 ${HEADER_ACTION_BUTTON_CLASS}`
            }`}
          >
            <LockClosedIcon
              className={COMPACT_ACTION_ICON_CLASS}
              strokeWidth={COMPACT_ACTION_ICON_STROKE_WIDTH}
            />
            <span
              className={
                iconOnly
                  ? "tw-sr-only"
                  : `${HEADER_ACTION_BUTTON_TEXT_CLASS} tw-border-x-0 tw-border-b tw-border-t-0 tw-border-dashed tw-border-iron-600/70 tw-pb-px tw-transition-colors group-hover:tw-border-iron-400/80`
              }
            >
              {t(locale, HOW_TO_SUBMIT_LABEL_KEY)}
            </span>
          </button>
        </MainStageNominationPopover>
      );
    }
    let testId: string | undefined;
    if (isClosed) testId = "closed";
    else if (isComingSoon) testId = "info";
    else if (waveInfo.participation.isPausedForMove) testId = "paused";
    else if (waveInfo.participation.hasReachedLimit) testId = "info";
    return renderRestriction(restriction, testId);
  }

  // Check if user has limited remaining submissions
  const remainingSubmissionCount =
    waveInfo.participation.remainingSubmissions ?? 0;
  const hasLimitedRemaining =
    remainingSubmissionCount <= 3 && remainingSubmissionCount > 0;

  const endTime = waveInfo.participation.endTime;
  const urgency = getMemesSubmissionUrgency(
    waveInfo.participation.isWithinPeriod ? endTime : null,
    now
  );
  const isEndingVerySoon = urgency === "under-hour";
  const isEndingHighlyUrgent = urgency === "under-six-hours";
  const isEndingSoon = urgency === "under-day";

  let tooltipText = t(locale, "waveStreamControls.submitArt");
  if (!canSubmit) {
    tooltipText = t(locale, "waves.dropEligibility.unavailableReason");
  } else if (hasLimitedRemaining) {
    tooltipText = t(
      locale,
      selectPluralCategory(locale, remainingSubmissionCount) === "one"
        ? "waveStreamControls.submissionsRemaining.one"
        : "waveStreamControls.submissionsRemaining.other",
      { count: formatInteger(locale, remainingSubmissionCount) }
    );
  } else if (urgency) {
    tooltipText = getMemesSubmissionDeadlineMessage(
      urgency,
      endTime,
      zone,
      locale
    );
  }
  const activeLabelKeys = getActiveLabelKeys({
    canSubmit,
    isEndingVerySoon,
    isEndingHighlyUrgent,
    isEndingSoon,
  });
  const activeLabelFull = t(locale, activeLabelKeys.activeLabelFull);
  const activeLabelCompact = t(locale, activeLabelKeys.activeLabelCompact);
  const showSplitActiveLabels = activeLabelCompact !== activeLabelFull;

  const clockClasses = phoneMenu
    ? MENU_CLOCK_CLASSES
    : MEMES_SUBMISSION_CLOCK_CLASSES;
  const activeIcon = urgency ? (
    <ClockIcon
      className={`tw-size-4 tw-flex-shrink-0 ${clockClasses[urgency]}`}
    />
  ) : (
    <PlusIcon className="tw-size-4 tw-flex-shrink-0" strokeWidth={2} />
  );

  if (phoneMenu) {
    return (
      <button
        type="button"
        onClick={handleMemesSubmit}
        title={tooltipText}
        className={`${COMPACT_WAVE_ACTION_CLASSES} tw-text-iron-300`}
      >
        {activeIcon}
        <span>{activeLabelFull}</span>
        {hasLimitedRemaining && (
          <span className="tw-text-iron-400">
            {formatInteger(locale, remainingSubmissionCount)}
          </span>
        )}
      </button>
    );
  }

  if (iconOnly) {
    return (
      <Button
        onClick={handleMemesSubmit}
        variant="primary"
        size={null}
        title={tooltipText}
        aria-label={activeLabelFull}
        className={`${COMPACT_ACTION_TOUCH_TARGET_CLASS} tw-h-8 tw-px-2 tw-text-xs`}
      >
        <span className="tw-hidden @[24rem]/phone-wave-actions:tw-inline-flex">
          {activeIcon}
        </span>
        <span>{t(locale, "common.submit")}</span>
      </Button>
    );
  }

  // Active state - submissions are open
  return (
    <Button
      onClick={handleMemesSubmit}
      variant="primary"
      size={null}
      title={tooltipText}
      className={WIDE_SUBMIT_BUTTON_CLASS}
    >
      {activeIcon}
      <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-2 tw-whitespace-nowrap">
        {showSplitActiveLabels ? (
          <>
            <span className="xl:tw-hidden">{activeLabelCompact}</span>
            <span className="tw-hidden xl:tw-inline">{activeLabelFull}</span>
          </>
        ) : (
          <span>{activeLabelFull}</span>
        )}

        {/* Show appropriate badges based on state */}
        {isEndingVerySoon && (
          <span className="tw-hidden tw-items-center tw-rounded-full tw-border tw-border-white/30 tw-bg-rose-600 tw-px-1.5 tw-py-0.5 tw-text-xs tw-font-medium tw-text-white motion-safe:tw-animate-pulse xl:tw-inline-flex">
            {closingBadge}
          </span>
        )}

        {isEndingHighlyUrgent && !isEndingVerySoon && (
          <span className="tw-hidden tw-items-center tw-rounded-full tw-border tw-border-white/30 tw-bg-amber-700 tw-px-1.5 tw-py-0.5 tw-text-xs tw-font-medium tw-text-white xl:tw-inline-flex">
            {closingBadge}
          </span>
        )}

        {/* Show remaining submissions badge - only show if not very urgent */}
        {hasLimitedRemaining && !isEndingVerySoon && (
          <span className="tw-hidden tw-items-center tw-rounded-full tw-border tw-border-white/30 tw-bg-primary-600 tw-px-1.5 tw-py-0.5 tw-text-xs tw-font-medium tw-text-white xl:tw-inline-flex">
            {remainingSubmissionCount === 1
              ? t(locale, "waveStreamControls.lastOneEmphasis")
              : t(locale, "waveStreamControls.submissionsLeft", {
                  count: formatInteger(locale, remainingSubmissionCount),
                })}
          </span>
        )}
      </div>
    </Button>
  );
};

export default MyStreamWaveTabsMemeSubmit;
