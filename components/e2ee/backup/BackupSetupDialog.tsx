"use client";

import { useId, useState, useSyncExternalStore, type ReactNode } from "react";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger, formatList, formatNumber } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/e2ee";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/e2ee-backup-setup";
import type {
  E2eeBackupManager,
  E2eeBackupSnapshot,
  PreparedBackup,
} from "@/lib/e2ee/backup";
import { tCount } from "../e2eeFormat";
import { E2EE_DIALOG_SCROLL_REGION, E2eeDialog } from "../ui/E2eeDialog";
import { CheckForm, type CodeGroup } from "./BackupCodeCheck";
import { getBackupErrorKey } from "./e2eeBackupErrors";

type Step = "why" | "save" | "check" | "upload";
type UploadState = "running" | "done" | "failed";

const STEP_NUMBER: Record<Step, number> = {
  why: 1,
  save: 2,
  check: 3,
  upload: 4,
};

/** Two different groups to type back, chosen once per dialog. */
function pickCheckGroups(count: number): readonly [number, number] {
  if (count < 2) {
    throw new Error("A recovery code has at least two groups to check");
  }
  const first = Math.floor(Math.random() * count);
  const offset = 1 + Math.floor(Math.random() * (count - 1));
  return [first, (first + offset) % count].toSorted((a, b) => a - b) as [
    number,
    number,
  ];
}

function downloadCode(locale: SupportedLocale, code: string) {
  const text = [
    t(locale, "e2ee.backup.code.fileHeading"),
    "",
    code,
    "",
    t(locale, "e2ee.backup.code.fileNote"),
    "",
  ].join("\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = t(locale, "e2ee.backup.code.fileName");
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/** "38 chats, 1,240 messages" from the snapshot, or null before a backup. */
export function formatBackupCounts(
  locale: SupportedLocale,
  snapshot: E2eeBackupSnapshot
): string | null {
  const counts = snapshot.counts;
  if (!counts) {
    return null;
  }
  return formatList(
    locale,
    [
      tCount(
        locale,
        {
          one: "e2ee.backup.counts.chats.one",
          other: "e2ee.backup.counts.chats.other",
        },
        counts.chats
      ),
      tCount(
        locale,
        {
          one: "e2ee.backup.counts.messages.one",
          other: "e2ee.backup.counts.messages.other",
        },
        counts.messages
      ),
    ],
    { style: "short", type: "unit" }
  );
}

/** Share of the current upload, or null when it can't be measured. */
export function getBackupPercent(snapshot: E2eeBackupSnapshot): number | null {
  const progress = snapshot.progress;
  if (!progress || progress.total <= 0) {
    return null;
  }
  return Math.min(1, progress.done / progress.total);
}

export function BackupProgressBar({
  locale,
  percent,
  label,
  showLabel = true,
}: {
  readonly locale: SupportedLocale;
  readonly percent: number | null;
  readonly label: string;
  /** False where the label is already shown (and announced) beside it. */
  readonly showLabel?: boolean;
}) {
  return (
    <div className="tw-flex tw-flex-col tw-gap-1.5">
      {showLabel || percent !== null ? (
        <div className="tw-flex tw-items-center tw-justify-between tw-gap-3 tw-text-xs tw-text-iron-300">
          {showLabel ? <span>{label}</span> : <span aria-hidden="true" />}
          {percent === null ? null : (
            <span>{formatNumber(locale, percent, { style: "percent" })}</span>
          )}
        </div>
      ) : null}
      {/* The native element carries the semantics; the bar below is visual. */}
      <progress
        aria-label={label}
        max={100}
        value={percent === null ? undefined : Math.round(percent * 100)}
        className="tw-sr-only"
      />
      <div
        aria-hidden="true"
        className="tw-h-1.5 tw-overflow-hidden tw-rounded-full tw-bg-iron-800"
      >
        <div
          className={`tw-h-full tw-rounded-full tw-bg-primary-400 ${
            percent === null
              ? "tw-w-1/3 motion-safe:tw-animate-pulse"
              : "tw-transition-[width] motion-reduce:tw-transition-none"
          }`}
          style={
            percent === null
              ? undefined
              : { width: `${Math.max(4, Math.round(percent * 100))}%` }
          }
        />
      </div>
    </div>
  );
}

function StepLabel({ step }: { readonly step: Step }) {
  const locale = useBrowserLocale();
  return (
    <p className="tw-m-0 tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-iron-500">
      {t(locale, "e2ee.backup.setup.step", {
        step: formatInteger(locale, STEP_NUMBER[step]),
        total: formatInteger(locale, Object.keys(STEP_NUMBER).length),
      })}
    </p>
  );
}

function Lines({ keys }: { readonly keys: readonly MessageKey[] }) {
  const locale = useBrowserLocale();
  return (
    <div className="tw-flex tw-flex-col tw-gap-2 tw-text-sm tw-leading-6 tw-text-iron-300">
      {keys.map((key) => (
        <p key={key} className="tw-m-0">
          {t(locale, key)}
        </p>
      ))}
    </div>
  );
}

function CodeGroups({
  groups,
  labelId,
}: {
  readonly groups: readonly CodeGroup[];
  readonly labelId: string;
}) {
  const locale = useBrowserLocale();
  return (
    <ol
      aria-labelledby={labelId}
      className="tw-m-0 tw-grid tw-list-none tw-grid-cols-2 tw-gap-2 tw-p-0 sm:tw-grid-cols-4"
    >
      {groups.map((group) => (
        <li
          key={group.number}
          className="tw-flex tw-items-baseline tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-900 tw-px-2.5 tw-py-2"
        >
          <span className="tw-w-5 tw-text-right tw-text-xs tw-text-iron-500">
            {formatInteger(locale, group.number)}
          </span>
          <span className="tw-font-mono tw-text-base tw-tracking-wider tw-text-iron-50">
            {group.value}
          </span>
        </li>
      ))}
    </ol>
  );
}

interface StepContent {
  readonly title: string;
  readonly body: ReactNode;
  readonly footer: ReactNode;
}

const WHY_KEYS: readonly MessageKey[] = [
  "e2ee.backup.setup.why.risk",
  "e2ee.backup.setup.why.copy",
  "e2ee.backup.setup.why.auto",
  "e2ee.backup.setup.why.next",
];
const REPLACE_KEYS: readonly MessageKey[] = [
  "e2ee.backup.setup.replace.body",
  "e2ee.backup.setup.replace.loss",
  "e2ee.backup.setup.why.next",
];

/** Step 2: the code, with Copy, Download and the paper option. */
function SaveBody({
  replacing,
  code,
  groups,
  onPaper,
  onSaved,
  onPaperChange,
}: {
  readonly replacing: boolean;
  readonly code: string;
  readonly groups: readonly CodeGroup[];
  readonly onPaper: boolean;
  readonly onSaved: () => void;
  readonly onPaperChange: (onPaper: boolean) => void;
}) {
  const locale = useBrowserLocale();
  const labelId = useId();
  const [copyKey, setCopyKey] = useState<MessageKey | null>(null);
  const copy = async () => {
    setCopyKey(null);
    try {
      await navigator.clipboard.writeText(code);
      onSaved();
      setCopyKey("e2ee.backup.setup.save.copied");
    } catch {
      setCopyKey("e2ee.backup.code.copyFailed");
    }
  };
  return (
    <div className="tw-flex tw-flex-col tw-gap-3">
      <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300">
        {t(locale, "e2ee.backup.setup.save.body")}
      </p>
      {replacing ? (
        <p className="tw-m-0 tw-rounded-lg tw-bg-amber-500/10 tw-p-3 tw-text-sm tw-leading-6 tw-text-amber-100">
          {t(locale, "e2ee.backup.setup.replace.keepCode")}
        </p>
      ) : null}
      <p id={labelId} className="tw-sr-only">
        {t(locale, "e2ee.backup.code.label")}
      </p>
      <CodeGroups groups={groups} labelId={labelId} />
      <div className="tw-flex tw-flex-wrap tw-gap-2">
        <Button variant="secondary" size="sm" onClick={() => void copy()}>
          {t(locale, "e2ee.backup.code.copy")}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            downloadCode(locale, code);
            onSaved();
          }}
        >
          {t(locale, "e2ee.backup.code.download")}
        </Button>
      </div>
      <output
        aria-live="polite"
        className="tw-block tw-min-h-5 tw-text-xs tw-text-iron-300"
      >
        {copyKey ? t(locale, copyKey) : null}
      </output>
      <label className="tw-flex tw-items-center tw-gap-2 tw-text-sm tw-text-iron-200">
        <input
          type="checkbox"
          checked={onPaper}
          onChange={(event) => onPaperChange(event.target.checked)}
          className="tw-size-4 tw-accent-primary-500"
        />
        {t(locale, "e2ee.backup.setup.save.paper")}
      </label>
      <p className="tw-m-0 tw-rounded-lg tw-bg-amber-500/10 tw-p-3 tw-text-xs tw-leading-5 tw-text-amber-100">
        {t(locale, "e2ee.backup.setup.save.private")}
      </p>
    </div>
  );
}

/**
 * Where an upload stands once it was left to a queued run (a conflict or
 * fork repair), after Turn on backup or Try again: running until that run
 * ends, then done or failed.
 */
function queuedUploadState(snapshot: E2eeBackupSnapshot): UploadState {
  if (snapshot.busy) {
    return "running";
  }
  if (snapshot.lastError !== null) {
    return "failed";
  }
  return snapshot.uploading ? "running" : "done";
}

/**
 * Step 4: the upload, then done (with counts) or failed (with Try again).
 * A backup replaced or turned off on another device meanwhile can't be
 * retried: `replacedNext` (restore, or turn on again) takes Try again's
 * place.
 */
function uploadContent(
  locale: SupportedLocale,
  {
    upload,
    snapshot,
    errorKey,
    pending,
    replacedNext,
    onClose,
    onRetry,
  }: {
    readonly upload: UploadState;
    readonly snapshot: E2eeBackupSnapshot;
    readonly errorKey: MessageKey | null;
    readonly pending: boolean;
    /** Set (possibly to null) once the backup was replaced elsewhere. */
    readonly replacedNext: ReactNode | undefined;
    readonly onClose: () => void;
    readonly onRetry: () => void;
  }
): StepContent {
  const close = (
    <Button variant="secondary" size="md" onClick={onClose}>
      {t(locale, "e2ee.action.close")}
    </Button>
  );
  if (upload === "running") {
    return {
      title: t(locale, "e2ee.backup.setup.upload.title"),
      body: (
        <div className="tw-flex tw-flex-col tw-gap-3">
          <BackupProgressBar
            locale={locale}
            percent={getBackupPercent(snapshot)}
            label={t(locale, "e2ee.backup.status.uploading")}
          />
          <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300">
            {t(locale, "e2ee.backup.setup.upload.background")}
          </p>
        </div>
      ),
      footer: close,
    };
  }
  if (upload === "done") {
    const counts = formatBackupCounts(locale, snapshot);
    return {
      title: t(locale, "e2ee.backup.setup.done.title"),
      body: (
        <div className="tw-flex tw-flex-col tw-gap-2 tw-text-sm tw-leading-6 tw-text-iron-300">
          <p className="tw-m-0 tw-text-iron-100">
            {counts
              ? t(locale, "e2ee.backup.setup.done.summary", { counts })
              : t(locale, "e2ee.backup.upToDate")}
          </p>
          <p className="tw-m-0">{t(locale, "e2ee.backup.setup.done.body")}</p>
        </div>
      ),
      footer: (
        <Button variant="action" size="md" onClick={onClose}>
          {t(locale, "e2ee.backup.setup.done.action")}
        </Button>
      ),
    };
  }
  const replaced = replacedNext !== undefined;
  return {
    title: t(locale, "e2ee.backup.setup.failed.title"),
    body: (
      <div className="tw-flex tw-flex-col tw-gap-2 tw-text-sm tw-leading-6 tw-text-iron-300">
        {replaced ? null : (
          <p className="tw-m-0">{t(locale, "e2ee.backup.setup.failed.body")}</p>
        )}
        {errorKey ? (
          <p role="alert" className="tw-m-0 tw-text-rose-300">
            {t(locale, errorKey)}
          </p>
        ) : null}
      </div>
    ),
    footer: (
      <>
        {close}
        {replaced ? (
          replacedNext
        ) : (
          <Button
            variant="action"
            size="md"
            loading={pending}
            onClick={onRetry}
          >
            {t(locale, "e2ee.action.retry")}
          </Button>
        )}
      </>
    ),
  };
}

/**
 * Turning on (or replacing) encrypted backup in four steps: why, save the
 * code (Continue unlocks after Copy, Download or "on paper"), check two
 * groups (in the browser, nothing sent), then the upload, which keeps going
 * in the background if the dialog closes. The code is never stored.
 */
export function BackupSetupDialog({
  manager,
  prepared,
  replacing,
  onClose,
  onRestore,
  onTurnOn,
  onConfirmed,
  checkGroups,
}: {
  readonly manager: E2eeBackupManager;
  readonly prepared: PreparedBackup;
  /** Replacing an existing backup (a new recovery code). */
  readonly replacing: boolean;
  readonly onClose: () => void;
  /**
   * The next step once the backup was replaced or turned off on another
   * device meanwhile (nothing left to retry): restore it, or start again.
   */
  readonly onRestore?: (() => void) | undefined;
  readonly onTurnOn?: (() => void) | undefined;
  /**
   * Continue to device approval only once this backup is active. A queued
   * upload keeps the existing progress and retry controls until it finishes.
   */
  readonly onConfirmed?: (() => void) | undefined;
  /** Fixed groups to check, for tests; random otherwise. */
  readonly checkGroups?: readonly [number, number];
}) {
  const locale = useBrowserLocale();
  const formId = useId();
  const saveHintId = useId();
  const groups: readonly CodeGroup[] = prepared.code
    .split("-")
    .map((value, index) => ({ number: index + 1, value }));
  const [step, setStep] = useState<Step>("why");
  const [saved, setSaved] = useState(false);
  const [onPaper, setOnPaper] = useState(false);
  const [wanted] = useState(
    () => checkGroups ?? pickCheckGroups(groups.length)
  );
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  // "queued": the upload (or Try again) ended with another run queued; the
  // snapshot tells the rest.
  const [upload, setUpload] = useState<UploadState | "queued">("running");
  const [pending, setPending] = useState(false);
  const snapshot = useSyncExternalStore(
    manager.subscribe,
    manager.getSnapshot,
    manager.getSnapshot
  );
  const canContinue = saved || onPaper;

  const startUpload = async () => {
    setErrorKey(null);
    setStep("upload");
    setUpload("running");
    try {
      // Done only once the new backup is active and fully uploaded, not
      // while a queued run still has to finish it.
      const uploaded = await manager.confirmBackup(prepared);
      if (uploaded && onConfirmed) {
        onConfirmed();
        return;
      }
      setUpload(uploaded ? "done" : "queued");
    } catch (error) {
      // A failed first upload of a created backup resolves false (above,
      // with the error in the snapshot). Rejected: nothing was created, so
      // Turn on backup starts afresh; or it was replaced elsewhere meanwhile.
      const key = getBackupErrorKey(error);
      setErrorKey(key);
      if (key === "e2ee.backup.error.replaced") {
        setUpload("failed");
      } else {
        setStep("check");
      }
    }
  };

  const retry = async () => {
    setPending(true);
    setErrorKey(null);
    setUpload("running");
    try {
      // Done only once everything is uploaded, not while a run is queued.
      setUpload((await manager.backupNow()) ? "done" : "queued");
    } catch (error) {
      const key = getBackupErrorKey(error);
      if (key === "e2ee.backup.error.replaced") {
        // Replaced elsewhere: nothing left to retry here.
        setUpload("failed");
        setErrorKey(key);
      } else {
        // The manager recorded the failure and retries it: follow its state,
        // so a later automatic retry that succeeds shows as done.
        setUpload("queued");
      }
    } finally {
      setPending(false);
    }
  };

  const continueButton = (
    next: Step,
    { disabled = false, describedBy }: { disabled?: boolean; describedBy?: string } = {}
  ) => (
    <Button
      variant="action"
      size="md"
      disabled={disabled}
      aria-describedby={describedBy}
      onClick={() => setStep(next)}
    >
      {t(locale, "e2ee.backup.setup.continue")}
    </Button>
  );

  const shownUpload =
    upload === "queued" ? queuedUploadState(snapshot) : upload;
  const shownErrorKey =
    errorKey ??
    (shownUpload === "failed" && snapshot.lastError !== null
      ? getBackupErrorKey(snapshot.lastError)
      : null);
  const nextStep = () => {
    if (snapshot.phase === "available" && onRestore) {
      return (
        <Button variant="action" size="md" onClick={onRestore}>
          {t(locale, "e2ee.backup.action.restore")}
        </Button>
      );
    }
    if (snapshot.phase === "off" && onTurnOn) {
      return (
        <Button variant="action" size="md" onClick={onTurnOn}>
          {t(locale, "e2ee.backup.action.turnOn")}
        </Button>
      );
    }
    return null;
  };

  const contents: Record<Step, () => StepContent> = {
    why: () => ({
      title: t(
        locale,
        replacing
          ? "e2ee.backup.setup.replace.title"
          : "e2ee.backup.setup.why.title"
      ),
      body: <Lines keys={replacing ? REPLACE_KEYS : WHY_KEYS} />,
      footer: (
        <>
          <Button variant="secondary" size="md" onClick={onClose}>
            {t(
              locale,
              replacing ? "e2ee.action.cancel" : "e2ee.backup.setup.notNow"
            )}
          </Button>
          {continueButton("save")}
        </>
      ),
    }),
    save: () => ({
      title: t(
        locale,
        replacing ? "e2ee.backup.code.newTitle" : "e2ee.backup.code.title"
      ),
      body: (
        <SaveBody
          replacing={replacing}
          code={prepared.code}
          groups={groups}
          onPaper={onPaper}
          onSaved={() => setSaved(true)}
          onPaperChange={setOnPaper}
        />
      ),
      footer: (
        <>
          {/* Why Continue waits, beside it: above it on phones, at the
              start of the row from sm. */}
          {canContinue ? null : (
            <p
              id={saveHintId}
              className="tw-order-last tw-m-0 tw-text-xs tw-text-iron-400 sm:tw-order-first sm:tw-mr-auto sm:tw-self-center"
            >
              {t(locale, "e2ee.backup.setup.save.hint")}
            </p>
          )}
          <Button variant="secondary" size="md" onClick={() => setStep("why")}>
            {t(locale, "e2ee.backup.setup.back")}
          </Button>
          {continueButton(
            "check",
            canContinue ? {} : { disabled: true, describedBy: saveHintId }
          )}
        </>
      ),
    }),
    check: () => ({
      title: t(locale, "e2ee.backup.setup.check.title"),
      body: (
        <CheckForm
          formId={formId}
          code={prepared.code}
          groups={groups}
          wanted={wanted}
          errorKey={errorKey}
          onValid={() => void startUpload()}
          onSeeAgain={() => setStep("save")}
        />
      ),
      footer: (
        <>
          <Button variant="secondary" size="md" onClick={onClose}>
            {t(locale, "e2ee.action.cancel")}
          </Button>
          <Button variant="action" size="md" type="submit" form={formId}>
            {t(
              locale,
              replacing
                ? "e2ee.backup.code.confirmNew"
                : "e2ee.backup.code.confirm"
            )}
          </Button>
        </>
      ),
    }),
    upload: () =>
      uploadContent(locale, {
        upload: shownUpload,
        snapshot,
        errorKey: shownErrorKey,
        replacedNext:
          shownErrorKey === "e2ee.backup.error.replaced"
            ? nextStep()
            : undefined,
        pending,
        onClose: shownUpload === "done" ? (onConfirmed ?? onClose) : onClose,
        onRetry: () => void retry(),
      }),
  };
  const content = contents[step]();
  const showStep = step !== "upload" || shownUpload === "running";

  return (
    <E2eeDialog
      open
      onClose={onClose}
      title={content.title}
      closeLabel={t(locale, "e2ee.action.close")}
      size="md"
      scrollBody
      footer={content.footer}
    >
      <div
        className={`tw-flex tw-flex-col tw-gap-3 ${E2EE_DIALOG_SCROLL_REGION}`}
      >
        {showStep ? <StepLabel step={step} /> : null}
        {content.body}
        {/* The title changes in place from uploading to done or failed. */}
        {step === "upload" ? (
          <output className="tw-sr-only">{content.title}</output>
        ) : null}
      </div>
    </E2eeDialog>
  );
}
