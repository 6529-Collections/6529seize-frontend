"use client";
import type { ReactNode as UiTextNode } from "react";

import "@/i18n/namespaces/wave-results-panel";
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
import { formatNumberWithCommas } from "@/helpers/Helpers";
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

const formatTimeLeft = (targetTime: number, currentMillis: number): string => {
  const timeLeft = calculateTimeLeft(targetTime, currentMillis);

  if (timeLeft.days > 0) {
    return `${timeLeft.days}d ${timeLeft.hours}h left`;
  }

  if (timeLeft.hours > 0) {
    return `${timeLeft.hours}h ${timeLeft.minutes}m left`;
  }

  return `${timeLeft.minutes}m left`;
};

const MINUTE_IN_MS = 60 * 1000;
const MINUTES_IN_HOUR = 60;

const formatDurationCore = (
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
    return "<1m";
  }

  const hours = Math.floor(totalMinutes / MINUTES_IN_HOUR);
  const minutes = totalMinutes % MINUTES_IN_HOUR;

  if (hours > 0 && minutes > 0) {
    return `${hours}h ${minutes}m`;
  }

  if (hours > 0) {
    return `${hours}h`;
  }

  return `${minutes}m`;
};

const formatWinningThresholdMinDuration = (
  durationMs: number | null | undefined
): string => formatDurationCore(durationMs) ?? "Immediate";

const formatTimeWeightedDuration = (
  durationMs: number | null | undefined
): string | null => formatDurationCore(durationMs);

const getCurrentMillisForStatusRender = (
  _clockTick: number,
  _endTime: number | null,
  _closeStatus: ApprovalWaveCloseStatus
): number => Time.currentMillis();
const approvalStatusErrorMessage =
  "Unable to check approval status. " +
  "Voting and create controls are paused until the check succeeds.";
const approvalCountErrorMessage = "Unable to load approved count.";
const APPROVAL_RULES_TITLE = "Approval rules";
const FALLBACK_CREDIT_LABEL = "credit";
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
    <span className="tw-shrink-0 tw-whitespace-nowrap tw-font-medium tw-text-iron-500">
      {label}
    </span>{" "}
    <span
      className={`tw-min-w-0 tw-text-right tw-font-semibold md:tw-text-left ${valueClassName}`}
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

const getApprovalThresholdRuleText = ({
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
>): ReactNode => {
  if (isTimeWeighted && requiresHoldTime) {
    return (
      <>
        A drop is approved when its time-weighted score reaches {thresholdLabel}{" "}
        {creditNoun} and keeps at least that much credit for {holdTimeLabel}.
      </>
    );
  }

  if (isTimeWeighted) {
    return (
      <>
        A drop is approved when its time-weighted score reaches {thresholdLabel}{" "}
        {creditNoun}.
      </>
    );
  }

  if (requiresHoldTime) {
    return (
      <>
        A drop is approved when it reaches {thresholdLabel} {creditNoun} and
        keeps at least that much credit for {holdTimeLabel}.
      </>
    );
  }

  return (
    <>
      A drop is approved as soon as it reaches {thresholdLabel} {creditNoun}.
    </>
  );
};

const getVoteScoringDescription = (
  isTimeWeighted: boolean,
  scoringDurationLabel: string | null
): ReactNode => {
  if (isTimeWeighted && scoringDurationLabel !== null) {
    return (
      <>
        Approval uses a {scoringDurationLabel} average. New votes gain influence
        gradually, so votes given now can be higher than the approval score.
      </>
    );
  }

  return <>Votes count immediately in the approval score.</>;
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
            This wave uses {creditNoun}.{" "}
            {getApprovalThresholdRuleText({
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
            {tRich<UiTextNode>(
              locale,
              "waveResultsPanel.dropApprovalThresholdDescription",
              { value: creditNoun ?? null }
            )}
          </dd>
        </div>
        <div>
          <dt className="tw-text-xs tw-font-semibold tw-uppercase tw-text-iron-500">
            {t(locale, "waves.resultsPanel.approvalHelp.voteScoring")}
          </dt>
          <dd className="tw-mb-0 tw-mt-1 tw-text-iron-200">
            {getVoteScoringDescription(isTimeWeighted, scoringDurationLabel)}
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
}) => (
  <IconButton
    type="button"
    aria-label={APPROVAL_RULES_TITLE}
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
  winningThreshold: number | null | undefined
): string => {
  if (
    typeof winningThreshold === "number" &&
    Number.isFinite(winningThreshold)
  ) {
    return formatNumberWithCommas(winningThreshold);
  }

  return "Not set";
};

const getCreditLabel = (
  creditType: ApiWave["voting"]["credit_type"]
): string => {
  const votingLabels: Partial<
    Record<ApiWave["voting"]["credit_type"], string>
  > = WAVE_VOTING_LABELS;

  return votingLabels[creditType] ?? FALLBACK_CREDIT_LABEL;
};

const getCreditNoun = (creditLabel: string): string => {
  if (creditLabel === FALLBACK_CREDIT_LABEL) {
    return FALLBACK_CREDIT_LABEL;
  }

  return `${creditLabel} credit`;
};

const getThresholdValueLabel = (
  thresholdIsSet: boolean,
  thresholdLabel: string,
  creditLabel: string
): string => {
  if (thresholdIsSet) {
    return `${thresholdLabel} ${creditLabel}`;
  }

  return thresholdLabel;
};

interface ApprovedLabelArgs {
  readonly approvedCount: number | null;
  readonly isApprovalStatusError: boolean;
  readonly isCountOnlyError: boolean;
  readonly maxWinners: number | null | undefined;
}

const getApprovedLabel = ({
  approvedCount,
  isApprovalStatusError,
  isCountOnlyError,
  maxWinners,
}: ApprovedLabelArgs): string => {
  if (isApprovalStatusError || isCountOnlyError) {
    return "Unavailable";
  }

  if (approvedCount === null) {
    return "Checking";
  }

  if (typeof maxWinners === "number" && Number.isFinite(maxWinners)) {
    const approved = formatNumberWithCommas(approvedCount);
    const max = formatNumberWithCommas(maxWinners);
    return `${approved} / ${max}`;
  }

  return formatNumberWithCommas(approvedCount);
};

interface ApprovalStatusLabelArgs {
  readonly approvedCount: number | null;
  readonly closeStatus: ApprovalWaveCloseStatus;
  readonly currentMillis: number;
  readonly endTime: number | null;
  readonly isApprovalStatusError: boolean;
  readonly isCountOnlyError: boolean;
}

const getApprovalStatusLabel = ({
  approvedCount,
  closeStatus,
  currentMillis,
  endTime,
  isApprovalStatusError,
  isCountOnlyError,
}: ApprovalStatusLabelArgs): string => {
  if (closeStatus === "max_reached") {
    return "Max approvals reached";
  }

  if (closeStatus === "ended") {
    return "Approval window ended";
  }

  if (isApprovalStatusError) {
    return "Unable to check approvals";
  }

  if (approvedCount === null && !isCountOnlyError) {
    return "Checking";
  }

  if (endTime !== null) {
    return formatTimeLeft(endTime, currentMillis);
  }

  return "Open";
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
  isApprovalStatusError: boolean,
  isCountOnlyError: boolean
): string | null => {
  if (isApprovalStatusError) {
    return approvalStatusErrorMessage;
  }

  if (isCountOnlyError) {
    return approvalCountErrorMessage;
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

  const thresholdLabel = formatWinningThreshold(winningThreshold);
  const thresholdIsSet = thresholdLabel !== "Not set";
  const thresholdMinDurationLabel = formatWinningThresholdMinDuration(
    winningThresholdMinDuration
  );
  const requiresHoldTime =
    typeof winningThresholdMinDuration === "number" &&
    Number.isFinite(winningThresholdMinDuration) &&
    winningThresholdMinDuration > 0;
  const creditLabel = getCreditLabel(wave.voting.credit_type);
  const creditNoun = getCreditNoun(creditLabel);
  const thresholdValueLabel = getThresholdValueLabel(
    thresholdIsSet,
    thresholdLabel,
    creditLabel
  );
  const approvedLabel = getApprovedLabel({
    approvedCount,
    isApprovalStatusError,
    isCountOnlyError,
    maxWinners,
  });
  const statusLabel = getApprovalStatusLabel({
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
        <div className="tw-flex tw-flex-col tw-gap-y-1 md:tw-flex-row md:tw-flex-wrap md:tw-items-center md:tw-gap-x-3 md:tw-gap-y-1">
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
            {tRich<UiTextNode>(
              locale,
              "waveResultsPanel.timeWeightedScoringEnabledNotice",
              { label: timeWeightedDurationLabel ?? null }
            )}
          </p>
        )}
        {errorMessage && (
          <div className="tw-col-span-2 tw-mt-3 tw-flex tw-items-center tw-justify-between tw-gap-2">
            <p className="tw-mb-0 tw-text-xs tw-font-medium tw-text-iron-400">
              {errorMessage}
            </p>
            {retryError && (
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
        )}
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
          title={APPROVAL_RULES_TITLE}
        >
          <div id={approvalRulesHelpId} className="tw-px-4 tw-pb-2 tw-pt-3">
            {approvalRulesHelp}
          </div>
        </MobileWrapperDialog>
      )}
    </div>
  );
}
