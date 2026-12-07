"use client";
import DropForgeActionGroups from "./DropForgeActionGroups";
import {
  ApiDropForgeActionKindEnum as ActionKind,
  ApiDropForgeActionStateEnum as ActionState,
} from "@/generated/models/ApiDropForgeAction";
import { useEffect, useEffectEvent, useState } from "react";
import { useDropForgeLaunch } from "@/hooks/useDropForgeLaunch";
import { ApiDropForgeManualRequestActionEnum as ManualAction } from "@/generated/models/ApiDropForgeManualRequest";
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
import { formatDate, formatInteger, formatTime } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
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

const neutralTone =
  "tw-w-fit tw-bg-iron-700/30 tw-text-iron-200 tw-ring-iron-500/40";
const blockedTone =
  "tw-w-fit tw-bg-amber-500/15 tw-text-amber-300 tw-ring-amber-400/40";
const completeTone =
  "tw-w-fit tw-bg-emerald-950 tw-text-emerald-200 tw-ring-emerald-600/40";

function automationHeading(
  launch: ApiDropForgeLaunch,
  statusKey: ReturnType<typeof automationStatusKey>,
  locale: SupportedLocale,
  now: number
): { label: string; tone: string } {
  const phase = launch.phases[0];
  const opening = getOpeningProgress(launch);
  if (
    !phase ||
    now >= phase.end * 1000 ||
    opening.total === 0 ||
    !["dropForge.automationArmed", "dropForge.automationRunning"].includes(
      statusKey
    )
  ) {
    return {
      label: t(locale, statusKey),
      tone:
        statusKey === "dropForge.automationBlocked" ? blockedTone : neutralTone,
    };
  }
  if (opening.confirmed < opening.total)
    return {
      label: t(locale, "dropForge.opening.progress", {
        confirmed: formatInteger(locale, opening.confirmed),
        total: formatInteger(locale, opening.total),
      }),
      tone: neutralTone,
    };
  const time = formatTime(locale, phase.start * 1000, {
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
  return {
    label:
      now < phase.start * 1000
        ? t(locale, "dropForge.opening.mintOpens", { time })
        : t(locale, "dropForge.opening.complete"),
    tone: completeTone,
  };
}

function nextScheduledAction(launch: ApiDropForgeLaunch, now: number) {
  return launch.actions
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
    .sort((left, right) => left.at - right.at)[0];
}

const recoveryCategories = {
  [ManualAction.ArtistAirdrop]: "dropForge.manualCategory.artist",
  [ManualAction.TeamAirdrop]: "dropForge.manualCategory.team",
  [ManualAction.Phase0Airdrop]: "dropForge.manualCategory.phase0",
  [ManualAction.Phase1Airdrop]: "dropForge.manualCategory.phase1",
  [ManualAction.Phase2Airdrop]: "dropForge.manualCategory.phase2",
  [ManualAction.PublicPhaseAirdrop]: "dropForge.manualCategory.public",
} as const satisfies Partial<Record<ManualAction, string>>;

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
  const [category, setCategory] = useState("");
  const canRecordHash = /^0x[\da-fA-F]{64}$/.test(hash);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useVisibleInterval(() => setNow(Date.now()), 30000);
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
  const heading = automationHeading(launch, statusKey, locale, now);
  const next =
    active &&
    !launch.manual_pending &&
    settings.data?.automation_enabled !== false
      ? nextScheduledAction(launch, now)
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
        cancel ? undefined : hash,
        cancel ? undefined : category
      );
      setHash("");
      setCategory("");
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
              label={heading.label}
              className={heading.tone}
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
        <output
          className="tw-block tw-text-sm tw-text-iron-300"
          aria-atomic="true"
        >
          {retryAt === undefined && next && next.at * 1000 > now && (
            <>
              {t(locale, "dropForge.nextAutomationAction", {
                time: formatDate(locale, next.at * 1000, {
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                  timeZoneName: "short",
                }),
              })}
              <span className="tw-block">
                {next.action.label ?? launch.phases[next.action.phase]?.name}
              </span>
            </>
          )}
        </output>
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
                onChange={(event) => {
                  setHash(event.target.value);
                  setCategory("");
                }}
                className="tw-ml-2 tw-rounded-lg tw-bg-iron-800 tw-p-2"
              />
            </label>
            {canRecordHash && (
              <label>
                {t(locale, "dropForge.manualCategory.label")}
                <select
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  className="tw-ml-2 tw-rounded-lg tw-bg-iron-800 tw-p-2"
                >
                  <option value="">
                    {t(locale, "dropForge.manualCategory.default")}
                  </option>
                  {Object.entries(recoveryCategories).map(
                    ([value, message]) => (
                      <option key={value} value={value}>
                        {t(locale, message)}
                      </option>
                    )
                  )}
                </select>
              </label>
            )}
            <Button
              variant="secondary"
              className="tw-max-w-full !tw-whitespace-normal"
              disabled={busy || !canRecordHash}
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
