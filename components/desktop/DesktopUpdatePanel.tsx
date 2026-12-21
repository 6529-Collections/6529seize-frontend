"use client";

import {
  ArrowDownCircleIcon,
  ArrowPathIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { getDesktopShellApi } from "@/helpers/desktop-shell";
import type { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDate } from "@/i18n/format";
import { t } from "@/i18n/messages";
import {
  type DesktopUpdateCheckResult,
  waitForUpdateCheckFeedback,
} from "@/lib/desktop/checkDesktopUpdates";
import { DEFAULT_DESKTOP_DOWNLOAD_PAGE } from "@/lib/desktop/updateDownloadPage";
import {
  type DesktopUpdateState,
  desktopUpdateTone,
} from "@/lib/desktop/updateState";
import {
  checkDesktopUpdateNow,
  getLastDesktopManualCheck,
  getServerLastDesktopManualCheck,
  recordDesktopManualCheck,
  setDesktopUpdateSettings,
  subscribeDesktopManualCheck,
} from "@/services/desktop/desktopUpdateState";
import {
  desktopUpdatePrimaryAction,
  desktopUpdateStateKey,
  UPDATE_SECONDARY_CLASS,
  UPDATE_TONE_CLASS,
  useDesktopUpdateActions,
} from "./desktopUpdateActions";

type Locale = ReturnType<typeof useBrowserLocale>;

const LINK_CLASS =
  "tw-cursor-pointer tw-border-0 tw-bg-transparent tw-p-0 tw-text-left tw-text-sm tw-font-medium tw-text-primary-300 tw-underline tw-underline-offset-4 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400";

/** States whose release can be downloaded by hand ("Update now"). */
const OFFERS_UPDATE = new Set(["U4", "U5", "U6", "U12", "U13"]);
/** States about a release whose notes the person may want first (R57). */
const HAS_NOTES = new Set(["U4", "U5", "U6", "U7", "U8", "U12", "U13"]);

const ACTION_LABELS = [
  "desktop.update.checkNow",
  "desktop.update.checking",
  "desktop.update.updateNow",
  "desktop.update.updating",
  "desktop.update.restart",
  "desktop.update.tryAgain",
] as const;

/** Opens a 6529.io page in the system browser. */
function openOnWebsite(url: string): void {
  try {
    getDesktopShellApi()?.openExternal(url);
  } catch {
    // The link text names the page, so it can be opened by hand.
  }
}

const releaseNotesUrl = (version: string) =>
  `${DEFAULT_DESKTOP_DOWNLOAD_PAGE}/releases#${encodeURIComponent(version)}`;

function SettingSwitch({
  label,
  checked,
  disabled,
  description,
  onChange,
}: {
  readonly label: string;
  readonly checked: boolean;
  readonly disabled: boolean;
  readonly description: string | null;
  readonly onChange: (next: boolean) => void;
}) {
  const labelId = useId();
  const descriptionId = useId();
  return (
    <div className="tw-flex tw-items-start tw-justify-between tw-gap-4">
      <div className="tw-min-w-0">
        <span
          id={labelId}
          className="tw-text-sm tw-font-medium tw-text-iron-100"
        >
          {label}
        </span>
        {description && (
          <p
            id={descriptionId}
            className="tw-m-0 tw-mt-0.5 tw-text-xs tw-text-iron-400"
          >
            {description}
          </p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        aria-describedby={description ? descriptionId : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`tw-relative tw-inline-flex tw-h-6 tw-w-11 tw-flex-none tw-cursor-pointer tw-items-center tw-rounded-full tw-border-2 tw-border-solid tw-border-transparent tw-p-0 tw-transition-colors focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 disabled:tw-cursor-not-allowed disabled:tw-opacity-50 motion-reduce:tw-transition-none ${
          checked ? "tw-bg-primary-500" : "tw-bg-iron-700"
        }`}
      >
        <span
          aria-hidden="true"
          className={`tw-inline-block tw-h-5 tw-w-5 tw-rounded-full tw-bg-iron-50 tw-transition-transform motion-reduce:tw-transition-none ${
            checked ? "tw-translate-x-5" : "tw-translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}

const CHECK_STATUS = {
  idle: null,
  checking: "desktop.appInfo.checkingUpdates",
  current: "desktop.appInfo.noUpdates",
  available: "desktopUpdate.available",
  failed: "desktop.appInfo.checkFailed",
} as const;
type UpdateCheckStatus = keyof typeof CHECK_STATUS;

function getCheckMessage(
  state: DesktopUpdateState,
  checkStatus: UpdateCheckStatus
) {
  // The host sends its update state and check result as separate events.
  if (state.id === "U3") {
    // The host headline already explains the failure.
    if (checkStatus === "failed") return "desktop.update.checkFailedRetry";
    if (checkStatus !== "checking") return null;
  }
  if (checkStatus === "current" && state.version !== null) return null;
  if (checkStatus === "available" && state.id === "U1") return null;
  return CHECK_STATUS[checkStatus];
}

function useUpdateCheck(state: DesktopUpdateState, updating: boolean) {
  const stateKey = desktopUpdateStateKey(state);
  const [checking, setChecking] = useState(false);
  const latestState = useRef(state);
  useLayoutEffect(() => {
    latestState.current = state;
  }, [state]);
  const [completed, setCompleted] = useState<{
    readonly stateKey: string;
    readonly result: DesktopUpdateCheckResult;
  } | null>(null);
  if (completed && completed.stateKey !== stateKey) setCompleted(null);

  const checkState: UpdateCheckStatus = checking
    ? "checking"
    : (completed?.result ?? "idle");
  const checkDisabled = checking || updating;
  const checkNow = () => {
    if (checkDisabled) return;
    setChecking(true);
    const request = checkDesktopUpdateNow().then((result) => ({
      completedAt: Date.now(),
      result,
      state: latestState.current,
    }));
    void Promise.all([request, waitForUpdateCheckFeedback()]).then(
      ([check]) => {
        const checkedState = latestState.current;
        // The host can report the check failure after the result event.
        recordDesktopManualCheck(
          check.result === "failed" && checkedState.id === "U3"
            ? { ...check, state: checkedState }
            : check
        );
        setCompleted(
          check.result === "failed"
            ? null
            : {
                stateKey: desktopUpdateStateKey(checkedState),
                result: check.result,
              }
        );
        setChecking(false);
      }
    );
  };
  return { checkState, checking, checkDisabled, checkNow };
}

function UpdateStatusCard({
  state,
  locale,
  actions,
}: {
  readonly state: DesktopUpdateState;
  readonly locale: Locale;
  readonly actions: ReturnType<typeof useDesktopUpdateActions>;
}) {
  const updating = state.id === "U7" || actions.updating;
  const { checkState, checking, checkDisabled, checkNow } = useUpdateCheck(
    state,
    updating
  );
  const manualCheck = useSyncExternalStore(
    subscribeDesktopManualCheck,
    getLastDesktopManualCheck,
    getServerLastDesktopManualCheck
  );
  const feedCheckedAt =
    state.checkedAt === null ? null : state.checkedAt * 1000;
  const latestManualCheck =
    manualCheck &&
    (manualCheck.state === state ||
      (manualCheck.result !== "failed" &&
        (feedCheckedAt === null || manualCheck.completedAt >= feedCheckedAt)))
      ? manualCheck
      : null;
  const checkedAt = latestManualCheck?.completedAt ?? feedCheckedAt;
  const checkFailed = latestManualCheck?.result === "failed";
  const primary = desktopUpdatePrimaryAction(
    state,
    OFFERS_UPDATE.has(state.id) && state.version !== null,
    actions.update,
    actions.restart
  );
  const showPrimary = primary !== null || updating;
  const actionDisabled = updating || (primary === null && checking);
  const checkLabel = t(
    locale,
    checking ? "desktop.update.checking" : "desktop.update.checkNow"
  );
  const idleActionLabel = primary ? t(locale, primary.label) : checkLabel;
  const actionLabel = updating
    ? t(locale, "desktop.update.updating")
    : idleActionLabel;
  const tone = desktopUpdateTone(state);
  return (
    <div
      className={`tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-p-4 ${tone === "alert" ? "" : "tw-bg-white/[0.025]"} ${UPDATE_TONE_CLASS[tone]}`}
    >
      <div className="tw-min-w-0 tw-flex-[1_1_12rem]">
        <UpdateStatusText
          state={state}
          locale={locale}
          progress={actions.progress}
          checkState={
            checkState === "idle" && checkFailed ? "failed" : checkState
          }
        />
        {(checkedAt !== null || showPrimary) && (
          <div className="tw-mt-1 tw-flex tw-flex-wrap tw-items-center tw-gap-1">
            {checkedAt !== null && (
              <LastCheck
                checkedAt={checkedAt}
                failed={checkFailed}
                locale={locale}
              />
            )}
            {showPrimary && (
              <button
                type="button"
                aria-label={checkLabel}
                aria-busy={checking}
                title={checkLabel}
                aria-disabled={checkDisabled}
                onClick={checkNow}
                className="tw-grid tw-size-7 tw-flex-none tw-place-items-center tw-rounded-md tw-border-0 tw-bg-transparent tw-p-0 tw-text-iron-300 aria-disabled:tw-opacity-50 hover:tw-bg-white/10 hover:tw-text-white focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
              >
                <ArrowPathIcon
                  aria-hidden="true"
                  className={`tw-size-4 ${checking ? "motion-safe:tw-animate-spin" : ""}`}
                />
              </button>
            )}
          </div>
        )}
      </div>
      <button
        type="button"
        aria-busy={actionDisabled}
        aria-disabled={actionDisabled}
        onClick={() => {
          if (!actionDisabled) (primary?.run ?? checkNow)();
        }}
        className={`${UPDATE_SECONDARY_CLASS} tw-ml-auto tw-inline-grid tw-max-w-full tw-text-sm aria-disabled:tw-opacity-50 ${showPrimary ? "!tw-border-white !tw-bg-white !tw-text-black" : ""}`}
      >
        {ACTION_LABELS.map((label) => (
          <span
            key={label}
            aria-hidden="true"
            className="tw-invisible tw-col-start-1 tw-row-start-1"
          >
            {t(locale, label)}
          </span>
        ))}
        <span className="tw-col-start-1 tw-row-start-1">{actionLabel}</span>
      </button>
    </div>
  );
}

function LastCheck({
  checkedAt,
  failed,
  locale,
}: {
  readonly checkedAt: number;
  readonly failed: boolean;
  readonly locale: Locale;
}) {
  const date = new Date(checkedAt);
  const dateOptions: Intl.DateTimeFormatOptions = {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  };
  const time = formatDate(locale, date, dateOptions);
  return (
    <time
      dateTime={date.toISOString()}
      title={formatDate(locale, date, {
        ...dateOptions,
        timeZoneName: "short",
      })}
      className="tw-text-xs tw-text-iron-300"
    >
      {t(
        locale,
        failed ? "desktop.update.lastAttempt" : "desktop.update.lastChecked",
        { time }
      )}
    </time>
  );
}

function UpdateStatusText({
  state,
  locale,
  progress,
  checkState,
}: {
  readonly state: DesktopUpdateState;
  readonly locale: Locale;
  readonly progress: string | null;
  readonly checkState: UpdateCheckStatus;
}) {
  const isCurrent = state.id === "U1";
  const offersRelease =
    state.id === "U8" ||
    (state.version !== null && OFFERS_UPDATE.has(state.id));
  const offerIcon = offersRelease ? ArrowDownCircleIcon : null;
  const StatusIcon = isCurrent ? CheckCircleIcon : offerIcon;
  const checkMessage = getCheckMessage(state, checkState);
  return (
    <output aria-live="polite" aria-atomic="true" className="tw-block">
      <span className="tw-flex tw-items-center tw-gap-2 tw-break-words tw-text-sm tw-font-semibold">
        {StatusIcon && (
          <StatusIcon
            aria-hidden="true"
            className={`tw-size-4 tw-flex-none ${isCurrent ? "tw-text-emerald-300" : "tw-text-primary-300"}`}
          />
        )}
        {state.label ?? state.headline}
      </span>
      {state.label && (!isCurrent || state.checkedAt === null) && (
        <span className="tw-mt-1 tw-block tw-break-words tw-text-sm tw-text-iron-300">
          {state.headline}
        </span>
      )}
      {state.note && (
        <span className="tw-mt-1 tw-block tw-text-sm tw-text-iron-300">
          {state.note}
        </span>
      )}
      {progress && (
        <span className="tw-mt-1 tw-block tw-text-sm tw-text-iron-300">
          {progress}
        </span>
      )}
      <span
        className={
          checkMessage && checkState === "failed"
            ? "tw-mt-1 tw-block tw-text-sm tw-text-amber-100"
            : "tw-sr-only"
        }
      >
        {checkMessage
          ? t(locale, checkMessage, {
              action: t(locale, "desktop.update.checkNow"),
            })
          : ""}
      </span>
    </output>
  );
}

/**
 * The update view of 6529 Desktop's About dialog, for builds that install
 * their own updates: the running version, the state in the app's own words,
 * the buttons the release standard names for it (Check now, Update now,
 * Restart to update, Try again), the release notes link, and the two
 * settings. An install that cannot update by itself shows no switches.
 */
export default function DesktopUpdatePanel({
  state,
  locale,
}: {
  readonly state: DesktopUpdateState;
  readonly locale: Locale;
}) {
  const headingId = useId();
  const notesHeadingId = useId();
  const [saving, setSaving] = useState(false);
  const actions = useDesktopUpdateActions(locale, desktopUpdateStateKey(state));

  const changeSetting = (settings: {
    readonly check?: boolean;
    readonly auto?: boolean;
  }) => {
    setSaving(true);
    const report = actions.beginAction();
    setDesktopUpdateSettings(settings)
      .then((reason) => {
        if (reason === null) return;
        report(reason || t(locale, "desktop.update.settingsFailed"));
      })
      .catch(() => report(t(locale, "desktop.update.settingsFailed")))
      .finally(() => setSaving(false));
  };

  const notesVersion = HAS_NOTES.has(state.id) ? state.version : null;

  return (
    <section
      aria-labelledby={headingId}
      className="tw-flex tw-flex-col tw-gap-3 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pb-4 tw-pt-4"
    >
      <h3 id={headingId} className="tw-m-0 tw-text-base tw-font-semibold">
        {t(locale, "desktop.update.heading")}
      </h3>
      <UpdateStatusCard state={state} locale={locale} actions={actions} />
      {notesVersion && state.releaseNotes && (
        <section aria-labelledby={notesHeadingId}>
          <h4
            id={notesHeadingId}
            className="tw-m-0 tw-text-sm tw-font-semibold tw-text-iron-100"
          >
            {t(locale, "desktop.update.notesHeading", {
              version: notesVersion,
            })}
          </h4>
          <p
            // Notes are at most 1,000 bytes: shown in full, no scrolling.
            className="tw-m-0 tw-mt-1 tw-whitespace-pre-wrap tw-break-words tw-rounded-lg tw-bg-iron-900 tw-p-3 tw-text-sm tw-text-iron-200"
          >
            {state.releaseNotes}
          </p>
        </section>
      )}
      {notesVersion && (
        <button
          type="button"
          className={LINK_CLASS}
          onClick={() =>
            openOnWebsite(state.notesUrl ?? releaseNotesUrl(notesVersion))
          }
        >
          {t(locale, "desktop.update.releaseNotes", { version: notesVersion })}
        </button>
      )}
      {state.id === "U14" && (
        <button
          type="button"
          className={LINK_CLASS}
          onClick={() => openOnWebsite(DEFAULT_DESKTOP_DOWNLOAD_PAGE)}
        >
          {t(locale, "desktop.update.downloadPage")}
        </button>
      )}
      <div
        role="alert"
        className="tw-text-sm tw-text-amber-100 empty:tw-hidden"
      >
        {actions.problem}
      </div>
      {state.canInstall && (
        <div className="tw-flex tw-flex-col tw-gap-3 tw-pt-1">
          <SettingSwitch
            label={t(locale, "desktop.update.settingCheck")}
            checked={state.check}
            disabled={saving}
            description={null}
            onChange={(check) => changeSetting({ check })}
          />
          <SettingSwitch
            label={t(locale, "desktop.update.settingAuto")}
            checked={state.auto && state.check}
            disabled={saving || !state.check}
            description={
              state.check
                ? null
                : t(locale, "desktop.update.settingAutoNeedsCheck")
            }
            onChange={(auto) => changeSetting({ auto })}
          />
        </div>
      )}
    </section>
  );
}
