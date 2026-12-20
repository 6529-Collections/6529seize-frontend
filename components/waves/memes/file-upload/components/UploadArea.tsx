import { formatInteger } from "@/i18n/format";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-art-submission";
import React from "react";
import { motion } from "framer-motion";
import type { UploadAreaProps } from "../reducers/types";
import ErrorMessage from "./ErrorMessage";
import FileTypeIndicator from "./FileTypeIndicator";
import { SUBMISSION_UI_FORMAT_GROUPS } from "@/constants/submission-media.constants";
import { FILE_SIZE_LIMIT } from "../utils/constants";

/**
 * Upload Area Component
 *
 * Displays the main upload area where users can drag and drop or click to select files.
 * Shows format indicators, drag hints, and error messages.
 *
 * @param props Component props
 * @returns JSX Element
 */
const UploadArea: React.FC<UploadAreaProps> = ({
  visualState,
  error,
  hasRecoveryOption,
  onRetry,
}) => {
  const locale = useBrowserLocale();
  return (
    <div className="tw-absolute tw-inset-0 tw-flex tw-flex-col tw-items-center tw-justify-center tw-p-6 tw-pb-24 sm:tw-pb-6">
      {/* Subtle animated dashed border around entire area */}
      <div className="tw-absolute tw-inset-[10px] tw-rounded-lg tw-border-2 tw-border-dashed tw-border-iron-700 tw-transition-all tw-duration-300 group-hover:tw-border-primary-500/30" />
      <div className="tw-absolute tw-inset-[10px] tw-animate-pulse tw-rounded-lg tw-border tw-border-dashed tw-border-iron-600/20 tw-transition-all tw-duration-300 group-hover:tw-border-iron-500/30" />

      {/* Pattern background suggesting droppable area */}
      <div className="tw-pointer-events-none tw-absolute tw-inset-0 tw-opacity-5">
        <div className="tw-grid tw-h-full tw-grid-cols-8">
          {Array(32)
            .fill(0)
            .map((_, i) => (
              <div
                key={i}
                className="tw-border-[0.5px] tw-border-iron-400/40"
              />
            ))}
        </div>
      </div>

      <div className="tw-relative tw-z-10 tw-flex tw-min-h-0 tw-flex-col tw-items-center tw-justify-center tw-py-3">
        {/* Abstract art-themed upload indicator */}
        <div className="tw-relative tw-mb-2">
          <div className="tw-relative tw-h-32 tw-w-32">
            <div className="tw-absolute tw-inset-0 tw-animate-pulse tw-rounded-full tw-bg-gradient-to-tr tw-from-primary-500/20 tw-to-transparent" />
            <div
              className="tw-absolute tw-inset-0 tw-animate-spin tw-rounded-full tw-border-2 tw-border-dashed tw-border-iron-700"
              style={{ animationDuration: "10s" }}
            />
            <div className="tw-absolute tw-inset-4 tw-rounded-full tw-border tw-border-iron-600" />
            <div className="tw-absolute tw-inset-0 tw-flex tw-items-center tw-justify-center">
              <span className="tw-text-sm tw-font-medium tw-text-iron-400 tw-transition-colors tw-duration-300 group-hover:tw-text-primary-300">
                {t(locale, "waves.artSubmission.upload.selectArt")}
              </span>
            </div>
          </div>
        </div>

        {/* Drag and drop text hint */}
        <div className="tw-flex tw-items-center tw-justify-center tw-transition-all tw-duration-300">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="currentColor"
            className="tw-mr-1.5 tw-h-4 tw-w-4 tw-text-iron-500 tw-transition-colors tw-duration-300 group-hover:tw-text-primary-400"
            aria-hidden="true"
          >
            <path
              fillRule="evenodd"
              d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12zm13.36-1.814a.75.75 0 10-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 00-1.06 1.06l2.25 2.25a.75.75 0 001.14-.094l3.75-5.25z"
              clipRule="evenodd"
            />
          </svg>
          <span className="tw-text-xs tw-text-iron-500 tw-transition-colors tw-duration-300 group-hover:tw-text-iron-300">
            {t(locale, "waves.artSubmission.upload.dragDrop")}
          </span>
        </div>
      </div>

      {/* Error and file type indicators */}
      <div className="tw-absolute tw-bottom-5 tw-left-4 tw-right-4 tw-z-10 tw-flex tw-flex-col tw-items-center tw-gap-3 sm:tw-bottom-6">
        {error && (
          <ErrorMessage
            error={error}
            showRetry={hasRecoveryOption}
            onRetry={onRetry}
          />
        )}
        <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-center tw-gap-3 sm:tw-gap-4">
          {SUBMISSION_UI_FORMAT_GROUPS.map((formatGroup) => (
            <FileTypeIndicator
              key={formatGroup.kind}
              kind={formatGroup.kind}
              label={
                formatGroup.kind === "video"
                  ? t(locale, "waves.artSubmission.upload.videoFormat")
                  : formatGroup.label
              }
            />
          ))}
          <span className="tw-whitespace-nowrap tw-text-xs tw-font-medium tw-text-iron-400">
            {t(locale, "waves.artSubmission.upload.maxSize", {
              limit: t(locale, "linkPreview.file.size.value", {
                value: formatInteger(locale, FILE_SIZE_LIMIT / 1_000_000),
                unit: t(locale, "linkPreview.file.size.unit.MB"),
              }),
            })}
          </span>
        </div>
      </div>

      {/* Processing indicator */}
      {visualState === "processing" && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="tw-absolute tw-inset-0 tw-flex tw-items-center tw-justify-center tw-bg-iron-950/70"
          aria-live="polite"
        >
          <div className="tw-flex tw-flex-col tw-items-center tw-gap-3">
            <div className="tw-h-12 tw-w-12 tw-animate-spin tw-rounded-full tw-border-b-2 tw-border-t-2 tw-border-primary-500" />
            <span className="tw-font-medium tw-text-iron-300">
              {t(locale, "waves.artSubmission.upload.processing")}
            </span>
            <span className="tw-text-xs tw-text-iron-400">
              {t(locale, "waves.artSubmission.upload.largeFilesMayTakeLonger")}
            </span>
          </div>
        </motion.div>
      )}
    </div>
  );
};

export default UploadArea;
