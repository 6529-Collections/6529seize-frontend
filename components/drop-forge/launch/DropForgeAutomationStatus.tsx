"use client";
import DropForgeActionGroups from "./DropForgeActionGroups";
import { ApiDropForgeActionStateEnum as ActionState } from "@/generated/models/ApiDropForgeAction";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  type Ref,
} from "react";
import { useDropForgeLaunch } from "@/hooks/useDropForgeLaunch";
import { ApiDropForgeManualRequestActionEnum as ManualAction } from "@/generated/models/ApiDropForgeManualRequest";
import { ApiDropForgeManualProgressStateEnum as ManualState } from "@/generated/models/ApiDropForgeManualProgress";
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
import { formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { useVisibleInterval } from "@/hooks/usePageVisibility";
import "@/i18n/namespaces/drop-forge";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import DropForgeAccordionSection from "@/components/drop-forge/DropForgeAccordionSection";
import DropForgeStatusPill from "@/components/drop-forge/DropForgeStatusPill";
import Button from "@/components/utils/button/Button";
import type { DropForgeManualRecording } from "@/hooks/useDropForgeManualWrite";
import {
  getDropForgeActionGroup,
  getDropForgeActionRetryAt,
  getOpeningProgress,
  isDropForgeActionBlocked,
} from "./drop-forge-action-status";
import {
  formatDropForgeActionTime,
  formatDropForgeRetry,
} from "./drop-forge-retry-time";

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
  if (hasBlockedAction) return "dropForge.automationBlocked";
  if (launch.state === LaunchState.Blocked)
    return launch.actions.length > 0 &&
      launch.actions.every(
        ({ state }) =>
          state === ActionState.Confirmed || state === ActionState.Skipped
      )
      ? "dropForge.completed"
      : "dropForge.automationBlocked";
  if (launch.actions.some((action) => action.waiting_for_finalized_supply))
    return "dropForge.inline.waitingFinalizedSupply";
  if (hasScheduledRetry) return "dropForge.inline.retryScheduled";
  if (launch.state === LaunchState.Running)
    return "dropForge.automationRunning";
  if (launch.state === LaunchState.Draft) return "dropForge.automationDraft";
  return "dropForge.automationArmed";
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
  const opening = getOpeningProgress(launch.actions);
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
  return {
    label:
      now < phase.start * 1000
        ? t(locale, "dropForge.opening.mintOpens", {
            time: formatDropForgeActionTime(locale, phase.start),
          })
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
        !action.waiting_for_finalized_supply &&
        !isDropForgeActionBlocked(action)
    )
    .map((action) => ({
      action,
      at: Math.max(action.due, getDropForgeActionRetryAt(action, now) ?? 0),
    }))
    .filter(({ at, action }) => at * 1000 > now && at < action.deadline)
    .sort((left, right) => left.at - right.at)[0];
}

const recoveryCategories = {
  [ManualAction.ArtistAirdrop]: "dropForge.manualCategory.artist",
  [ManualAction.TeamAirdrop]: "dropForge.manualCategory.team",
  [ManualAction.NetworkMuseumAirdrop]: "dropForge.manualCategory.networkMuseum",
  [ManualAction.Phase0Airdrop]: "dropForge.manualCategory.phase0",
  [ManualAction.Phase1Airdrop]: "dropForge.manualCategory.phase1",
  [ManualAction.Phase2Airdrop]: "dropForge.manualCategory.phase2",
  [ManualAction.PublicPhaseAirdrop]: "dropForge.manualCategory.public",
} as const satisfies Partial<Record<ManualAction, string>>;

type SubmitManualHash = (hash: string, category?: string) => Promise<void>;

function ManualHashRecovery({
  initialHash = "",
  busy,
  submit,
  inputRef,
}: Readonly<{
  initialHash?: string;
  busy: boolean;
  submit: SubmitManualHash;
  inputRef?: Ref<HTMLInputElement>;
}>) {
  const locale = useBrowserLocale();
  const fieldId = useId();
  const [editedHash, setEditedHash] = useState<string>();
  const [category, setCategory] = useState("");
  const hash = editedHash ?? initialHash;
  const valid = /^0x[\da-fA-F]{64}$/.test(hash.trim());
  const fieldClassName =
    "tw-w-full tw-rounded-md tw-border tw-border-iron-700 tw-bg-iron-950 tw-px-3 tw-py-2 tw-text-sm tw-text-iron-100 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400";
  return (
    <form
      className="tw-flex tw-max-w-[74ch] tw-flex-col tw-items-start tw-gap-2"
      action={async () => {
        if (valid && !busy) await submit(hash.trim(), category || undefined);
      }}
    >
      <label htmlFor={fieldId}>{t(locale, "dropForge.manualHash")}</label>
      <input
        id={fieldId}
        ref={inputRef}
        className={`${fieldClassName} tw-font-mono`}
        value={hash}
        onChange={(event) => {
          setEditedHash(event.target.value);
          setCategory("");
        }}
        autoCapitalize="off"
        autoComplete="off"
        spellCheck={false}
      />
      {valid && (
        <div className="tw-flex tw-w-full tw-flex-col tw-gap-1">
          <label htmlFor={`${fieldId}-category`}>
            {t(locale, "dropForge.manualCategory.label")}
          </label>
          <select
            id={`${fieldId}-category`}
            value={category}
            className={fieldClassName}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="">
              {t(locale, "dropForge.manualCategory.default")}
            </option>
            {Object.entries(recoveryCategories).map(([value, message]) => (
              <option key={value} value={value}>
                {t(locale, message)}
              </option>
            ))}
          </select>
        </div>
      )}
      <Button type="submit" variant="secondary" disabled={busy || !valid}>
        {t(locale, "dropForge.recordTransaction")}
      </Button>
    </form>
  );
}

function ManualWalletRecovery({
  busy,
  submit,
  cancel,
}: Readonly<{
  busy: boolean;
  submit: SubmitManualHash;
  cancel: () => void;
}>) {
  const locale = useBrowserLocale();
  const holdHelpId = useId();
  const [showHashField, setShowHashField] = useState(false);
  const hasChangedMode = useRef(false);
  const focusHashField = useCallback((input: HTMLInputElement | null) => {
    input?.focus();
  }, []);
  const focusWalletButton = useCallback((button: HTMLButtonElement | null) => {
    if (hasChangedMode.current) button?.focus();
  }, []);
  return showHashField ? (
    <div className="tw-space-y-2">
      <ManualHashRecovery
        busy={busy}
        submit={submit}
        inputRef={focusHashField}
      />
      <Button
        variant="secondary"
        disabled={busy}
        onClick={() => setShowHashField(false)}
      >
        {t(locale, "dropForge.returnToWalletHold")}
      </Button>
    </div>
  ) : (
    <div className="tw-flex tw-flex-col tw-items-start tw-gap-2">
      <Button
        ref={focusWalletButton}
        variant="secondary"
        disabled={busy}
        onClick={() => {
          hasChangedMode.current = true;
          setShowHashField(true);
        }}
      >
        {t(locale, "dropForge.sentManualTransaction")}
      </Button>
      <div className="tw-space-y-1">
        <p id={holdHelpId} className="tw-mb-0 tw-text-sm tw-text-iron-300">
          {t(locale, "dropForge.clearWalletHoldHelp")}
        </p>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={cancel}
          aria-describedby={holdHelpId}
        >
          {t(locale, "dropForge.cancelManual")}
        </Button>
      </div>
    </div>
  );
}

function getRecoverableManualHashes(launch: ApiDropForgeLaunch) {
  if (launch.recoverable_manual_transaction_hashes !== undefined)
    return launch.recoverable_manual_transaction_hashes;
  if (!launch.manual_pending) return [];
  // The legacy API also uses NeedsReview for confirmed configuration
  // mismatches. Only a verification error identifies a proof to re-record.
  return Array.from(
    new Set(
      launch.actions.flatMap(({ manual_transaction: proof }) =>
        proof?.state === ManualState.NeedsReview && proof.error
          ? [proof.hash]
          : []
      )
    )
  );
}

function hasReceiptOnLegacyApi(launch: ApiDropForgeLaunch) {
  if (launch.manual_wallet_hold !== undefined) return false;
  return launch.actions.some(({ manual_transaction: proof }) => {
    if (proof?.state === ManualState.NeedsReview) return Boolean(proof.error);
    return (
      proof?.state === ManualState.Submitted ||
      proof?.state === ManualState.Mined
    );
  });
}

function ManualRecoveryControls({
  legacyHoldWithReceipt,
  recording,
  busy,
  submit,
  cancel,
  runRecovery,
}: Readonly<{
  legacyHoldWithReceipt: boolean;
  recording: DropForgeManualRecording | null | undefined;
  busy: boolean;
  submit: SubmitManualHash;
  cancel: () => void;
  runRecovery: (operation: () => Promise<unknown>) => Promise<void>;
}>) {
  const locale = useBrowserLocale();
  if (recording?.failed) {
    const disabled = busy || recording.busy;
    return (
      <div className="tw-space-y-2">
        <Button
          variant="secondary"
          disabled={disabled}
          onClick={recording.retry}
        >
          {t(locale, "dropForge.retryRecordingWalletHash")}
        </Button>
        <details>
          <summary>
            {t(locale, "dropForge.useDifferentTransactionHash")}
          </summary>
          <ManualHashRecovery
            busy={disabled}
            submit={(hash, category) =>
              runRecovery(() => recording.replace(hash, category))
            }
          />
        </details>
      </div>
    );
  }
  if (recording) {
    return (
      <p aria-hidden="true" className="tw-mb-0">
        {t(locale, "dropForge.recordingWalletHash")}
      </p>
    );
  }
  const walletRecovery = (
    <ManualWalletRecovery busy={busy} submit={submit} cancel={cancel} />
  );
  if (!legacyHoldWithReceipt) return walletRecovery;
  return (
    <details>
      <summary>{t(locale, "dropForge.recoverDifferentTransaction")}</summary>
      {walletRecovery}
    </details>
  );
}

export default function DropForgeAutomationStatus({
  claimId,
  onConfirmedWork,
  recording,
}: Readonly<{
  claimId: number;
  onConfirmedWork: () => void;
  recording?: DropForgeManualRecording | null;
}>) {
  const { contract } = useDropForgeMintingConfig();
  const { requestAuth } = useAuth();
  const locale = useBrowserLocale();
  const query = useDropForgeLaunch(claimId, { watch: true });
  const settings = useDropForgeSettings();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useVisibleInterval(() => setNow(Date.now()), 5000);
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
  const walletHold =
    launch.manual_wallet_hold ?? launch.manual_pending ?? false;
  const recoverableHashes = getRecoverableManualHashes(launch);
  const legacyHoldWithReceipt = hasReceiptOnLegacyApi(launch);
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
  const displayedErrors = new Set(
    [
      error ?? launch.error,
      walletHold && recording?.failed
        ? t(locale, "dropForge.recordingWalletHashFailed")
        : null,
      ...blockedActions
        .filter((action) => getDropForgeActionGroup(action) === "phase-0")
        .map((action) => action.attempt_error),
    ].filter((message): message is string => Boolean(message))
  );
  const retryTimes = launch.actions
    .map((action) => getDropForgeActionRetryAt(action, now))
    .filter((time) => time !== undefined);
  const canScheduleAutomaticWork =
    active &&
    !launch.manual_pending &&
    settings.data?.automation_enabled !== false;
  const retryAt =
    canScheduleAutomaticWork && retryTimes.length > 0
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
  const next = canScheduleAutomaticWork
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
  async function runRecovery(operation: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      if (!(await requestAuth()).success) return;
      await operation();
      await query.refetch();
    } catch (e) {
      setError(getToastErrorDetails(e) ?? t(locale, "dropForge.recoveryError"));
    } finally {
      setBusy(false);
    }
  }
  function recover(hash?: string, category?: string) {
    return runRecovery(() =>
      finishForgeManual(contract, claimId, null, hash, category)
    );
  }
  const controls = (canRetry || showPauseControl) && (
    <div className="tw-flex tw-flex-wrap tw-gap-2">
      {canRetry && (
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() =>
            void control(ApiDropForgeControlRequestOperationEnum.Retry)
          }
        >
          {t(locale, "dropForge.retryNow")}
        </Button>
      )}
      {showPauseControl && (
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
      )}
    </div>
  );
  return (
    <section aria-label={title}>
      <DropForgeAccordionSection
        title={title}
        childrenClassName="tw-flex tw-flex-col tw-gap-3"
        stackHeaderOnMobile
        compactTrigger
        headerRight={
          <output
            className="tw-flex tw-flex-col tw-gap-1 tw-text-xs min-[480px]:tw-items-end min-[480px]:tw-text-right sm:tw-text-sm"
            aria-atomic="true"
          >
            <DropForgeStatusPill
              label={heading.label}
              className={heading.tone}
            />
            <span className="tw-sr-only">
              {walletHold && recording && !recording.failed
                ? t(locale, "dropForge.recordingWalletHash")
                : ""}
            </span>
            {retryAt !== undefined && (
              <span className="tw-text-iron-400">
                {formatDropForgeRetry(locale, retryAt)}
              </span>
            )}
          </output>
        }
      >
        <div
          role="alert"
          className={
            displayedErrors.size === 0
              ? "tw-sr-only"
              : "tw-space-y-1 tw-text-sm tw-text-error"
          }
        >
          {Array.from(displayedErrors, (message) => (
            <p key={message} className="tw-mb-0">
              {message}
            </p>
          ))}
        </div>
        {retryAt === undefined && next && (
          <output
            className="tw-block tw-text-sm tw-text-iron-300"
            aria-atomic="true"
          >
            {t(locale, "dropForge.nextAutomationAction", {
              time: formatDropForgeActionTime(locale, next.at),
            })}
            <span className="tw-block">
              {next.action.label ?? launch.phases[next.action.phase]?.name}
            </span>
          </output>
        )}
        {active &&
          retryAt === undefined &&
          blockedActions.some((action) => action.wallet_blocked) && (
            <p className="tw-mb-0 tw-text-sm tw-text-iron-400">
              {t(locale, "dropForge.walletRetryManual")}
            </p>
          )}
        {controls}
        <DropForgeActionGroups
          launch={launch}
          now={now}
          payArtistEnabled={settings.data?.pay_artist_enabled}
          onChange={() => query.refetch()}
        />
        {walletHold && (
          <ManualRecoveryControls
            legacyHoldWithReceipt={legacyHoldWithReceipt}
            recording={recording}
            busy={busy}
            submit={recover}
            cancel={() => void recover()}
            runRecovery={runRecovery}
          />
        )}
        {recoverableHashes.map((hash) => (
          <details key={hash}>
            <summary>
              {t(locale, "dropForge.reviewManualTransaction", {
                hash: `${hash.slice(0, 10)}…${hash.slice(-6)}`,
              })}
            </summary>
            <ManualHashRecovery
              busy={busy}
              initialHash={hash}
              submit={recover}
            />
          </details>
        ))}
      </DropForgeAccordionSection>
    </section>
  );
}
