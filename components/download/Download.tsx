"use client";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useCapacitor from "@/hooks/useCapacitor";
import useDownloader from "@/hooks/useDownloader";
import { formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import {
  faDownload,
  faXmarkCircle,
  faCheckCircle,
} from "@fortawesome/free-solid-svg-icons";
import { type MouseEvent, useEffect, useReducer, useRef } from "react";
import { ArrowDownTrayIcon } from "@heroicons/react/24/outline";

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
          className={`tw-flex tw-min-h-6 tw-cursor-pointer tw-items-center tw-gap-1.5 tw-border-0 tw-bg-transparent tw-text-xs tw-font-medium tw-transition-colors tw-duration-300 desktop-hover:hover:tw-text-iron-100 ${
            variant === "submission"
              ? "tw-text-iron-300/80 focus-visible:tw-text-iron-300 active:tw-text-iron-300"
              : "tw-text-iron-500"
          }`}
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
        className="tw-inline-flex tw-size-9 tw-flex-shrink-0 tw-cursor-pointer tw-items-center tw-justify-center tw-rounded-full tw-border-0 tw-bg-iron-900 tw-transition tw-duration-300 tw-ease-out desktop-hover:hover:tw-bg-iron-800"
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

export default function Download(props: Readonly<Props>) {
  const { percentage, download, cancel, isInProgress } = useDownloader();
  const { isCapacitor } = useCapacitor();
  const locale = useBrowserLocale();
  const showProgress = props.showProgress ?? true;
  const variant = props.variant ?? "default";
  const filename = props.extension
    ? `${props.name}.${props.extension}`
    : props.name;
  const webLabels = getDownloadLabels(locale, props.labels);
  // The phone apps hand the file to the system share panel. The accessible
  // name starts with the visible "Save or share" and names the file.
  const labels: DownloadLabels = isCapacitor
    ? {
        ...webLabels,
        download: t(locale, "media.saveOrShare"),
        downloadFile: t(locale, "media.saveOrShareNamed", { name: filename }),
      }
    : webLabels;
  const normalizedPercentage = Number.isFinite(percentage)
    ? Math.min(Math.max(percentage, 0), 100)
    : null;

  const [isCompleted, dispatchCompletion] = useReducer(
    completionReducer,
    false
  );
  const completionTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  function startDownload() {
    download(props.href, filename);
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
    <div className={`tw-inline-block ${props.className ?? ""}`}>
      <DownloadContent
        alwaysShowText={props.alwaysShowText}
        isCompleted={isCompleted}
        isInProgress={isInProgress}
        labels={labels}
        normalizedPercentage={normalizedPercentage}
        onCancel={cancel}
        onDismissComplete={() => dispatchCompletion("hide")}
        onStartDownload={startDownload}
        showProgress={showProgress}
        variant={variant}
      />
    </div>
  );
}
