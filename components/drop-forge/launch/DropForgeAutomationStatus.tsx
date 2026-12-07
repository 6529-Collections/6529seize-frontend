"use client";
import DropForgeActionGroups from "./DropForgeActionGroups";
import {
  ApiDropForgeActionKindEnum as ActionKind,
  ApiDropForgeActionStateEnum as ActionState,
} from "@/generated/models/ApiDropForgeAction";
import { useEffect, useEffectEvent, useState } from "react";
import { useDropForgeLaunch } from "@/hooks/useDropForgeLaunch";
import { useDropForgeSettings } from "@/hooks/useDropForgeSettings";
import { useAuth } from "@/components/auth/Auth";
import { useDropForgeMintingConfig } from "@/components/drop-forge/drop-forge-config";
import { finishForgeManual } from "@/services/api/drop-forge-api";
import { commonApiPost } from "@/services/api/common-api";
import {
  ApiDropForgeControlRequestOperationEnum,
  type ApiDropForgeControlRequest,
} from "@/generated/models/ApiDropForgeControlRequest";
import {
  ApiDropForgeLaunchStateEnum as LaunchState,
  type ApiDropForgeLaunch,
} from "@/generated/models/ApiDropForgeLaunch";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { formatTime } from "@/i18n/format";
import { useVisibleInterval } from "@/hooks/usePageVisibility";
import "@/i18n/namespaces/drop-forge";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import DropForgeAccordionSection from "@/components/drop-forge/DropForgeAccordionSection";
import DropForgeStatusPill from "@/components/drop-forge/DropForgeStatusPill";
import Button from "@/components/utils/button/Button";
import {
  getDropForgeActionRetryAt,
  isDropForgeActionBlocked,
} from "./drop-forge-action-status";
import { formatDropForgeRetry } from "./drop-forge-retry-time";

function automationStatusKey(
  launch: ApiDropForgeLaunch,
  automationEnabled: boolean | undefined,
  hasBlockedAction: boolean,
  hasScheduledRetry: boolean
) {
  if (launch.manual_pending) return "dropForge.manualTransactionPending";
  if (launch.state === LaunchState.Completed) return "dropForge.completed";
  if (launch.state === LaunchState.Cancelled)
    return "dropForge.automationCancelled";
  if (launch.state === LaunchState.Paused) return "dropForge.automationPaused";
  if (automationEnabled === false) return "dropForge.automaticLaunchOff";
  if (launch.state === LaunchState.Blocked || hasBlockedAction) {
    return "dropForge.automationBlocked";
  }
  if (hasScheduledRetry) return "dropForge.inline.retryScheduled";
  if (launch.state === LaunchState.Running)
    return "dropForge.automationRunning";
  if (launch.state === LaunchState.Draft) return "dropForge.automationDraft";
  return "dropForge.automationArmed";
}

function getOpeningProgress(launch: ApiDropForgeLaunch) {
  const steps = new Map<string, boolean>();
  for (const action of launch.actions) {
    if (
      action.phase !== 0 ||
      ![ActionKind.Initialize, ActionKind.Airdrop].includes(action.kind)
    )
      continue;
    const key = action.label ?? action.id;
    const done =
      action.state === ActionState.Confirmed ||
      (action.kind === ActionKind.Airdrop &&
        action.state === ActionState.Skipped);
    steps.set(key, (steps.get(key) ?? true) && done);
  }
  return {
    total: steps.size,
    confirmed: Array.from(steps.values()).filter(Boolean).length,
  };
}

export default function DropForgeAutomationStatus({
  claimId,
  onConfirmedWork,
}: Readonly<{ claimId: number; onConfirmedWork: () => void }>) {
  const { contract } = useDropForgeMintingConfig();
  const { requestAuth } = useAuth();
  const locale = useBrowserLocale();
  const query = useDropForgeLaunch(claimId, { watch: true });
  const settings = useDropForgeSettings();
  const [hash, setHash] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useVisibleInterval(() => setNow(Date.now()), 1000);
  const launch = query.data;
  const confirmed =
    launch?.actions
      .filter((action) => action.state === ActionState.Confirmed)
      .map((action) => `${action.id}:${action.hash ?? "observed"}`)
      .join(",") ?? "";
  const confirmedWork = useEffectEvent(onConfirmedWork);
  useEffect(() => {
    if (confirmed) confirmedWork();
  }, [confirmed]);
  if (!launch) return null;
  const active =
    launch.state === LaunchState.Armed || launch.state === LaunchState.Running;
  const canRetry =
    settings.data?.automation_enabled === true &&
    !launch.manual_pending &&
    active &&
    launch.actions.some((action) => action.wallet_retry_available === true);
  const resume =
    launch.state === LaunchState.Paused || launch.state === LaunchState.Blocked;
  const showPauseControl = !launch.manual_pending && (active || resume);
  const blockedActions = launch.actions.filter(isDropForgeActionBlocked);
  const displayedError = error ?? launch.error;
  const retryActions = blockedActions.length ? blockedActions : launch.actions;
  const retryTimes = retryActions
    .map(getDropForgeActionRetryAt)
    .filter((time) => time !== undefined);
  const retryAt =
    active &&
    !launch.manual_pending &&
    settings.data?.automation_enabled !== false &&
    retryTimes.length > 0
      ? Math.min(...retryTimes)
      : undefined;
  const statusKey = automationStatusKey(
    launch,
    settings.data?.automation_enabled,
    blockedActions.length > 0,
    retryAt !== undefined
  );
  const title = t(locale, "dropForge.automation");
  const opening = getOpeningProgress(launch);
  const showOpeningProgress =
    !!launch.phases[0] &&
    now < launch.phases[0].end * 1000 &&
    (statusKey === "dropForge.automationArmed" ||
      statusKey === "dropForge.automationRunning" ||
      statusKey === "dropForge.manualTransactionPending") &&
    opening.total > 0;
  const openingComplete = opening.confirmed === opening.total;
  const openingStart = (launch.phases[0]?.start ?? 0) * 1000;
  let progressLabel = t(locale, "dropForge.opening.progress", opening);
  if (openingComplete) {
    progressLabel =
      now < openingStart
        ? t(locale, "dropForge.opening.mintOpens", {
            time: formatTime(locale, openingStart, {
              hour: "2-digit",
              minute: "2-digit",
              hourCycle: "h23",
            }),
          })
        : t(locale, "dropForge.opening.complete");
  }
  let progressTone =
    "tw-w-fit tw-bg-iron-700/30 tw-text-iron-200 tw-ring-iron-500/40";
  if (statusKey === "dropForge.automationBlocked")
    progressTone =
      "tw-w-fit tw-bg-amber-500/15 tw-text-amber-300 tw-ring-amber-400/40";
  if (showOpeningProgress && openingComplete)
    progressTone =
      "tw-w-fit tw-bg-emerald-950 tw-text-emerald-200 tw-ring-emerald-600/40";
  const next =
    active &&
    !launch.manual_pending &&
    settings.data?.automation_enabled !== false
      ? launch.actions
          .filter(
            (action) =>
              action.state === ActionState.Pending &&
              !action.disabled_reason &&
              !isDropForgeActionBlocked(action) &&
              action.deadline * 1000 > now
          )
          .map((action) => ({
            action,
            at: Math.max(action.due, getDropForgeActionRetryAt(action) ?? 0),
          }))
          .sort((left, right) => left.at - right.at)[0]
      : undefined;
  async function control(operation: ApiDropForgeControlRequest["operation"]) {
    if (!launch) return;
    setBusy(true);
    setError(null);
    try {
      if (!(await requestAuth()).success) return;
      await commonApiPost<ApiDropForgeControlRequest, ApiDropForgeLaunch>({
        endpoint: `drop-forge/launches/${contract}/${claimId}/control`,
        body: {
          revision: launch.revision,
          operation,
        },
      });
      await query.refetch();
    } catch (e) {
      setError(getToastErrorDetails(e) ?? t(locale, "dropForge.controlError"));
    } finally {
      setBusy(false);
    }
  }
  async function recover(cancel: boolean) {
    setBusy(true);
    setError(null);
    try {
      if (!(await requestAuth()).success) return;
      await finishForgeManual(
        contract,
        claimId,
        null,
        cancel ? undefined : hash
      );
      await query.refetch();
    } catch (e) {
      setError(getToastErrorDetails(e) ?? t(locale, "dropForge.recoveryError"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-label={title}>
      <DropForgeAccordionSection
        title={title}
        stackHeaderOnMobile
        headerRight={
          <output className="tw-flex tw-flex-col tw-gap-1 tw-text-xs min-[480px]:tw-items-end min-[480px]:tw-text-right sm:tw-text-sm">
            <DropForgeStatusPill
              label={showOpeningProgress ? progressLabel : t(locale, statusKey)}
              className={progressTone}
            />
            {retryAt !== undefined && (
              <span className="tw-text-iron-400">
                {formatDropForgeRetry(locale, retryAt)}
              </span>
            )}
          </output>
        }
      >
        {displayedError && (
          <p role="alert" className="tw-text-sm tw-text-error">
            {displayedError}
          </p>
        )}
        {retryAt === undefined && next && next.at * 1000 > now && (
          <p className="tw-text-sm tw-text-iron-300">
            {t(locale, "dropForge.nextAutomationAction", {
              action:
                next.action.label ??
                launch.phases[next.action.phase]?.name ??
                "",
              time: formatTime(locale, next.at * 1000, {
                hour: "2-digit",
                minute: "2-digit",
                hourCycle: "h23",
              }),
            })}
          </p>
        )}
        <DropForgeActionGroups
          launch={launch}
          onChange={() => query.refetch()}
        />
        {launch.manual_pending && (
          <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
            <label>
              {t(locale, "dropForge.manualHash")}
              <input
                value={hash}
                onChange={(event) => setHash(event.target.value)}
                className="tw-ml-2 tw-rounded-lg tw-bg-iron-800 tw-p-2"
              />
            </label>
            <Button
              variant="secondary"
              className="tw-max-w-full !tw-whitespace-normal"
              disabled={busy || !/^0x[\da-fA-F]{64}$/.test(hash)}
              onClick={() => {
                void recover(false);
              }}
            >
              {t(locale, "dropForge.recordTransaction")}
            </Button>
            <Button
              variant="secondary"
              className="tw-max-w-full !tw-whitespace-normal"
              disabled={busy}
              onClick={() => {
                void recover(true);
              }}
            >
              {t(locale, "dropForge.cancelManual")}
            </Button>
          </div>
        )}
        {(canRetry || showPauseControl) && (
          <div className="tw-flex tw-flex-wrap tw-gap-4 tw-border-t tw-border-iron-800 tw-pt-4">
            {canRetry && (
              <div className="tw-max-w-sm tw-space-y-2">
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() =>
                    void control(ApiDropForgeControlRequestOperationEnum.Retry)
                  }
                >
                  {t(locale, "dropForge.retryNow")}
                </Button>
                <p className="tw-mb-0 tw-text-sm tw-text-iron-400">
                  {t(locale, "dropForge.retryNowExplanation")}
                </p>
              </div>
            )}
            {showPauseControl && (
              <div className="tw-max-w-sm tw-space-y-2">
                <Button
                  variant="secondary"
                  className="tw-max-w-full !tw-whitespace-normal"
                  disabled={busy}
                  onClick={() => {
                    void control(
                      resume
                        ? ApiDropForgeControlRequestOperationEnum.Resume
                        : ApiDropForgeControlRequestOperationEnum.Pause
                    );
                  }}
                >
                  {t(locale, resume ? "dropForge.resume" : "dropForge.pause")}
                </Button>
                <p className="tw-mb-0 tw-text-sm tw-text-iron-400">
                  {t(
                    locale,
                    resume
                      ? "dropForge.resumeExplanation"
                      : "dropForge.pauseExplanation"
                  )}
                </p>
              </div>
            )}
          </div>
        )}
      </DropForgeAccordionSection>
    </section>
  );
}
