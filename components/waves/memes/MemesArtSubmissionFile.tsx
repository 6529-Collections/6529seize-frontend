"use client";

import "@/i18n/namespaces/wave-stream-controls";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-art-submission";
import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { motion } from "framer-motion";
import { AuthContext } from "@/components/auth/Auth";
import { TabToggle } from "@/components/common/TabToggle";
import SandboxedExternalIframe from "@/components/common/SandboxedExternalIframe";
import { ProposalCardPreview } from "./submission/components/ProposalCardPreview";
import Button from "@/components/utils/button/Button";
import type { CommonSelectItem } from "@/components/utils/select/CommonSelect";
import CommonTabs from "@/components/utils/select/tabs/CommonTabs";

import FilePreview from "./file-upload/components/FilePreview";
import UploadArea from "./file-upload/components/UploadArea";
import BrowserWarning from "./file-upload/components/BrowserWarning";
import GifAnimatedPreviewNotice from "./file-upload/components/GifAnimatedPreviewNotice";

import useFileUploader from "./file-upload/hooks/useFileUploader";
import useDragAndDrop from "./file-upload/hooks/useDragAndDrop";
import useAccessibility from "./file-upload/hooks/useAccessibility";

import type { MemesArtSubmissionFileProps } from "./file-upload/reducers/types";
import { isBrowserSupported } from "./file-upload/utils/browserDetection";
import { SUBMISSION_FILE_INPUT_ACCEPT } from "@/constants/submission-media.constants";
import {
  ALLOWED_INTERACTIVE_MEDIA_MIME_TYPES,
  DEFAULT_INTERACTIVE_MEDIA_MIME_TYPE,
  INTERACTIVE_MEDIA_PROVIDERS,
  type InteractiveMediaProvider,
} from "./submission/constants/media";

const renderPreviewMessage = (primary: string, secondary: string) => (
  <div className="tw-flex tw-h-full tw-w-full tw-flex-col tw-items-center tw-justify-center tw-p-6 tw-text-center">
    <span className="tw-mb-2 tw-text-sm tw-font-medium tw-tracking-wide tw-text-iron-300">
      {primary}
    </span>
    <span className="tw-text-xs tw-font-medium tw-tracking-wide tw-text-iron-500">
      {secondary}
    </span>
  </div>
);

/**
 * Memes Art Submission File Component
 *
 * Handles uploading, previewing, and validating artwork files for meme submissions.
 * Supports images (PNG, JPG) and videos with browser compatibility detection.
 *
 * This version uses Blob URLs (createObjectURL) to preview any newly selected file,
 * which satisfies a CSP requiring 'blob:' rather than 'data:' for media.
 */
const MemesArtSubmissionFile: React.FC<MemesArtSubmissionFileProps> = ({
  proposalFrame,
  artworkTitle,
  artworkUploaded,
  artworkUrl,
  uploadError,
  missingMediaError,
  artworkMimeType,
  setArtworkUploaded,
  handleFileSelect,
  mediaSource,
  setMediaSource,
  externalHash,
  externalProvider,
  externalConstructedUrl,
  externalPreviewUrl,
  externalMimeType,
  externalError,
  externalValidationStatus,
  isExternalMediaValid,
  onExternalHashChange,
  onExternalProviderChange,
  onExternalMimeTypeChange,
  onClearExternalMedia,
}) => {
  const locale = useBrowserLocale();
  const { setToast } = useContext(AuthContext);

  // Check for browser support
  const [browserSupport, setBrowserSupport] = useState<{
    supported: boolean;
    reason?: string | undefined;
  }>({ supported: true });

  // Reduced-motion preference
  const prefersReducedMotion =
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false;

  // File uploader hook (manages local state, objectUrl, etc.)
  const {
    state,
    processFile,
    handleRetry,
    handleRemoveFile,
    resetState,
    dispatch,
  } = useFileUploader({
    onFileSelect: handleFileSelect,
    setUploaded: setArtworkUploaded,
    showToast: setToast,
  });

  // For drag & drop highlighting
  const setVisualState = useCallback(
    (newState: "idle" | "dragging") => {
      dispatch({ type: "SET_VISUAL_STATE", payload: newState });
    },
    [dispatch]
  );

  // Refs, event handlers
  const fileInputRef = useRef<HTMLInputElement>(null);
  const handleAreaClick = useCallback(() => {
    if (mediaSource !== "upload") {
      return;
    }
    fileInputRef.current?.click();
  }, [mediaSource]);

  const {
    dropAreaRef,
    handleDragEnter,
    handleDragOver,
    handleDragLeave,
    handleDrop,
  } = useDragAndDrop({
    enabled: mediaSource === "upload" && !artworkUploaded,
    onFileDrop: processFile,
    setVisualState,
  });

  const { handleKeyDown } = useAccessibility({
    isActive: mediaSource === "upload" && !artworkUploaded,
    onAreaClick: handleAreaClick,
    prefersReducedMotion,
  });

  const handleFileInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        if (mediaSource === "upload") {
          processFile(file);
        }
        e.target.value = "";
      }
    },
    [processFile, mediaSource]
  );

  const tabOptions = [
    {
      key: "upload",
      label: t(locale, "mappingTools.uploadFile"),
      panelId: "memes-art-submission-upload-panel",
    },
    {
      key: "url",
      label: t(locale, "waveStreamControls.remaining.interactiveHtml"),
      panelId: "memes-art-submission-interactive-panel",
    },
  ] as const;

  const handleTabSelect = useCallback(
    (key: string) => {
      if (key === "upload") {
        setMediaSource("upload");
        return;
      }

      if (key === "url") {
        onExternalMimeTypeChange(DEFAULT_INTERACTIVE_MEDIA_MIME_TYPE);
        setMediaSource("url");
      }
    },
    [setMediaSource, onExternalMimeTypeChange]
  );

  const providerOptions = useMemo<
    readonly CommonSelectItem<InteractiveMediaProvider>[]
  >(
    () =>
      INTERACTIVE_MEDIA_PROVIDERS.map((provider) => ({
        key: provider.key,
        label: provider.label,
        value: provider.key,
      })),
    []
  );

  const handleProviderSelect = useCallback(
    (provider: InteractiveMediaProvider) => {
      if (provider === externalProvider) {
        return;
      }

      onExternalProviderChange(provider);
    },
    [externalProvider, onExternalProviderChange]
  );

  // Check browser compatibility on mount
  useEffect(() => {
    const support = isBrowserSupported(locale);
    setBrowserSupport(support);
    if (!support.supported && support.reason) {
      setToast({ type: "warning", message: support.reason });
    }
  }, [locale, setToast]);

  // Destructure from our uploader state
  const {
    visualState,
    error,
    currentFile,
    objectUrl, // may or may not be used
    videoCompatibility,
    isCheckingCompatibility,
  } = state;
  const displayUploadError =
    uploadError ??
    error ??
    (visualState === "processing" ? null : missingMediaError) ??
    null;
  const displayExternalError = externalError ?? missingMediaError ?? null;
  const uploadVisualState = displayUploadError ? "invalid" : visualState;

  useEffect(() => {
    if (uploadError) {
      resetState();
    }
  }, [resetState, uploadError]);

  /**
   * The final URL we actually pass to <FilePreview>.
   * If there's a new file, we create a blob URL. Otherwise we use
   * the existing objectUrl from state or the server-provided artworkUrl.
   */
  const [previewUrl, setPreviewUrl] = useState<string>(artworkUrl);

  useEffect(() => {
    // If we have a newly selected file, create a blob: URL from it:
    if (currentFile) {
      const blobUrl = URL.createObjectURL(currentFile);
      setPreviewUrl(blobUrl);

      // Cleanup the new blob: URL on unmount or when file changes
      return () => {
        URL.revokeObjectURL(blobUrl);
      };
    }
    // Otherwise fallback to:
    // - existing objectUrl (if your useFileUploader logic set it)
    // - or the original "artworkUrl" prop from the server
    setPreviewUrl(objectUrl ?? artworkUrl);
    return;
  }, [currentFile, objectUrl, artworkUrl]);

  const showUploadUi = mediaSource === "upload";

  const previewFallback = useMemo(() => {
    if (externalValidationStatus === "pending") {
      return renderPreviewMessage(
        t(locale, "waveStreamControls.remaining.validatingPreview"),
        t(locale, "waveStreamControls.remaining.verifyingGateway")
      );
    }

    if (externalValidationStatus === "invalid" && externalError) {
      return renderPreviewMessage(
        externalError,
        t(locale, "waveStreamControls.remaining.approvedOnly")
      );
    }

    return renderPreviewMessage(
      t(locale, "waveStreamControls.remaining.provideHash"),
      t(locale, "waveStreamControls.remaining.sandboxed")
    );
  }, [externalValidationStatus, externalError, locale]);

  const mediaTypeLabel = useMemo(() => {
    const match = ALLOWED_INTERACTIVE_MEDIA_MIME_TYPES.find(
      (type) => type.value === externalMimeType
    );
    if (!match) return externalMimeType;
    const label = t(locale, match.labelKey);
    return match.format ? `${label} (${match.format})` : label;
  }, [externalMimeType, locale]);

  return (
    <div className="tw-flex tw-min-h-0 tw-flex-col lg:tw-h-full">
      <div className="tw-mb-4 tw-flex-shrink-0 tw-border-0 tw-border-b tw-border-solid tw-border-iron-800/60">
        <TabToggle
          options={tabOptions}
          activeKey={mediaSource}
          onSelect={handleTabSelect}
        />
      </div>
      <div
        className={`tw-min-h-0 lg:tw-flex-1 lg:tw-overflow-hidden ${
          showUploadUi
            ? ""
            : "tw-pb-4 desktop-hover:hover:tw-scrollbar-thumb-iron-300 lg:tw-overflow-y-auto lg:tw-scrollbar-thin lg:tw-scrollbar-track-iron-800 lg:tw-scrollbar-thumb-iron-500"
        }`}
      >
        {showUploadUi ? (
          <motion.div
            id="memes-art-submission-upload-panel"
            ref={dropAreaRef}
            {...(!artworkUploaded && !prefersReducedMotion
              ? { whileHover: { scale: 1.002 } }
              : {})}
            className={`tw-group tw-relative tw-w-full tw-overflow-hidden tw-rounded-xl tw-bg-gradient-to-br tw-from-iron-900 tw-to-iron-950 lg:tw-h-full lg:tw-min-h-0 ${
              displayUploadError
                ? "tw-min-h-96"
                : "tw-min-h-[280px] sm:tw-min-h-[340px]"
            } ${
              visualState === "dragging"
                ? "tw-border-2 tw-border-primary-500/60"
                : ""
            } ${uploadVisualState === "invalid" ? "tw-border-2 tw-border-red/60" : ""} ${
              visualState === "idle" && !artworkUploaded
                ? "hover:tw-border hover:tw-border-iron-700/80"
                : ""
            } tw-transition-all tw-duration-300 ${artworkUploaded ? "" : "tw-cursor-pointer"} `}
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={!artworkUploaded ? handleAreaClick : undefined}
            role={artworkUploaded ? undefined : "button"}
            tabIndex={artworkUploaded ? -1 : 0}
            aria-label={t(
              locale,
              "waves.artSubmission.artworkUpload.uploadArtworkLabel"
            )}
            onKeyDown={handleKeyDown}
            aria-describedby={
              displayUploadError ? "file-upload-error" : undefined
            }
            aria-invalid={Boolean(displayUploadError)}
            data-testid="artwork-upload-area"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept={SUBMISSION_FILE_INPUT_ACCEPT}
              className="tw-hidden"
              onChange={handleFileInputChange}
              data-testid="artwork-file-input"
            />

            {!browserSupport.supported && browserSupport.reason && (
              <BrowserWarning reason={browserSupport.reason} />
            )}

            {!artworkUploaded ? (
              <UploadArea
                visualState={uploadVisualState}
                error={displayUploadError}
                hasRecoveryOption={
                  uploadError || missingMediaError
                    ? false
                    : state.hasRecoveryOption
                }
                onRetry={handleRetry}
              />
            ) : (
              <FilePreview
                proposalFrame={proposalFrame}
                artworkTitle={artworkTitle}
                url={previewUrl}
                file={currentFile}
                mimeType={artworkMimeType}
                onRemove={handleRemoveFile}
                videoCompatibility={videoCompatibility}
                isCheckingCompatibility={isCheckingCompatibility}
              />
            )}
          </motion.div>
        ) : (
          <div
            id="memes-art-submission-interactive-panel"
            className={`tw-flex tw-min-h-[280px] tw-flex-col tw-gap-6 tw-p-4 sm:tw-min-h-[340px] lg:tw-min-h-full`}
          >
            <div className="tw-flex tw-flex-col tw-gap-2">
              <span className="tw-text-sm tw-font-medium tw-text-iron-200">
                {t(locale, "waves.artSubmission.hostingNetwork.label")}
              </span>
              <div className="tw-w-fit tw-max-w-full">
                <CommonTabs
                  variant="connected"
                  connectedSize="sm"
                  items={providerOptions}
                  activeItem={externalProvider}
                  filterLabel={t(
                    locale,
                    "waveArtSubmission.selectHostingNetwork"
                  )}
                  setSelected={handleProviderSelect}
                  size="sm"
                  fill={false}
                />
              </div>
            </div>

            <div className="tw-flex tw-flex-col tw-gap-2">
              <label
                htmlFor="memes-interactive-media-hash"
                className={`tw-text-sm tw-font-medium ${
                  displayExternalError ? "tw-text-red" : "tw-text-iron-200"
                }`}
              >
                {t(locale, "waves.artSubmission.hash.contentHashOrPathLabel")}
              </label>
              <input
                id="memes-interactive-media-hash"
                type="text"
                autoComplete="off"
                className={`tw-form-input tw-w-full tw-cursor-text tw-rounded-lg tw-border-0 tw-bg-iron-900 tw-px-3 tw-py-2.5 tw-text-base tw-font-normal tw-text-iron-100 tw-outline-none tw-ring-1 tw-transition-all tw-duration-500 tw-ease-in-out placeholder:tw-text-iron-500 focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 focus-visible:hover:tw-ring-primary-400 sm:tw-text-sm ${
                  displayExternalError
                    ? "tw-ring-red"
                    : "tw-ring-iron-700 desktop-hover:hover:tw-ring-iron-650"
                }`}
                placeholder="bafy.../index.html"
                value={externalHash}
                onChange={(event) => onExternalHashChange(event.target.value)}
                aria-required={true}
                aria-invalid={Boolean(displayExternalError)}
                aria-describedby={
                  displayExternalError
                    ? "interactive-media-hash-error"
                    : undefined
                }
              />
              {displayExternalError && (
                <p
                  id="interactive-media-hash-error"
                  className="tw-mb-0 tw-text-xs tw-font-medium tw-text-red"
                  role="alert"
                >
                  {displayExternalError}
                </p>
              )}
              {externalConstructedUrl && !externalError && (
                <p className="tw-text-xs tw-text-iron-400">
                  {t(locale, "waveStreamControls.remaining.resultingUrl")}{" "}
                  <span className="tw-text-iron-100">
                    {externalConstructedUrl}
                  </span>
                </p>
              )}
            </div>

            <div className="tw-flex tw-flex-col tw-gap-y-4">
              <div className="tw-flex tw-flex-col tw-gap-2">
                <span className="tw-text-sm tw-font-medium tw-text-iron-200">
                  {t(locale, "waves.artSubmission.mediaType.label")}
                </span>
                <div className="tw-flex tw-w-full tw-items-center tw-justify-between tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-700 tw-py-2 tw-text-sm tw-text-iron-200">
                  <span>{mediaTypeLabel}</span>
                  <span className="tw-text-xs tw-font-medium tw-text-iron-500">
                    {t(locale, "waveArtSubmission.interactiveHtmlFixed")}
                  </span>
                </div>
              </div>

              <div className="tw-flex tw-items-center">
                <Button
                  type="button"
                  onClick={onClearExternalMedia}
                  disabled={!externalHash}
                  variant="tertiary"
                  size="xs"
                >
                  {t(locale, "waves.artSubmission.hash.actionClearHash")}
                </Button>
              </div>

              <div className="tw-flex tw-min-h-[260px] tw-flex-1 tw-flex-col tw-overflow-hidden tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-950 sm:tw-min-h-[320px] lg:tw-min-h-[360px]">
                {isExternalMediaValid && proposalFrame && (
                  <ProposalCardPreview
                    mediaUrl={externalPreviewUrl}
                    mimeType={externalMimeType}
                    title={artworkTitle ?? ""}
                    layout={proposalFrame}
                  />
                )}
                {isExternalMediaValid && !proposalFrame && (
                  <SandboxedExternalIframe
                    key={externalPreviewUrl}
                    src={externalPreviewUrl}
                    title={t(
                      locale,
                      "waves.artSubmission.preview.interactiveTitle"
                    )}
                    className="tw-absolute tw-inset-0 tw-bg-transparent"
                    containerClassName="tw-flex-1 tw-flex tw-flex-col"
                    showFullscreenControl
                    fallback={renderPreviewMessage(
                      t(
                        locale,
                        "waveStreamControls.remaining.unavailablePreview"
                      ),
                      t(locale, "waveStreamControls.remaining.approvedOnly")
                    )}
                  />
                )}
                {!isExternalMediaValid && (
                  <div className="tw-flex tw-h-full tw-flex-1 tw-items-center tw-justify-center">
                    {previewFallback}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
      {showUploadUi && <GifAnimatedPreviewNotice file={currentFile} />}
    </div>
  );
};

export default React.memo(MemesArtSubmissionFile);
