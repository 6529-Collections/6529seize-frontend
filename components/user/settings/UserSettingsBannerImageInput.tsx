"use client";

import { useId } from "react";
import { t } from "@/i18n/messages";

import { FallbackImage } from "@/components/common/FallbackImage";
import { getLegacyGifPreviewUri } from "@/helpers/gif-preview.helpers";
import { ACCEPTED_FORMATS_DISPLAY } from "./imageValidation";
import { useImageUpload } from "./useImageUpload";

export default function UserSettingsBannerImageInput({
  imageToShow,
  setFile,
  compact = false,
}: {
  readonly compact?: boolean;
  readonly imageToShow: string | null;
  readonly setFile: (file: File) => void;
}) {
  const { error, locale, shake, dragging, onFileChange, dragHandlers } =
    useImageUpload(setFile);

  const formatsId = useId();
  const hintId = imageToShow ? undefined : formatsId;
  const restingSurfaceClass = compact
    ? "tw-border-white/[0.06] tw-bg-transparent"
    : "tw-border-iron-700 tw-bg-iron-900";

  return (
    <div
      {...dragHandlers}
      className="tw-group tw-flex tw-w-full tw-items-center tw-justify-center"
    >
      <label
        className={` ${
          dragging ? "tw-border-iron-600 tw-bg-iron-800" : restingSurfaceClass
        } tw-relative tw-flex ${compact ? "tw-min-h-28 tw-border tw-border-solid tw-py-3 tw-duration-200 desktop-hover:hover:tw-bg-white/[0.025]" : "tw-h-64 tw-border-2 tw-border-dashed tw-duration-300 hover:tw-bg-iron-800"} tw-w-full tw-cursor-pointer tw-flex-col tw-items-center tw-justify-center tw-rounded-lg tw-transition tw-ease-out focus-within:tw-ring-2 focus-within:tw-ring-primary-400/60 hover:tw-border-iron-600 motion-reduce:tw-transition-none ${
          shake ? "tw-animate-shake motion-reduce:tw-animate-none" : ""
        } `}
      >
        <div className="tw-flex tw-flex-col tw-items-center tw-justify-center tw-gap-3 tw-px-4">
          {imageToShow ? (
            <div
              className={`tw-relative ${compact ? "tw-h-24 tw-w-48" : "tw-size-40"}`}
            >
              <FallbackImage
                primarySrc={imageToShow}
                fallbackSrc={getLegacyGifPreviewUri(imageToShow)}
                alt={t(locale, "user.profileHeader.edit.coverPreview")}
                fill
                sizes="10rem"
                className="tw-rounded-sm tw-object-contain"
              />
            </div>
          ) : (
            <>
              <div
                className={`tw-flex tw-h-10 tw-w-10 tw-items-center tw-justify-center tw-rounded-lg ${compact ? "tw-bg-white/[0.04]" : "tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-transition tw-duration-300 tw-ease-out group-hover:tw-bg-iron-800"}`}
              >
                <div className="tw-flex tw-h-5 tw-w-5 tw-flex-shrink-0 tw-items-center tw-justify-center tw-text-iron-50">
                  <svg
                    aria-hidden="true"
                    focusable="false"
                    className="tw-h-6 tw-w-6 tw-flex-shrink-0 tw-text-iron-50"
                    viewBox="0 0 24 24"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      d="M4 16.2422C2.79401 15.435 2 14.0602 2 12.5C2 10.1564 3.79151 8.23129 6.07974 8.01937C6.54781 5.17213 9.02024 3 12 3C14.9798 3 17.4522 5.17213 17.9203 8.01937C20.2085 8.23129 22 10.1564 22 12.5C22 14.0602 21.206 15.435 20 16.2422M8 16L12 12M12 12L16 16M12 12V21"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
              </div>
              <div className="tw-flex tw-flex-col tw-items-center tw-justify-center">
                <p className="tw-mb-1 tw-text-sm tw-font-normal tw-text-iron-400">
                  <span className="tw-font-medium tw-text-white">
                    {t(locale, "user.profileHeader.edit.uploadCover")}
                  </span>{" "}
                  {t(locale, "user.profileHeader.edit.dragDrop")}
                </p>
                <p
                  id={formatsId}
                  className="tw-text-xs tw-font-normal tw-text-iron-400"
                >
                  {t(locale, "user.profileHeader.edit.coverFormats")}
                </p>
              </div>
            </>
          )}
          {error && (
            <p
              id="banner-upload-error"
              role="alert"
              lang={locale}
              className="tw-text-xs tw-font-medium tw-text-error"
            >
              {error}
            </p>
          )}
        </div>
        <input
          id="banner-upload-input"
          type="file"
          aria-label={t(locale, "user.profileHeader.edit.uploadCover")}
          className="tw-sr-only"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "banner-upload-error" : hintId}
          accept={ACCEPTED_FORMATS_DISPLAY}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
            const f = e.target.files?.[0];
            if (f) onFileChange(f);
            e.target.value = ""; // allow selecting same file again
          }}
        />
      </label>
    </div>
  );
}
