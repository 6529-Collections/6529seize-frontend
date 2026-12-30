"use client";

import "@/i18n/namespaces/wave-results-panel";
import "@/i18n/namespaces/wave-feedback";
import { formatDecimalString, formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { tRich, t } from "@/i18n/messages";
import IconButton from "@/components/utils/button/IconButton";

import { faInfoCircle } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  type FC,
  type ReactNode,
  useId,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import CustomTooltip from "@/components/utils/tooltip/CustomTooltip";
import type { ApiWave } from "@/generated/models/ApiWave";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import { Time } from "@/helpers/time";
import { calculateTimeLeft } from "@/helpers/waves/time.utils";
import type { ApprovalWaveCloseStatus } from "@/helpers/waves/approve-wave.helpers";
import { getApprovalWindowEndTime } from "@/helpers/waves/approve-wave.helpers";
import { WAVE_VOTING_LABELS } from "@/helpers/waves/waves.constants";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import { useVisibleInterval } from "@/hooks/usePageVisibility";
import Button from "@/components/utils/button/Button";

interface WaveApprovalStatusBarProps {
  readonly mobileActions?: ReactNode;
  readonly approvedCount: number | null;
  readonly closeStatus: ApprovalWaveCloseStatus;
  readonly isApprovalCountError?: boolean | undefined;
  readonly isApprovalStatusError?: boolean | undefined;
  readonly retryApprovalCount?: (() => void) | null | undefined;
  readonly retryApprovalStatus?: (() => void) | null | undefined;
  readonly wave: ApiWave;
}

const formatTimeLeft = (
  locale: SupportedLocale,
  targetTime: number,
  currentMillis: number
): string => {
  const timeLeft = calculateTimeLeft(targetTime, currentMillis);

  if (timeLeft.days > 0) {
    return t(locale, "waveFeedback.approvalStatus.daysLeft", {
      days: formatInteger(locale, timeLeft.days),
      hours: formatInteger(locale, timeLeft.hours),
    });
  }

  if (timeLeft.hours > 0) {
    return t(locale, "waveFeedback.approvalStatus.hoursLeft", {
      hours: formatInteger(locale, timeLeft.hours),
      minutes: formatInteger(locale, timeLeft.minutes),
    });
  }

  return t(locale, "waveFeedback.approvalStatus.minutesLeft", {
    minutes: formatInteger(locale, timeLeft.minutes),
  });
};

const MINUTE_IN_MS = 60 * 1000;
const MINUTES_IN_HOUR = 60;

const formatDurationCore = (
  locale: SupportedLocale,
  durationMs: number | null | undefined
): string | null => {
  if (
    typeof durationMs !== "number" ||
    !Number.isFinite(durationMs) ||
    durationMs <= 0
  ) {
    return null;
  }

  const totalMinutes = Math.floor(durationMs / MINUTE_IN_MS);
  if (totalMinutes <= 0) {
    return t(locale, "waveFeedback.approvalStatus.underMinute");
  }

  const hours = Math.floor(totalMinutes / MINUTES_IN_HOUR);
  const minutes = totalMinutes % MINUTES_IN_HOUR;

  if (hours > 0 && minutes > 0) {
    return t(locale, "waveFeedback.approvalStatus.hoursMinutes", {
      hours: formatInteger(locale, hours),
      minutes: formatInteger(locale, minutes),
    });
  }

  if (hours > 0) {
    return t(locale, "waveFeedback.approvalStatus.hours", {
      hours: formatInteger(locale, hours),
    });
  }

  return t(locale, "waveFeedback.approvalStatus.minutes", {
    minutes: formatInteger(locale, minutes),
  });
};

const formatWinningThresholdMinDuration = (
  locale: SupportedLocale,
  durationMs: number | null | undefined
): string =>
  formatDurationCore(locale, durationMs) ??
  t(locale, "waveFeedback.schedule.immediate");

const formatTimeWeightedDuration = (
  locale: SupportedLocale,
  durationMs: number | null | undefined
): string | null => formatDurationCore(locale, durationMs);

const getCurrentMillisForStatusRender = (
  _clockTick: number,
  _endTime: number | null,
  _closeStatus: ApprovalWaveCloseStatus
): number => Time.currentMillis();
const subscribeToClientRender = () => () => {};
const getClientRenderSnapshot = () => true;
const getServerRenderSnapshot = () => false;

interface ApprovalStatusItemProps {
  readonly label: string;
  readonly value: string;
  readonly valueClassName?: string | undefined;
  readonly withSeparator?: boolean | undefined;
}

const ApprovalStatusItem: FC<ApprovalStatusItemProps> = ({
  label,
  value,
  valueClassName = "tw-text-iron-100",
  withSeparator = false,
}) => (
  <div
    className={`tw-flex tw-w-full tw-min-w-0 tw-items-baseline tw-justify-between tw-gap-4 tw-text-left tw-text-[13px] tw-leading-5 md:tw-w-auto md:tw-justify-start md:tw-gap-1.5 md:tw-text-xs ${
      withSeparator
        ? "md:tw-border-0 md:tw-border-l md:tw-border-solid md:tw-border-iron-700 md:tw-pl-3"
        : ""
    }`}
  >
    <span className="tw-min-w-0 tw-break-words tw-font-medium tw-text-iron-400">
      {label}
    </span>{" "}
    <span
      className={`tw-min-w-0 tw-break-words tw-text-right tw-font-semibold md:tw-text-left ${valueClassName}`}
    >
      {value}
    </span>
  </div>
);

interface ApprovalRulesHelpProps {
  readonly creditNoun: string;
  readonly holdTimeLabel: string;
  readonly isTimeWeighted: boolean;
  readonly scoringDurationLabel: string | null;
  readonly requiresHoldTime: boolean;
  readonly thresholdIsSet: boolean;
  readonly thresholdLabel: string;
}

const getApprovalThresholdRuleText = (
  locale: SupportedLocale,
  {
    creditNoun,
    holdTimeLabel,
    isTimeWeighted,
    requiresHoldTime,
    thresholdLabel,
  }: Pick<
    ApprovalRulesHelpProps,
    | "creditNoun"
    | "holdTimeLabel"
    | "isTimeWeighted"
    | "requiresHoldTime"
    | "thresholdLabel"
  >
): string => {
  if (isTimeWeighted && requiresHoldTime) {
    return t(locale, "waveFeedback.approvalStatus.weightedHoldRule", {
      creditNoun,
      threshold: thresholdLabel,
      duration: holdTimeLabel,
    });
  }

  if (isTimeWeighted) {
    return t(locale, "waveFeedback.approvalStatus.weightedRule", {
      creditNoun,
      threshold: thresholdLabel,
    });
  }

  if (requiresHoldTime) {
    return t(locale, "waveFeedback.approvalStatus.holdRule", {
      creditNoun,
      threshold: thresholdLabel,
      duration: holdTimeLabel,
    });
  }

  return t(locale, "waveFeedback.approvalStatus.immediateRule", {
    creditNoun,
    threshold: thresholdLabel,
  });
};

const getVoteScoringDescription = (
  locale: SupportedLocale,
  isTimeWeighted: boolean,
  scoringDurationLabel: string | null
): string => {
  if (isTimeWeighted && scoringDurationLabel !== null) {
    return t(locale, "waveFeedback.approvalStatus.weightedScoring", {
      duration: scoringDurationLabel,
    });
  }

  return t(locale, "waveFeedback.approvalStatus.immediateScoring");
};

const ApprovalRulesHelp: FC<ApprovalRulesHelpProps> = ({
  creditNoun,
  holdTimeLabel,
  isTimeWeighted,
  scoringDurationLabel,
  requiresHoldTime,
  thresholdIsSet,
  thresholdLabel,
}) => {
  const locale = useBrowserLocale();
  return (
    <div className="tw-w-80 tw-max-w-[calc(100vw-2rem)] tw-text-sm tw-leading-5 tw-text-iron-200">
      <div className="tw-space-y-2">
        {thresholdIsSet ? (
          <p className="tw-mb-0">
            {getApprovalThresholdRuleText(locale, {
              creditNoun,
              holdTimeLabel,
              isTimeWeighted,
              requiresHoldTime,
              thresholdLabel,
            })}
          </p>
        ) : (
          <p className="tw-mb-0">
            {t(locale, "waves.resultsPanel.approvalHelp.noThreshold")}
          </p>
        )}
      </div>

      <dl className="tw-mb-0 tw-mt-4 tw-space-y-3">
        <div>
          <dt className="tw-text-xs tw-font-semibold tw-uppercase tw-text-iron-500">
            {t(locale, "waves.resultsPanel.approvalHelp.creditNeeded")}
          </dt>
          <dd className="tw-mb-0 tw-mt-1 tw-text-iron-200">
            {tRich<ReactNode>(
              locale,
              "waveResultsPanel.dropApprovalThresholdDescription",
              { value: creditNoun }
            )}
          </dd>
        </div>
        <div>
          <dt className="tw-text-xs tw-font-semibold tw-uppercase tw-text-iron-500">
            {t(locale, "waves.resultsPanel.approvalHelp.voteScoring")}
          </dt>
          <dd className="tw-mb-0 tw-mt-1 tw-text-iron-200">
            {getVoteScoringDescription(
              locale,
              isTimeWeighted,
              scoringDurationLabel
            )}
          </dd>
        </div>
        <div>
          <dt className="tw-text-xs tw-font-semibold tw-uppercase tw-text-iron-500">
            {t(locale, "waves.resultsPanel.approvalHelp.holdTime")}
          </dt>
          <dd className="tw-mb-0 tw-mt-1 tw-text-iron-200">
            {t(locale, "waves.resultsPanel.approvalHelp.holdTimeDescription")}
          </dd>
        </div>
        <div>
          <dt className="tw-text-xs tw-font-semibold tw-uppercase tw-text-iron-500">
            {t(locale, "waves.resultsPanel.approvalHelp.approvedDrops")}
          </dt>
          <dd className="tw-mb-0 tw-mt-1 tw-text-iron-200">
            {t(
              locale,
              "waves.resultsPanel.approvalHelp.approvedDropsDescription"
            )}
          </dd>
        </div>
        <div>
          <dt className="tw-text-xs tw-font-semibold tw-uppercase tw-text-iron-500">
            {t(locale, "waves.resultsPanel.approvalHelp.approvalWindow")}
          </dt>
          <dd className="tw-mb-0 tw-mt-1 tw-text-iron-200">
            {t(
              locale,
              "waves.resultsPanel.approvalHelp.approvalWindowDescription"
            )}
          </dd>
        </div>
      </dl>
    </div>
  );
};

interface ApprovalRulesButtonProps {
  readonly phone?: boolean | undefined;
  readonly "aria-controls"?: string | undefined;
  readonly "aria-expanded"?: boolean | undefined;
  readonly "aria-haspopup"?: "dialog" | undefined;
  readonly onClick?: (() => void) | undefined;
}

const ApprovalRulesButton: FC<ApprovalRulesButtonProps> = ({
  phone = false,
  "aria-controls": ariaControls,
  "aria-expanded": ariaExpanded,
  "aria-haspopup": ariaHasPopup,
  onClick,
}) => {
  const locale = useBrowserLocale();
  return (
    <IconButton
      type="button"
      aria-label={t(locale, "waveFeedback.approvalStatus.rulesTitle")}
      aria-controls={ariaControls}
      aria-expanded={ariaExpanded}
      aria-haspopup={ariaHasPopup}
      onClick={onClick}
      size={phone ? 28 : 24}
      variant="ghost"
      shape={phone ? "rounded" : "circle"}
      className={phone ? "-tw-mr-1 -tw-mt-1" : undefined}
    >
      <FontAwesomeIcon icon={faInfoCircle} className="tw-size-3.5" />
    </IconButton>
  );
};

function ApprovalRulesTrigger({
  phone,
  help,
  helpId,
  isHelpOpen,
  openHelp,
}: {
  readonly phone?: boolean;
  readonly help: ReactNode;
  readonly helpId: string;
  readonly isHelpOpen: boolean;
  readonly openHelp?: (() => void) | undefined;
}) {
  if (openHelp) {
    return (
      <ApprovalRulesButton
        phone={phone}
        aria-controls={isHelpOpen ? helpId : undefined}
        aria-expanded={isHelpOpen}
        aria-haspopup="dialog"
        onClick={openHelp}
      />
    );
  }
  return (
    <CustomTooltip
      content={help}
      placement="left"
      delayShow={300}
      delayHide={0}
      offset={8}
    >
      <ApprovalRulesButton phone={phone} />
    </CustomTooltip>
  );
}

const formatWinningThreshold = (
  locale: SupportedLocale,
  winningThreshold: number | null | undefined
): string | null => {
  if (
    typeof winningThreshold === "number" &&
    Number.isFinite(winningThreshold)
  ) {
    return formatDecimalString(locale, String(winningThreshold));
  }

  return null;
};

const getCreditLabel = (
  locale: SupportedLocale,
  creditType: ApiWave["voting"]["credit_type"]
): string | null => {
  if (creditType === ApiWaveCreditType.CardSetTdh) {
    return t(locale, "waveFeedback.voting.cardSetTdh");
  }
  const votingLabels: Partial<
    Record<ApiWave["voting"]["credit_type"], string>
  > = WAVE_VOTING_LABELS;

  return votingLabels[creditType] ?? null;
};

const getThresholdValueLabel = (
  locale: SupportedLocale,
  thresholdIsSet: boolean,
  thresholdLabel: string,
  creditLabel: string
): string => {
  if (thresholdIsSet) {
    return t(locale, "waveFeedback.approvalStatus.threshold", {
      threshold: thresholdLabel,
      credit: creditLabel,
    });
  }

  return thresholdLabel;
};

interface ApprovedLabelArgs {
  readonly locale: SupportedLocale;
  readonly approvedCount: number | null;
  readonly isApprovalStatusError: boolean;
  readonly isCountOnlyError: boolean;
  readonly maxWinners: number | null | undefined;
}

const getApprovedLabel = ({
  locale,
  approvedCount,
  isApprovalStatusError,
  isCountOnlyError,
  maxWinners,
}: ApprovedLabelArgs): string => {
  if (isApprovalStatusError || isCountOnlyError) {
    return t(locale, "common.unavailable");
  }

  if (approvedCount === null) {
    return t(locale, "waveFeedback.approvalStatus.checking");
  }

  if (typeof maxWinners === "number" && Number.isFinite(maxWinners)) {
    return t(locale, "waveFeedback.approvalStatus.countOfMax", {
      approved: formatInteger(locale, approvedCount),
      max: formatInteger(locale, maxWinners),
    });
  }

  return formatInteger(locale, approvedCount);
};

interface ApprovalStatusLabelArgs {
  readonly locale: SupportedLocale;
  readonly approvedCount: number | null;
  readonly closeStatus: ApprovalWaveCloseStatus;
  readonly currentMillis: number;
  readonly endTime: number | null;
  readonly isApprovalStatusError: boolean;
  readonly isCountOnlyError: boolean;
}

const getApprovalStatusLabel = ({
  locale,
  approvedCount,
  closeStatus,
  currentMillis,
  endTime,
  isApprovalStatusError,
  isCountOnlyError,
}: ApprovalStatusLabelArgs): string => {
  if (closeStatus === "max_reached") {
    return t(locale, "waveFeedback.approvalStatus.maxReached");
  }

  if (closeStatus === "ended") {
    return t(locale, "waveFeedback.approvalStatus.ended");
  }

  if (isApprovalStatusError) {
    return t(locale, "waveFeedback.approvalStatus.checkFailed");
  }

  if (approvedCount === null && !isCountOnlyError) {
    return t(locale, "waveFeedback.approvalStatus.checking");
  }

  if (endTime !== null) {
    return formatTimeLeft(locale, endTime, currentMillis);
  }

  return t(locale, "waveFeedback.schedule.open");
};

const getApprovalStatusTextClassName = (
  isApprovalStatusError: boolean,
  closeStatus: ApprovalWaveCloseStatus
): string => {
  if (isApprovalStatusError) {
    return "tw-text-rose-200";
  }

  if (closeStatus === null) {
    return "tw-text-iron-100";
  }

  return "tw-text-amber-200";
};

const getApprovalErrorMessage = (
  locale: SupportedLocale,
  isApprovalStatusError: boolean,
  isCountOnlyError: boolean
): string | null => {
  if (isApprovalStatusError) {
    return t(locale, "waveFeedback.approvalStatus.statusError");
  }

  if (isCountOnlyError) {
    return t(locale, "waveFeedback.approvalStatus.countError");
  }

  return null;
};

const getRetryError = ({
  isApprovalStatusError,
  isCountOnlyError,
  retryApprovalCount,
  retryApprovalStatus,
}: Pick<
  WaveApprovalStatusBarProps,
  "retryApprovalCount" | "retryApprovalStatus"
> & {
  readonly isApprovalStatusError: boolean;
  readonly isCountOnlyError: boolean;
}): (() => void) | null | undefined => {
  if (isApprovalStatusError) {
    return retryApprovalStatus;
  }

  if (isCountOnlyError) {
    return retryApprovalCount;
  }

  return null;
};

export default function WaveApprovalStatusBar({
  mobileActions,
  approvedCount,
  closeStatus,
  isApprovalCountError = false,
  isApprovalStatusError = false,
  retryApprovalCount = null,
  retryApprovalStatus = null,
  wave,
}: WaveApprovalStatusBarProps) {
  const locale = useBrowserLocale();
  const { hasTouchScreen, isMobileDevice } = useDeviceInfo();
  const isClientHydrated = useSyncExternalStore(
    subscribeToClientRender,
    getClientRenderSnapshot,
    getServerRenderSnapshot
  );
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const approvalRulesHelpId = useId();
  const winningThreshold = wave.wave.winning_threshold;
  const winningThresholdMinDuration =
    wave.wave.winning_threshold_min_duration_ms;
  const timeWeightedDurationLabel = formatTimeWeightedDuration(
    locale,
    wave.wave.time_lock_ms
  );
  const isTimeWeighted = timeWeightedDurationLabel !== null;
  const maxWinners = wave.wave.max_winners;
  const endTime = getApprovalWindowEndTime(wave);
  const [clockTick, setClockTick] = useState(0);
  const currentMillis = useMemo(
    () => getCurrentMillisForStatusRender(clockTick, endTime, closeStatus),
    [clockTick, endTime, closeStatus]
  );
  const isCountOnlyError = isApprovalCountError && !isApprovalStatusError;

  useVisibleInterval(
    () => setClockTick((tick) => tick + 1),
    closeStatus !== null || endTime === null ? null : 1000
  );

  const threshold = formatWinningThreshold(locale, winningThreshold);
  const thresholdIsSet = threshold !== null;
  const thresholdLabel = threshold ?? t(locale, "waveFeedback.schedule.unset");
  const thresholdMinDurationLabel = formatWinningThresholdMinDuration(
    locale,
    winningThresholdMinDuration
  );
  const requiresHoldTime =
    typeof winningThresholdMinDuration === "number" &&
    Number.isFinite(winningThresholdMinDuration) &&
    winningThresholdMinDuration > 0;
  const typeLabel = getCreditLabel(locale, wave.voting.credit_type);
  const creditLabel =
    typeLabel ?? t(locale, "waveFeedback.approvalStatus.credit");
  const creditNoun =
    typeLabel === null
      ? creditLabel
      : t(locale, "waveFeedback.approvalStatus.creditNoun", {
          label: typeLabel,
        });
  const thresholdValueLabel = getThresholdValueLabel(
    locale,
    thresholdIsSet,
    thresholdLabel,
    creditLabel
  );
  const approvedLabel = getApprovedLabel({
    locale,
    approvedCount,
    isApprovalStatusError,
    isCountOnlyError,
    maxWinners,
  });
  const statusLabel = getApprovalStatusLabel({
    locale,
    approvedCount,
    closeStatus,
    currentMillis,
    endTime,
    isApprovalStatusError,
    isCountOnlyError,
  });
  const statusTextClassName = getApprovalStatusTextClassName(
    isApprovalStatusError,
    closeStatus
  );
  const errorMessage = getApprovalErrorMessage(
    locale,
    isApprovalStatusError,
    isCountOnlyError
  );
  const retryError = getRetryError({
    isApprovalStatusError,
    isCountOnlyError,
    retryApprovalCount,
    retryApprovalStatus,
  });
  const approvalRulesHelp = (
    <ApprovalRulesHelp
      creditNoun={creditNoun}
      holdTimeLabel={thresholdMinDurationLabel}
      isTimeWeighted={isTimeWeighted}
      scoringDurationLabel={timeWeightedDurationLabel}
      requiresHoldTime={requiresHoldTime}
      thresholdIsSet={thresholdIsSet}
      thresholdLabel={thresholdLabel}
    />
  );
  const useMobileHelp = isClientHydrated && hasTouchScreen && isMobileDevice;
  const rulesTriggerProps = {
    help: approvalRulesHelp,
    helpId: approvalRulesHelpId,
    isHelpOpen,
    openHelp: useMobileHelp ? () => setIsHelpOpen(true) : undefined,
  };

  return (
    <div className="tw-mt-1 tw-flex tw-flex-none tw-items-stretch tw-gap-2 md:tw-mt-2">
      <div
        role="group"
        aria-label={t(
          locale,
          "waves.resultsPanel.approvalHelp.approvalStatusLabel"
        )}
        className="tw-min-w-0 tw-flex-1 tw-rounded-xl tw-bg-iron-950 tw-py-3 tw-pl-4 tw-pr-3 max-md:tw-grid max-md:tw-grid-cols-[minmax(0,1fr)_auto] max-md:tw-items-start max-md:tw-gap-x-3 md:tw-rounded-lg md:tw-border md:tw-border-solid md:tw-border-iron-800 md:tw-px-3 md:tw-py-2"
      >
        <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-y-1 md:tw-flex-row md:tw-flex-wrap md:tw-items-center md:tw-gap-x-3 md:tw-gap-y-1">
          <ApprovalStatusItem
            label={t(locale, "waves.resultsPanel.approvalHelp.creditNeeded")}
            value={thresholdValueLabel}
          />
          <ApprovalStatusItem
            label={t(locale, "waves.resultsPanel.approvalHelp.holdTime")}
            value={thresholdMinDurationLabel}
            withSeparator
          />
          <ApprovalStatusItem
            label={t(locale, "waves.resultsPanel.approvalHelp.approvedDrops")}
            value={approvedLabel}
            withSeparator
          />
          <ApprovalStatusItem
            label={t(locale, "waves.resultsPanel.approvalHelp.approvalWindow")}
            value={statusLabel}
            valueClassName={statusTextClassName}
            withSeparator
          />
        </div>
        <div className="md:tw-hidden">
          <ApprovalRulesTrigger {...rulesTriggerProps} phone />
        </div>
        {timeWeightedDurationLabel !== null && (
          <p className="tw-col-span-2 tw-mb-0 tw-mt-3 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.06] tw-pt-3 tw-text-[13px] tw-font-medium tw-leading-5 tw-text-iron-400 md:tw-mt-2 md:tw-border-iron-800 md:tw-pt-2 md:tw-text-xs">
            {tRich<ReactNode>(
              locale,
              "waveResultsPanel.timeWeightedScoringEnabledNotice",
              { label: timeWeightedDurationLabel }
            )}
          </p>
        )}
        <div
          className={
            errorMessage
              ? "tw-col-span-2 tw-mt-3 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2"
              : "tw-sr-only"
          }
        >
          <p
            role="status"
            aria-atomic="true"
            className="tw-mb-0 tw-break-words tw-text-xs tw-font-medium tw-text-iron-400"
          >
            {errorMessage}
          </p>
          {errorMessage && retryError && (
            <Button
              onClick={retryError}
              variant="tertiary"
              size="xs"
              className="tw-shrink-0"
            >
              {t(locale, "common.tryAgain")}
            </Button>
          )}
        </div>
        <div
          data-testid="approval-status-actions"
          className="tw-col-span-2 tw-mt-3 tw-flex tw-flex-wrap tw-items-center tw-gap-x-4 tw-gap-y-2 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.06] tw-pt-3 empty:tw-hidden md:tw-hidden"
        >
          {mobileActions}
        </div>
      </div>
      <div className="tw-hidden tw-shrink-0 tw-items-center md:tw-flex">
        <ApprovalRulesTrigger {...rulesTriggerProps} />
      </div>
      {useMobileHelp && (
        <MobileWrapperDialog
          isOpen={isHelpOpen}
          onClose={() => setIsHelpOpen(false)}
          title={t(locale, "waveFeedback.approvalStatus.rulesTitle")}
        >
          <div id={approvalRulesHelpId} className="tw-px-4 tw-pb-2 tw-pt-3">
            {approvalRulesHelp}
          </div>
        </MobileWrapperDialog>
      )}
    </div>
  );
}
