"use client";
import DropForgeActionGroups from "./DropForgeActionGroups";
import { ApiDropForgeActionStateEnum as ActionState } from "@/generated/models/ApiDropForgeAction";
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
import "@/i18n/namespaces/drop-forge";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import DropForgeAccordionSection from "@/components/drop-forge/DropForgeAccordionSection";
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
  if (launch.manual_pending) return "dropForge.manualPending";
  if (launch.state === LaunchState.Completed) return "dropForge.completed";
  if (launch.state === LaunchState.Cancelled)
    return "dropForge.automationCancelled";
  if (launch.state === LaunchState.Paused) return "dropForge.automationPaused";
  if (automationEnabled === false) return "dropForge.automaticLaunchOff";
  if (launch.state === LaunchState.Blocked || hasBlockedAction) {
    return "dropForge.inline.blocked";
  }
  if (hasScheduledRetry) return "dropForge.inline.retryScheduled";
  if (launch.state === LaunchState.Running)
    return "dropForge.automationRunning";
  if (launch.state === LaunchState.Draft) return "dropForge.automationDraft";
  return "dropForge.automationArmed";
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
  const [accordionOpen, setAccordionOpen] = useState<boolean>();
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
  const displayedError = error ?? launch.error;
  const blockedActions = launch.actions.filter(isDropForgeActionBlocked);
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
        open={accordionOpen ?? !!launch.manual_pending}
        onOpenChange={setAccordionOpen}
        showHeaderRightWhenOpen
        showHeaderRightWhenClosed
        stackHeaderOnMobile
        headerRight={
          <output className="tw-flex tw-flex-col tw-gap-1 tw-text-xs min-[480px]:tw-items-end min-[480px]:tw-text-right sm:tw-text-sm">
            <span
              className={
                statusKey === "dropForge.inline.blocked"
                  ? "tw-font-medium tw-text-amber-300"
                  : "tw-font-medium tw-text-iron-200"
              }
            >
              {t(locale, statusKey)}
            </span>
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
