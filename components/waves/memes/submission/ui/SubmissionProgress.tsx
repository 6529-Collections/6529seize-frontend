import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatPercent } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-art-submission";
import { formatUploadSize } from "../../file-upload/utils/uploadSize";
import React from "react";

export type SubmissionPhase =
  | "idle"
  | "uploading"
  | "signing"
  | "processing"
  | "success"
  | "error";

interface SubmissionProgressProps {
  readonly phase: SubmissionPhase;
  readonly progress: number;
  readonly fileInfo?:
    | {
        name: string;
        size: number;
      }
    | null
    | undefined;
  readonly error?: string | undefined;
}

/**
 * Displays context-aware progress visualization for artwork submission
 * Follows a subtle, professional design that provides feedback without disruption
 */
const SubmissionProgress: React.FC<SubmissionProgressProps> = ({
  phase,
  progress,
  fileInfo,
  error,
}) => {
  const locale = useBrowserLocale();
  // Don't render anything in idle state
  if (phase === "idle") return null;

  // Get phase-specific status message
  const getMessage = (): string => {
    switch (phase) {
      case "uploading":
        if (fileInfo) {
          return t(locale, "waves.artSubmission.upload.fileProgress", {
            file: fileInfo.name,
            size: formatUploadSize(locale, fileInfo.size, "progress"),
          });
        }
        return t(locale, "waves.artSubmission.upload.artworkProgress");
      case "signing":
        return t(locale, "waves.artSubmission.upload.signing");
      case "processing":
        return t(locale, "waves.artSubmission.upload.submitting");
      case "success":
        return t(locale, "waves.artSubmission.upload.complete");
      case "error":
        return error !== undefined && error !== ""
          ? error
          : t(locale, "waves.artSubmission.upload.submissionFailed");
      default:
        return "";
    }
  };

  // Get phase-specific styling
  const getProgressBarColor = (): string => {
    switch (phase) {
      case "uploading":
        return "tw-bg-blue-500";
      case "signing":
        return "tw-bg-yellow-500";
      case "processing":
        return "tw-bg-purple-500";
      case "success":
        return "tw-bg-green-500";
      case "error":
        return "tw-bg-red-500";
      default:
        return "tw-bg-gray-500";
    }
  };

  // Calculate width based on progress and phase
  const getProgressWidth = (): string => {
    if (phase === "signing") return "75%";
    if (phase === "processing") return "90%";
    if (phase === "success") return "100%";
    if (phase === "error") return "100%";
    return `${Math.min(Math.max(progress, 0), 100)}%`;
  };

  return (
    <div
      className="tw-my-4 tw-w-full tw-transition-all tw-duration-300 tw-ease-in-out"
      data-testid="submission-progress"
    >
      <div className="tw-mb-1 tw-flex tw-items-center tw-justify-between tw-text-sm tw-text-gray-300">
        <span role="status" className="tw-min-w-0 tw-break-words">
          {getMessage()}
        </span>
        {phase === "uploading" && (
          <span className="tw-shrink-0 tw-text-xs tw-text-gray-400">
            {formatPercent(locale, progress / 100, 2)}
          </span>
        )}
      </div>

      <div className="tw-h-1 tw-w-full tw-overflow-hidden tw-rounded-full tw-bg-iron-800">
        <div
          className={`tw-h-full ${getProgressBarColor()} tw-transition-all tw-duration-300 tw-ease-in-out`}
          style={{ width: getProgressWidth() }}
        />
      </div>
    </div>
  );
};

export default React.memo(SubmissionProgress);
