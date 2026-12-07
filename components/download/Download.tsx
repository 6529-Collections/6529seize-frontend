"use client";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useCapacitor from "@/hooks/useCapacitor";
import useDownloader from "@/hooks/useDownloader";
import { formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/save-to-device";
import {
  faDownload,
  faXmarkCircle,
  faCheckCircle,
} from "@fortawesome/free-solid-svg-icons";
import {
  type MouseEvent,
  useEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import { ArrowDownTrayIcon, ShareIcon } from "@heroicons/react/24/outline";

type DownloadVariant = "default" | "text" | "submission";

interface Props {
  href: string;
  name: string;
  extension: string;
  showProgress?: boolean | undefined;
  className?: string | undefined;
  variant?: DownloadVariant | undefined;
  alwaysShowText?: boolean | undefined;
  labels?: Partial<DownloadLabels> | undefined;
}

export type DownloadLabels = {
  readonly cancelDownload: string;
  readonly complete: string;
  readonly dismissComplete: string;
  readonly download: string;
  readonly downloadComplete: string;
  readonly downloadFile: string;
  readonly downloading: string;
  readonly downloadingFile: string;
  readonly downloadingProgress: (percentage: number) => string;
};

function getDefaultDownloadLabels(locale: SupportedLocale): DownloadLabels {
  return {
    cancelDownload: t(locale, "media.cancelDownload"),
    complete: t(locale, "media.downloadDone"),
    dismissComplete: t(locale, "media.dismissDownloadComplete"),
    download: t(locale, "media.download"),
    downloadComplete: t(locale, "media.downloadComplete"),
    downloadFile: t(locale, "media.downloadFile"),
    downloading: t(locale, "media.downloading"),
    downloadingFile: t(locale, "media.downloadingFile"),
    downloadingProgress: (percentage) =>
      t(locale, "media.downloadingProgress", {
        percentage: formatInteger(locale, percentage),
      }),
  };
}

function getDownloadLabels(
  locale: SupportedLocale,
  labels: Partial<DownloadLabels> | undefined
): DownloadLabels {
  const defaults = getDefaultDownloadLabels(locale);
  return {
    cancelDownload: labels?.cancelDownload ?? defaults.cancelDownload,
    complete: labels?.complete ?? defaults.complete,
    dismissComplete: labels?.dismissComplete ?? defaults.dismissComplete,
    download: labels?.download ?? defaults.download,
    downloadComplete: labels?.downloadComplete ?? defaults.downloadComplete,
    downloadFile: labels?.downloadFile ?? defaults.downloadFile,
    downloading: labels?.downloading ?? defaults.downloading,
    downloadingFile: labels?.downloadingFile ?? defaults.downloadingFile,
    downloadingProgress:
      labels?.downloadingProgress ?? defaults.downloadingProgress,
  };
}

type CompletionAction = "show" | "hide";

function completionReducer(
  _isCompleted: boolean,
  action: CompletionAction
): boolean {
  return action === "show";
}

const ICON_ACTION_CLASS =
  "tw-inline-flex tw-size-9 tw-flex-shrink-0 tw-cursor-pointer tw-items-center tw-justify-center tw-rounded-full tw-border-0 tw-bg-iron-900 tw-transition tw-duration-300 tw-ease-out desktop-hover:hover:tw-bg-iron-800";

function getTextActionClassName(variant: DownloadVariant): string {
  return `tw-flex tw-min-h-6 tw-cursor-pointer tw-items-center tw-gap-1.5 tw-border-0 tw-bg-transparent tw-text-xs tw-font-medium tw-transition-colors tw-duration-300 desktop-hover:hover:tw-text-iron-100 ${
    variant === "submission"
      ? "tw-text-iron-300/80 focus-visible:tw-text-iron-300 active:tw-text-iron-300"
      : "tw-text-iron-500"
  }`;
}

type DownloadContentProps = {
  readonly alwaysShowText?: boolean | undefined;
  readonly isCompleted: boolean;
  readonly isInProgress: boolean;
  readonly labels: DownloadLabels;
  readonly normalizedPercentage: number | null;
  readonly onCancel: () => void;
  readonly onDismissComplete: () => void;
  readonly onStartDownload: () => void;
  readonly showProgress: boolean;
  readonly variant: DownloadVariant;
};

function DownloadContent({
  alwaysShowText,
  isCompleted,
  isInProgress,
  labels,
  normalizedPercentage,
  onCancel,
  onDismissComplete,
  onStartDownload,
  showProgress,
  variant,
}: DownloadContentProps) {
  function handleDownloadClick(event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    onStartDownload();
  }

  if (isCompleted) {
    return (
      <div
        className="tw-inline-flex tw-h-9 tw-flex-shrink-0 tw-items-center tw-justify-center tw-gap-2 tw-rounded-full tw-border-0 tw-bg-iron-900 tw-px-3 tw-text-white tw-transition tw-duration-300 tw-ease-out"
        aria-label={labels.downloadComplete}
      >
        <span className="tw-text-sm tw-font-medium tw-leading-[2.25rem]">
          {labels.complete}
        </span>
        <button
          aria-label={labels.dismissComplete}
          type="button"
          onClick={onDismissComplete}
          className="tw-flex tw-cursor-pointer tw-items-center tw-justify-center tw-border-0 tw-bg-transparent tw-p-0 tw-text-white"
        >
          <FontAwesomeIcon
            aria-hidden="true"
            icon={faCheckCircle}
            className="tw-h-5 tw-w-5 tw-flex-shrink-0"
          />
        </button>
      </div>
    );
  }

  if (!isInProgress || !showProgress) {
    if (variant === "text" || variant === "submission") {
      return (
        <button
          onClick={handleDownloadClick}
          className={getTextActionClassName(variant)}
          aria-label={labels.downloadFile}
          type="button"
        >
          <ArrowDownTrayIcon
            aria-hidden="true"
            className="tw-h-4 tw-w-4 tw-flex-shrink-0"
          />
          <span className={alwaysShowText ? "" : "tw-hidden sm:tw-inline"}>
            {labels.download}
          </span>
        </button>
      );
    }

    return (
      <button
        onClick={handleDownloadClick}
        className={ICON_ACTION_CLASS}
        aria-label={labels.downloadFile}
        type="button"
      >
        <FontAwesomeIcon
          aria-hidden="true"
          icon={faDownload}
          className="tw-h-4 tw-w-4 tw-flex-shrink-0 tw-text-white"
        />
      </button>
    );
  }

  return (
    <div
      className="tw-inline-flex tw-h-9 tw-flex-shrink-0 tw-items-center tw-justify-center tw-gap-2 tw-rounded-full tw-border-0 tw-bg-iron-900 tw-px-3 tw-text-white tw-transition tw-duration-300 tw-ease-out"
      aria-label={labels.downloadingFile}
    >
      <span className="tw-text-sm tw-font-medium tw-leading-[2.25rem]">
        {normalizedPercentage === null
          ? labels.downloading
          : labels.downloadingProgress(normalizedPercentage)}
      </span>
      <button
        aria-label={labels.cancelDownload}
        type="button"
        onClick={onCancel}
        className="tw-flex tw-cursor-pointer tw-items-center tw-justify-center tw-border-0 tw-bg-transparent tw-p-0 tw-text-white"
      >
        <FontAwesomeIcon
          aria-hidden="true"
          icon={faXmarkCircle}
          className="tw-h-5 tw-w-5 tw-flex-shrink-0"
        />
      </button>
    </div>
  );
}

function ShareButton({
  label,
  name,
  alwaysShowText,
  variant,
  isBusy,
  onShare,
}: {
  readonly label: string;
  readonly name: string;
  readonly alwaysShowText?: boolean | undefined;
  readonly variant: DownloadVariant;
  /** A download or share is running; the button stays focusable. */
  readonly isBusy: boolean;
  readonly onShare: () => void;
}) {
  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    if (!isBusy) {
      onShare();
    }
  }

  // aria-disabled rather than disabled, so focus stays on the button
  // while the share it started is running.
  const busyProps = {
    "aria-busy": isBusy,
    "aria-disabled": isBusy,
  } as const;

  if (variant === "text" || variant === "submission") {
    return (
      <button
        onClick={handleClick}
        className={`${getTextActionClassName(variant)} aria-disabled:tw-cursor-default aria-disabled:tw-opacity-60`}
        aria-label={name}
        type="button"
        {...busyProps}
      >
        <ShareIcon
          aria-hidden="true"
          className="tw-h-4 tw-w-4 tw-flex-shrink-0"
        />
        <span className={alwaysShowText ? "" : "tw-hidden sm:tw-inline"}>
          {label}
        </span>
      </button>
    );
  }

  return (
    <button
      onClick={handleClick}
      className={`${ICON_ACTION_CLASS} aria-disabled:tw-cursor-default aria-disabled:tw-opacity-60`}
      aria-label={name}
      type="button"
      {...busyProps}
    >
      <ShareIcon
        aria-hidden="true"
        className="tw-h-4 tw-w-4 tw-flex-shrink-0 tw-text-white"
      />
    </button>
  );
}

export default function Download(props: Readonly<Props>) {
  const { percentage, download, share, cancel, isInProgress, canSaveToDevice } =
    useDownloader();
  const { isCapacitor } = useCapacitor();
  const locale = useBrowserLocale();
  const showProgress = props.showProgress ?? true;
  const variant = props.variant ?? "default";
  const filename = props.extension
    ? `${props.name}.${props.extension}`
    : props.name;
  const webLabels = getDownloadLabels(locale, props.labels);
  let labels: DownloadLabels = webLabels;
  if (canSaveToDevice) {
    // This app saves the file to the phone; Share opens the share panel.
    // Accessible names start with the visible word and name the file.
    labels = {
      ...webLabels,
      download: t(locale, "media.download"),
      downloadFile: t(locale, "saveToDevice.downloadNamed", { name: filename }),
    };
  } else if (isCapacitor) {
    // The phone apps hand the file to the system share panel. The accessible
    // name starts with the visible "Save or share" and names the file.
    labels = {
      ...webLabels,
      download: t(locale, "media.saveOrShare"),
      downloadFile: t(locale, "media.saveOrShareNamed", { name: filename }),
    };
  }
  const normalizedPercentage = Number.isFinite(percentage)
    ? Math.min(Math.max(percentage, 0), 100)
    : null;

  const [isCompleted, dispatchCompletion] = useReducer(
    completionReducer,
    false
  );
  const completionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  // Progress and "Download complete" describe downloads only, not shares.
  const [lastAction, setLastAction] = useState<"download" | "share">(
    "download"
  );
  const isDownloading = isInProgress && lastAction === "download";

  function startDownload() {
    if (isInProgress) {
      return;
    }
    dispatchCompletion("hide");
    setLastAction("download");
    void download(props.href, filename);
  }

  function startShare() {
    if (isInProgress) {
      return;
    }
    dispatchCompletion("hide");
    setLastAction("share");
    void share(props.href, filename);
  }

  useEffect(() => {
    if (normalizedPercentage === 100 && showProgress) {
      dispatchCompletion("show");
      if (completionTimeoutRef.current) {
        clearTimeout(completionTimeoutRef.current);
      }
      completionTimeoutRef.current = setTimeout(() => {
        dispatchCompletion("hide");
        completionTimeoutRef.current = null;
      }, 1500);
    }
  }, [normalizedPercentage, showProgress]);

  useEffect(() => {
    return () => {
      if (completionTimeoutRef.current) {
        clearTimeout(completionTimeoutRef.current);
      }
    };
  }, []);

  return (
    <div
      className={`${
        canSaveToDevice
          ? "tw-inline-flex tw-flex-wrap tw-items-center tw-gap-x-3 tw-gap-y-1"
          : "tw-inline-block"
      } ${props.className ?? ""}`}
    >
      <DownloadContent
        alwaysShowText={props.alwaysShowText}
        isCompleted={isCompleted && lastAction === "download"}
        isInProgress={isDownloading}
        labels={labels}
        normalizedPercentage={normalizedPercentage}
        onCancel={cancel}
        onDismissComplete={() => dispatchCompletion("hide")}
        onStartDownload={startDownload}
        showProgress={showProgress}
        variant={variant}
      />
      {canSaveToDevice && (
        <ShareButton
          label={t(locale, "saveToDevice.share")}
          name={t(locale, "saveToDevice.shareNamed", { name: filename })}
          alwaysShowText={props.alwaysShowText}
          variant={variant}
          isBusy={isInProgress}
          onShare={startShare}
        />
      )}
    </div>
  );
}
