"use client";
import {
  ApiDropForgeActionKindEnum as ActionKind,
  ApiDropForgeActionStateEnum as ActionState,
} from "@/generated/models/ApiDropForgeAction";
import {
  ApiDropForgeLaunchStateEnum as LaunchState,
  type ApiDropForgeLaunch,
} from "@/generated/models/ApiDropForgeLaunch";
import { forgeLaunchKey } from "@/hooks/drop-forge-query-keys";
import { useId, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/Auth";
import DropForgeLaunchIcon from "@/components/common/icons/DropForgeLaunchIcon";
import { BTN_PRIMARY } from "@/components/drop-forge/craft/craft-claim-helpers";
import { useDropForgeMintingConfig } from "@/components/drop-forge/drop-forge-config";
import {
  dropForgePanelClassName,
  dropForgePanelTitleClassName,
} from "@/components/drop-forge/drop-forge-section-styles";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";
import { requestForgeLaunch } from "@/services/api/drop-forge-api";
import { DropForgeAutoLaunchPill } from "@/components/drop-forge/DropForgeAutoLaunchPill";
import { useDropForgeLaunch } from "@/hooks/useDropForgeLaunch";
import { useDropForgeSettings } from "@/hooks/useDropForgeSettings";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import {
  getDropForgeActionRetryAt,
  isDropForgeActionBlocked,
} from "@/components/drop-forge/launch/drop-forge-action-status";
import { formatDropForgeRetry } from "@/components/drop-forge/launch/drop-forge-retry-time";

const disabledActionClassName =
  "tw-rounded-lg tw-border-0 tw-px-4 tw-py-2 tw-text-sm tw-font-medium tw-ring-1 tw-ring-inset disabled:tw-cursor-not-allowed";

function getLaunchLabel({
  initialized,
  updating,
  initializing,
  manual,
  showBlocked,
  showRetryScheduled,
}: {
  initialized: boolean;
  updating: boolean;
  initializing: boolean;
  manual: boolean;
  showBlocked: boolean;
  showRetryScheduled: boolean;
}) {
  if (showBlocked) return "dropForge.initializationBlocked" as const;
  if (showRetryScheduled) return "dropForge.inline.retryScheduled" as const;
  if (manual) return "dropForge.manualPending" as const;
  if (updating) return "dropForge.updating" as const;
  if (initializing) return "dropForge.initializing" as const;
  return initialized
    ? ("dropForge.update" as const)
    : ("dropForge.launch" as const);
}
function getCraftLaunchProgress(launch: ApiDropForgeLaunch | null | undefined) {
  const initialization = launch?.actions.find(
    (action) => action.kind === ActionKind.Initialize
  );
  const initialized = initialization?.state === ActionState.Confirmed;
  const initializationBlocked =
    !initialized &&
    launch?.state !== LaunchState.Cancelled &&
    (launch?.state === LaunchState.Blocked ||
      (initialization !== undefined &&
        isDropForgeActionBlocked(initialization)));
  const staleMetadata =
    launch?.state === LaunchState.Blocked &&
    [
      "A newer Craft publication exists; request its metadata update",
      "Craft publication changed before metadata signing",
    ].includes(launch.error ?? "");
  const updating = launch?.actions.some(
    (it) =>
      it.kind === ActionKind.Metadata &&
      !(staleMetadata && it.state === ActionState.Pending) &&
      ["PENDING", "RESERVED", "SIGNED"].includes(it.state)
  );
  const active =
    launch?.state === LaunchState.Armed ||
    launch?.state === LaunchState.Running;
  const retryAt =
    active && initialization
      ? getDropForgeActionRetryAt(initialization)
      : undefined;
  const initializing =
    !initializationBlocked &&
    (initialization?.state === ActionState.Reserved ||
      initialization?.state === ActionState.Signed ||
      (initialization?.state === ActionState.Pending && active));
  const blocked =
    (launch?.state === LaunchState.Blocked && !staleMetadata) ||
    launch?.state === LaunchState.Cancelled;
  return {
    initialization,
    initialized,
    initializationBlocked,
    initializing,
    updating,
    blocked,
    retryAt,
  };
}

export default function CraftLaunchActions({
  claimId,
  metadata,
  dirty,
}: Readonly<{
  claimId: number;
  metadata: string | undefined | null;
  dirty: boolean;
}>) {
  const { contract } = useDropForgeMintingConfig();
  const { requestAuth } = useAuth();
  const locale = useBrowserLocale();
  const headingId = useId();
  const client = useQueryClient();
  const query = useDropForgeLaunch(claimId, { watch: true });
  const settings = useDropForgeSettings();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const launch = query.data;
  const {
    initialization,
    initialized,
    initializationBlocked,
    initializing,
    updating,
    blocked,
    retryAt,
  } = getCraftLaunchProgress(launch);
  const pending =
    submitting || initializing || !!updating || launch?.manual_pending === true;
  const published = !!metadata && !dirty;
  const showAction = initialized
    ? !!updating || (published && metadata !== launch?.metadata_location)
    : initializing ||
      initializationBlocked ||
      !launch ||
      launch.state === LaunchState.Draft;
  const automaticLaunchOff =
    !initialized && settings.data?.automation_enabled === false;
  const disabled =
    !!pending ||
    initializationBlocked ||
    !published ||
    blocked ||
    query.isLoading ||
    query.isError ||
    (!initialized && settings.data?.automation_enabled !== true);
  async function run() {
    if (disabled || !showAction) return;
    setSubmitting(true);
    setError(null);
    try {
      if (!(await requestAuth()).success) return;
      const saved = await requestForgeLaunch(contract, claimId, !!initialized);
      client.setQueryData(forgeLaunchKey(contract, claimId), saved);
    } catch (e) {
      setError(getToastErrorDetails(e) ?? t(locale, "dropForge.launchError"));
      await query.refetch();
    } finally {
      setSubmitting(false);
    }
  }
  const failure =
    error ??
    launch?.error ??
    (!initialized ? initialization?.attempt_error : null) ??
    getToastErrorDetails(query.error) ??
    (!initialized ? getToastErrorDetails(settings.error) : null);
  const showBlocked = initializationBlocked && !launch?.manual_pending;
  const showRetryScheduled =
    !initialized &&
    !initializationBlocked &&
    !launch?.manual_pending &&
    !automaticLaunchOff &&
    retryAt !== undefined;
  const waitingForRetry = showBlocked || showRetryScheduled;
  const showSpinner = pending && !waitingForRetry;
  const label = getLaunchLabel({
    initialized,
    updating: !!updating,
    initializing: initializing || (submitting && !initialized),
    manual: launch?.manual_pending === true,
    showBlocked,
    showRetryScheduled,
  });
  let actionClassName = BTN_PRIMARY;
  if (waitingForRetry) {
    actionClassName = `${disabledActionClassName} tw-bg-iron-800 tw-text-iron-100 tw-ring-iron-600`;
  } else if (pending) {
    actionClassName = `${disabledActionClassName} tw-bg-primary-600 tw-text-white tw-ring-primary-400/60`;
  }
  return (
    <section
      aria-labelledby={headingId}
      className={`${dropForgePanelClassName} tw-flex tw-min-h-10 tw-flex-col tw-gap-3 min-[480px]:tw-flex-row min-[480px]:tw-items-center`}
    >
      <div className="tw-min-w-0 tw-flex-1 tw-space-y-1">
        <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
          <h2
            id={headingId}
            className={`${dropForgePanelTitleClassName} tw-m-0 tw-text-iron-50`}
          >
            {t(locale, "dropForge.launch")}
          </h2>
          {launch && <DropForgeAutoLaunchPill />}
        </div>
        {failure && (
          <p
            role="alert"
            className="tw-m-0 tw-break-words tw-text-sm tw-text-error"
          >
            {failure}
          </p>
        )}
        <div
          role="status"
          aria-live="polite"
          className="tw-text-sm tw-text-iron-300"
        >
          {showAction && !initialized && !disabled && !failure && (
            <div>{t(locale, "dropForge.launchDescription")}</div>
          )}
          {initialized && <div>{t(locale, "dropForge.claimInitialized")}</div>}
          {automaticLaunchOff && (
            <div>{t(locale, "dropForge.automaticLaunchOff")}</div>
          )}
          {!published && <div>{t(locale, "dropForge.publishFirst")}</div>}
          {waitingForRetry && (
            <div className="tw-space-y-1">
              {!automaticLaunchOff && retryAt !== undefined && (
                <div className="tw-text-xs sm:tw-text-sm">
                  {formatDropForgeRetry(locale, retryAt)}
                </div>
              )}
              {showBlocked && (
                <div>
                  {t(locale, "dropForge.manualInitializationAvailable")}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      {showAction && (
        <button
          type="button"
          onClick={() => {
            void run();
          }}
          disabled={disabled}
          aria-busy={showSpinner}
          className={`${actionClassName} tw-inline-flex tw-min-h-11 tw-w-full tw-max-w-full tw-items-center tw-justify-center tw-gap-2 min-[480px]:tw-ml-auto min-[480px]:tw-w-fit min-[480px]:tw-shrink-0`}
        >
          {showSpinner && (
            <span
              aria-hidden="true"
              className="tw-h-4 tw-w-4 tw-flex-shrink-0 tw-animate-spin tw-rounded-full tw-border-2 tw-border-solid tw-border-white/40 tw-border-t-white motion-reduce:tw-animate-none"
            />
          )}
          {!waitingForRetry && !pending && (
            <span aria-hidden="true" className="tw-flex tw-shrink-0">
              <DropForgeLaunchIcon className="tw-h-4 tw-w-4" />
            </span>
          )}
          {t(locale, label)}
        </button>
      )}
    </section>
  );
}
