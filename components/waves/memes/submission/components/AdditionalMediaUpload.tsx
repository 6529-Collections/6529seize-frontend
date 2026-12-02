"use client";

import { PlusIcon } from "@heroicons/react/24/outline";
import Image from "next/image";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import {
  getContentType,
  getContentTypeFromExtension,
} from "@/services/uploads/mediaUploadMimeType";
import type { ChangeEvent, FC, RefObject } from "react";
import { memo, useCallback, useEffect, useMemo, useRef } from "react";
import SeizeVideoPlayer from "@/components/drops/view/item/content/media/SeizeVideoPlayer";
import { TraitWrapper } from "../../traits/TraitWrapper";
import { MediaUploadItem, useMediaUpload } from "../hooks/useMediaUpload";
import FormSection from "../ui/FormSection";
import MetadataLengthHint from "../ui/MetadataLengthHint";
import ValidationError from "../ui/ValidationError";
import type { MetadataValueLengthStatus } from "../utils/submissionMetadata";

interface AdditionalMediaUploadProps {
  readonly restoreUploads?: boolean | undefined;
  readonly supportingMedia: string[];
  readonly artworkCommentary: string;
  readonly aboutArtist: string;
  readonly previewImage: string;
  readonly promoVideo: string;
  readonly requiresPreviewImage: boolean;
  readonly requiresPromoVideoOption: boolean;
  readonly previewRequiredMediaType: string | null;
  readonly onSupportingMediaChange: (media: string[]) => void;
  readonly onPreviewImageChange: (url: string) => void;
  readonly onPromoVideoChange: (url: string) => void;
  readonly onArtworkCommentaryChange: (commentary: string) => void;
  readonly onAboutArtistChange: (aboutArtist: string) => void;
  readonly artworkCommentaryLengthStatus?:
    | MetadataValueLengthStatus
    | undefined;
  readonly aboutArtistLengthStatus?: MetadataValueLengthStatus | undefined;
  readonly additionalMediaLengthStatus?: MetadataValueLengthStatus | undefined;
  readonly errors?: {
    supportingMedia?: string;
    previewImage?: string;
    artworkCommentary?: string;
    aboutArtist?: string;
  };
}

const MAX_FILES = 4;

const AdditionalMediaUpload: FC<AdditionalMediaUploadProps> = ({
  restoreUploads,
  supportingMedia,
  artworkCommentary,
  aboutArtist,
  previewImage,
  promoVideo,
  requiresPreviewImage,
  requiresPromoVideoOption,
  previewRequiredMediaType,
  onSupportingMediaChange,
  onPreviewImageChange,
  onPromoVideoChange,
  onArtworkCommentaryChange,
  onAboutArtistChange,
  artworkCommentaryLengthStatus,
  aboutArtistLengthStatus,
  additionalMediaLengthStatus,
  errors,
}) => {
  const locale = useBrowserLocale();
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const previewInputRef = useRef<HTMLInputElement>(null);
  const promoVideoInputRef = useRef<HTMLInputElement>(null);

  const mediaUpload = useMediaUpload(
    MAX_FILES,
    restoreUploads ? supportingMedia : []
  );
  const previewUpload = useMediaUpload(
    1,
    restoreUploads && previewImage ? [previewImage] : []
  );
  const promoVideoUpload = useMediaUpload(
    1,
    restoreUploads && promoVideo ? [promoVideo] : []
  );

  const prevMediaUrlsRef = useRef(
    restoreUploads ? supportingMedia.join(",") : ""
  );
  const prevPreviewUrlRef = useRef(restoreUploads ? previewImage : "");
  const prevPromoVideoUrlRef = useRef(restoreUploads ? promoVideo : "");

  const mediaServerUrls = useMemo(
    () => mediaUpload.getServerUrls(),
    [mediaUpload.items]
  );

  const previewServerUrl = useMemo(() => {
    const urls = previewUpload.getServerUrls();
    return urls[0] || "";
  }, [previewUpload.items]);

  const promoVideoServerUrl = useMemo(() => {
    const urls = promoVideoUpload.getServerUrls();
    return urls[0] || "";
  }, [promoVideoUpload.items]);

  useEffect(() => {
    const urlsKey = mediaServerUrls.join(",");
    if (urlsKey !== prevMediaUrlsRef.current) {
      prevMediaUrlsRef.current = urlsKey;
      onSupportingMediaChange(mediaServerUrls);
    }
  }, [mediaServerUrls, onSupportingMediaChange]);

  useEffect(() => {
    if (previewServerUrl !== prevPreviewUrlRef.current) {
      prevPreviewUrlRef.current = previewServerUrl;
      onPreviewImageChange(previewServerUrl);
    }
  }, [previewServerUrl, onPreviewImageChange]);

  useEffect(() => {
    if (promoVideoServerUrl !== prevPromoVideoUrlRef.current) {
      prevPromoVideoUrlRef.current = promoVideoServerUrl;
      onPromoVideoChange(promoVideoServerUrl);
    }
  }, [promoVideoServerUrl, onPromoVideoChange]);

  const handleFileChange = useCallback(
    (upload: ReturnType<typeof useMediaUpload>) =>
      (e: ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files) return;
        upload.addFiles(Array.from(files));
        e.target.value = "";
      },
    []
  );

  const renderMediaItem = (
    item: MediaUploadItem,
    onRemove: (id: string) => void,
    videoOnly: boolean,
    labels: { readonly preview: string; readonly remove: string }
  ) => {
    const mediaType = item.file
      ? getContentType(item.file)
      : getContentTypeFromExtension(item.previewUrl.split(/[?#]/, 1)[0] ?? "");
    const isVideo = videoOnly || mediaType.startsWith("video/");
    const previewClassName = `tw-w-full tw-h-full tw-object-cover ${
      item.status === "uploading" ? "tw-opacity-50" : ""
    }`;

    return (
      <div
        key={item.id}
        className="tw-relative tw-aspect-square tw-overflow-hidden tw-rounded-lg tw-border tw-border-iron-800 tw-bg-iron-900"
      >
        {isVideo ? (
          <SeizeVideoPlayer
            src={item.previewUrl}
            aria-label={labels.preview}
            template="poster-gated"
            className={previewClassName}
            muted
            preload="metadata"
            layout="fill"
            showActions={false}
          />
        ) : (
          <Image
            src={item.previewUrl}
            alt={labels.preview}
            fill
            unoptimized
            sizes="100vw"
            className={previewClassName}
          />
        )}

        {item.status === "uploading" && (
          <div className="tw-absolute tw-inset-0 tw-flex tw-items-center tw-justify-center tw-bg-iron-900/60">
            <div className="tw-flex tw-flex-col tw-items-center tw-gap-1">
              <div className="tw-h-12 tw-w-12 tw-animate-spin tw-rounded-full tw-border-2 tw-border-primary-400 tw-border-t-transparent" />
              <span className="tw-text-xs tw-text-iron-300">
                {item.progress}%
              </span>
            </div>
          </div>
        )}

        {item.status === "error" && (
          <div className="tw-absolute tw-inset-0 tw-flex tw-items-center tw-justify-center tw-bg-red/20">
            <span className="tw-px-2 tw-text-center tw-text-xs tw-text-red">
              {item.error || "Upload failed"}
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={() => onRemove(item.id)}
          className="tw-absolute tw-right-1.5 tw-top-1.5 tw-z-10 tw-flex tw-size-6 tw-cursor-pointer tw-items-center tw-justify-center tw-rounded-full tw-border-0 tw-bg-iron-800 tw-text-iron-300 tw-transition-all tw-duration-300 desktop-hover:hover:tw-bg-iron-700 desktop-hover:hover:tw-text-red"
          aria-label={labels.remove}
        >
          <svg
            className="tw-size-3.5 tw-flex-shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            xmlns="http://www.w3.org/2000/svg"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>

        {item.status === "done" && (
          <div className="tw-absolute tw-bottom-1.5 tw-left-1.5 tw-flex tw-size-5 tw-items-center tw-justify-center tw-rounded-full tw-bg-green/90">
            <svg
              className="tw-size-3 tw-flex-shrink-0 tw-text-white"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              xmlns="http://www.w3.org/2000/svg"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 13l4 4L19 7" />
            </svg>
          </div>
        )}
      </div>
    );
  };

  const renderMediaSection = (
    title: string,
    upload: ReturnType<typeof useMediaUpload>,
    inputRef: RefObject<HTMLInputElement | null>,
    maxItems: number,
    error?: string,
    acceptTypes: string = "image/*,video/*",
    description?: string
  ) => (
    <div className="tw-flex tw-flex-col tw-gap-y-2">
      <div className="tw-flex tw-items-center tw-justify-between">
        <span className="tw-text-sm tw-font-medium tw-text-iron-200">
          {title}
        </span>
        <button
          type="button"
          disabled={upload.items.length >= maxItems || upload.isUploading}
          onClick={() => inputRef.current?.click()}
          className="tw-flex tw-w-max tw-cursor-pointer tw-items-center tw-gap-x-1 tw-border-0 tw-bg-transparent tw-text-[13px] tw-font-semibold tw-text-primary-400 tw-transition tw-duration-300 tw-ease-out disabled:tw-cursor-not-allowed disabled:tw-opacity-50 desktop-hover:hover:tw-text-primary-400"
          aria-label={t(locale, "memes.submission.media.addSection", {
            section: title,
          })}
        >
          <PlusIcon className="tw-h-4 tw-w-4 tw-flex-shrink-0" />
          {maxItems === 1
            ? t(locale, "memes.submission.media.add")
            : t(locale, "memes.submission.media.addLimit", { max: maxItems })}
        </button>
        <input
          type="file"
          ref={inputRef}
          className="tw-hidden"
          accept={acceptTypes}
          multiple={maxItems > 1}
          onChange={handleFileChange(upload)}
        />
      </div>

      {description && (
        <p className="tw-mb-0 tw-whitespace-pre-line tw-text-xs tw-text-amber-400">
          {description}
        </p>
      )}

      {upload.items.length > 0 && (
        <div className="tw-grid tw-grid-cols-4 tw-gap-4">
          {upload.items.map((item, index) => {
            const itemParams = { section: title, number: index + 1 };
            const labels = restoreUploads
              ? {
                  preview: t(
                    locale,
                    "memes.submission.media.previewItem",
                    itemParams
                  ),
                  remove: t(
                    locale,
                    "memes.submission.media.removeItem",
                    itemParams
                  ),
                }
              : {
                  preview: t(locale, "memes.submission.media.preview"),
                  remove: t(locale, "memes.submission.media.remove"),
                };
            return renderMediaItem(
              item,
              upload.removeItem,
              acceptTypes === "video/*",
              labels
            );
          })}
        </div>
      )}

      <ValidationError error={error} />
    </div>
  );

  return (
    <FormSection title="Supplemental Media & Commentary">
      <div className="tw-flex tw-flex-col tw-gap-y-6">
        {requiresPreviewImage && (
          <div className="tw-flex tw-flex-col tw-gap-y-2">
            {renderMediaSection(
              t(locale, "memes.submission.media.previewTitle"),
              previewUpload,
              previewInputRef,
              1,
              errors?.previewImage,
              "image/*",
              `${previewRequiredMediaType} submissions require a preview image or GIF. This will be displayed as the thumbnail for your artwork.`
            )}
          </div>
        )}
        {requiresPromoVideoOption && (
          <div className="tw-flex tw-flex-col tw-gap-y-2">
            {renderMediaSection(
              t(locale, "memes.submission.media.promoVideoTitle"),
              promoVideoUpload,
              promoVideoInputRef,
              1,
              undefined,
              "video/*",
              `For ${previewRequiredMediaType} submissions, we recommend providing a promo video for social media sharing. If no promo video is provided, the preview image will be used instead.`
            )}
          </div>
        )}

        <div className="tw-flex tw-flex-col tw-gap-y-2">
          {renderMediaSection(
            t(locale, "memes.submission.media.supportingTitle"),
            mediaUpload,
            mediaInputRef,
            MAX_FILES,
            errors?.supportingMedia,
            "image/*,video/*"
          )}
          <MetadataLengthHint status={additionalMediaLengthStatus} />
        </div>

        <div className="tw-flex tw-flex-col tw-gap-y-6">
          <div className="tw-flex tw-flex-col tw-gap-y-1">
            <TraitWrapper
              label="About the Artist"
              id="about-artist"
              error={errors?.aboutArtist}
              isFieldFilled={!!aboutArtist.trim()}
              showRequiredMarker={true}
              labelTone="muted"
              className="tw-pb-0"
            >
              <textarea
                placeholder="Tell us about yourself as an artist..."
                value={aboutArtist}
                onChange={(e) => onAboutArtistChange(e.target.value)}
                aria-required="true"
                className={`tw-form-textarea tw-min-h-[120px] tw-w-full tw-rounded-lg tw-border-0 tw-bg-iron-900 tw-py-3 tw-pl-4 tw-pr-11 tw-text-base tw-text-iron-100 tw-outline-none tw-ring-1 focus:tw-ring-primary-400 sm:tw-text-sm ${
                  errors?.aboutArtist ? "tw-ring-red" : "tw-ring-iron-700"
                }`}
              />
            </TraitWrapper>
            <MetadataLengthHint status={aboutArtistLengthStatus} />
          </div>

          <div className="tw-flex tw-flex-col tw-gap-y-1">
            <TraitWrapper
              label="Artwork Commentary"
              id="artwork-commentary"
              error={errors?.artworkCommentary}
              isFieldFilled={!!artworkCommentary.trim()}
              showRequiredMarker={true}
              labelTone="muted"
              className="tw-pb-0"
            >
              <textarea
                placeholder="Artwork commentary"
                value={artworkCommentary}
                onChange={(e) => onArtworkCommentaryChange(e.target.value)}
                aria-required="true"
                className={`tw-form-textarea tw-min-h-[120px] tw-w-full tw-rounded-lg tw-border-0 tw-bg-iron-900 tw-py-3 tw-pl-4 tw-pr-11 tw-text-base tw-text-iron-100 tw-outline-none tw-ring-1 focus:tw-ring-primary-400 sm:tw-text-sm ${
                  errors?.artworkCommentary ? "tw-ring-red" : "tw-ring-iron-700"
                }`}
              />
            </TraitWrapper>
            <MetadataLengthHint status={artworkCommentaryLengthStatus} />
          </div>
        </div>
      </div>
    </FormSection>
  );
};

export default memo(AdditionalMediaUpload);
