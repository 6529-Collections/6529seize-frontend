"use client";

import Button from "@/components/utils/button/Button";
import { getButtonClasses } from "@/components/utils/button/buttonStyles";
import DropActionTooltip from "@/components/waves/drops/DropActionTooltip";
import { MEMES_CONTRACT } from "@/constants/constants";
import type { DistributionPhoto } from "@/generated/models/DistributionPhoto";
import { formatAddress } from "@/helpers/Helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatNumber } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/emma";
import {
  ArrowPathIcon,
  ArrowTopRightOnSquareIcon,
  TrashIcon,
} from "@heroicons/react/24/outline";
import Image from "next/image";
import { type ChangeEvent, useEffect, useId, useRef, useState } from "react";
import { formatAssetCount } from "./ReviewDistributionPlanTableSubscription.utils";
import {
  ReviewDistributionPlanTableSubscriptionFooterLoadingRow,
  ReviewDistributionPlanTableSubscriptionFooterModal,
} from "./ReviewDistributionPlanTableSubscriptionFooterModal";

const imageTypes = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/gif",
  "image/webp",
]);
const bytesPerMegabyte = 1024 * 1024;
const maxPhotoBytes = 500 * bytesPerMegabyte;
const photoTileActionClasses = "tw-size-8 [@media(pointer:coarse)]:tw-size-11";

type GalleryPhoto = {
  key: string;
  link: string;
  name: string;
  source: string | File;
};
type PhotoSelection =
  | { kind: "add" }
  | { kind: "replaceAll" }
  | { kind: "replace"; key: string };

function getPhotoFileName(link: string): string {
  const segment = link.split(/[?#]/, 1)[0]?.split("/").pop();
  if (!segment) return link;
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function canSaveGallery(
  gallery: readonly GalleryPhoto[],
  photos: readonly DistributionPhoto[]
): boolean {
  return (
    gallery.length !== photos.length ||
    gallery.some(({ source }, index) => source !== photos[index]?.link)
  );
}

export function DistributionPhotosViewerModal({
  confirmedTokenId,
  initialUpload,
  show = true,
  onAfterLeave,
  photos,
  isLoading,
  error,
  isSaving,
  onSave,
  handleClose,
}: Readonly<{
  confirmedTokenId: string;
  initialUpload: boolean;
  show?: boolean;
  onAfterLeave?: () => void;
  photos: readonly DistributionPhoto[];
  isLoading: boolean;
  error: string | null;
  isSaving: boolean;
  onSave: (sources: readonly (string | File)[]) => Promise<string | null>;
  handleClose: () => void;
}>) {
  const locale = useBrowserLocale();
  const inputRef = useRef<HTMLInputElement>(null);
  const addPhotosRef = useRef<HTMLButtonElement>(null);
  const objectUrls = useRef(new Set<string>());
  const selection = useRef<PhotoSelection>({ kind: "add" });
  const pickerId = useId();
  const [edits, setEdits] = useState<GalleryPhoto[] | null>(null);
  const [expanded, setExpanded] = useState<GalleryPhoto | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const gallery =
    edits ??
    photos.map(({ id, link }) => ({
      key: "saved-" + id,
      link,
      name: getPhotoFileName(link),
      source: link,
    }));
  const canSave = canSaveGallery(gallery, photos);
  const addingFirstPhotos = initialUpload && photos.length === 0;
  const title = t(
    locale,
    addingFirstPhotos ? "emma.review.uploadPhotos" : "emma.review.assetPhotos"
  );

  useEffect(() => {
    const urls = objectUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const openPicker = (mode: PhotoSelection) => {
    const input = inputRef.current;
    if (!input || isSaving) return;
    selection.current = mode;
    input.multiple = mode.kind !== "replace";
    input.click();
  };

  const releasePreview = ({ source, link }: GalleryPhoto) => {
    if (typeof source !== "string") {
      URL.revokeObjectURL(link);
      objectUrls.current.delete(link);
    }
  };

  const handleFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (!files.length || isSaving) return;
    const invalid = files.find(
      (file) => !imageTypes.has(file.type) || file.size > maxPhotoBytes
    );
    if (invalid) {
      setFileError(
        t(
          locale,
          imageTypes.has(invalid.type)
            ? "emma.review.photoSizeError"
            : "emma.review.photoTypeError",
          { name: invalid.name }
        )
      );
      return;
    }

    setFileError(null);
    const uploaded = files.map((file) => {
      const link = URL.createObjectURL(file);
      objectUrls.current.add(link);
      return { key: link, link, name: file.name, source: file };
    });
    const mode = selection.current;
    if (mode.kind === "add") {
      setEdits([...gallery, ...uploaded]);
    } else if (mode.kind === "replaceAll") {
      gallery.forEach(releasePreview);
      setEdits(uploaded);
    } else {
      const replacement = uploaded[0]!;
      setEdits(
        gallery.map((photo) => {
          if (photo.key !== mode.key) return photo;
          releasePreview(photo);
          return replacement;
        })
      );
      uploaded.slice(1).forEach(releasePreview);
    }
  };

  const removePhoto = (photo: GalleryPhoto) => {
    if (isSaving) return;
    releasePreview(photo);
    setFileError(null);
    setEdits(gallery.filter(({ key }) => key !== photo.key));
    if (gallery.length === 1) addPhotosRef.current?.focus();
  };

  const clearPhotos = () => {
    if (isSaving) return;
    gallery.forEach(releasePreview);
    setFileError(null);
    setEdits([]);
    addPhotosRef.current?.focus();
  };

  const closePreview = () => {
    const target = expanded ? pickerId + expanded.key : null;
    setExpanded(null);
    if (target)
      requestAnimationFrame(() => document.getElementById(target)?.focus());
  };

  const save = async () => {
    if (!canSave || isSaving) return;
    setSaveError(null);
    const failure = await onSave(gallery.map(({ source }) => source));
    if (failure === null) handleClose();
    else setSaveError(failure);
  };

  const ready = !isLoading && error === null;
  const message = error ?? saveError ?? fileError;
  const saveAction = addingFirstPhotos
    ? "emma.review.upload"
    : "emma.review.savePhotoChanges";
  const count = formatAssetCount(
    locale,
    "emma.review.photosOne",
    "emma.review.photosOther",
    gallery.length
  );
  const description = t(locale, "emma.review.modalContext", {
    contract: formatAddress(MEMES_CONTRACT),
    tokenId: confirmedTokenId,
  });
  return (
    <ReviewDistributionPlanTableSubscriptionFooterModal
      show={show}
      onAfterLeave={onAfterLeave}
      title={expanded?.name ?? title}
      description={expanded ? undefined : description}
      onClose={expanded ? closePreview : handleClose}
      isDismissable={!isSaving}
      size={expanded ? "xl" : "lg"}
      compactHeader={expanded !== null}
      bodyTestId="distribution-photos-viewer-modal"
      footer={
        expanded ? (
          <PhotoPreviewFooter
            photo={expanded}
            locale={locale}
            onBack={closePreview}
          />
        ) : (
          ready && (
            <div className="tw-ms-auto tw-flex tw-flex-wrap tw-justify-end tw-gap-2">
              <Button
                size="sm"
                variant="ghost"
                disabled={isSaving}
                onClick={handleClose}
              >
                {t(locale, "emma.review.cancel")}
              </Button>
              <Button
                size="sm"
                loading={isSaving}
                disabled={!canSave}
                onClick={save}
              >
                {t(locale, isSaving ? "emma.review.savingPhotos" : saveAction)}
              </Button>
            </div>
          )
        )
      }
    >
      {expanded ? (
        <div className="tw-relative tw-h-[min(65dvh,46rem)] tw-w-full">
          <Image
            src={expanded.link}
            alt={expanded.name}
            fill
            unoptimized
            sizes="(max-width: 64rem) 100vw, 64rem"
            className="tw-object-contain"
          />
        </div>
      ) : (
        <>
          {isLoading && (
            <ReviewDistributionPlanTableSubscriptionFooterLoadingRow>
              {t(locale, "emma.review.loadingPhotos")}
            </ReviewDistributionPlanTableSubscriptionFooterLoadingRow>
          )}
          {!isLoading && message !== null && (
            <p
              role="alert"
              className="tw-mb-2 tw-break-words tw-text-sm tw-text-error"
            >
              {message}
            </p>
          )}
          {ready && (
            <div className="tw-flex tw-flex-col tw-gap-3">
              <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2">
                <output className="tw-text-sm tw-text-iron-400">{count}</output>
                <div className="tw-flex tw-flex-wrap tw-gap-2">
                  <Button
                    ref={addPhotosRef}
                    size="sm"
                    variant="secondary"
                    disabled={isSaving}
                    onClick={() => openPicker({ kind: "add" })}
                  >
                    {t(locale, "emma.review.addPhotos")}
                  </Button>
                  {gallery.length > 0 && (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={isSaving}
                        onClick={() => openPicker({ kind: "replaceAll" })}
                      >
                        {t(locale, "emma.review.replaceAllPhotos")}
                      </Button>
                      <Button
                        size="sm"
                        variant="destructiveOutline"
                        disabled={isSaving}
                        onClick={clearPhotos}
                      >
                        {t(locale, "emma.review.clearAllPhotos")}
                      </Button>
                    </>
                  )}
                </div>
              </div>
              <input
                ref={inputRef}
                type="file"
                accept={Array.from(imageTypes).join(",")}
                aria-label={t(locale, "emma.review.selectPhotos")}
                hidden
                onChange={handleFiles}
              />
              {gallery.length === 0 ? (
                <p className="tw-m-0 tw-text-sm tw-text-iron-400">
                  {t(locale, "emma.review.emptyPhotos")}
                </p>
              ) : (
                <div className="tw-grid tw-grid-cols-1 tw-gap-3 min-[400px]:tw-grid-cols-2 sm:tw-grid-cols-3">
                  {gallery.map((photo) => (
                    <PhotoTile
                      key={photo.key}
                      photo={photo}
                      locale={locale}
                      previewId={pickerId + photo.key}
                      isSaving={isSaving}
                      onPreview={() => setExpanded(photo)}
                      onReplace={() =>
                        openPicker({ kind: "replace", key: photo.key })
                      }
                      onRemove={() => removePhoto(photo)}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </ReviewDistributionPlanTableSubscriptionFooterModal>
  );
}

function PhotoPreviewFooter({
  photo,
  locale,
  onBack,
}: Readonly<{
  photo: GalleryPhoto;
  locale: SupportedLocale;
  onBack: () => void;
}>) {
  const fileSize =
    typeof photo.source === "string"
      ? null
      : formatNumber(locale, photo.source.size / bytesPerMegabyte, {
          style: "unit",
          unit: "megabyte",
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });

  return (
    <>
      {fileSize !== null && (
        <span className="tw-text-sm tw-tabular-nums tw-text-iron-400">
          {fileSize}
        </span>
      )}
      <div className="tw-ms-auto tw-flex tw-items-center tw-gap-2">
        <DropActionTooltip content={t(locale, "emma.review.openInNewTab")}>
          <a
            href={photo.link}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t(locale, "emma.review.openPhoto", {
              name: photo.name,
            })}
            className={getButtonClasses({
              variant: "secondary",
              size: null,
              className:
                "tw-size-9 tw-no-underline hover:tw-no-underline focus:tw-no-underline",
            })}
          >
            <ArrowTopRightOnSquareIcon
              className="tw-size-4"
              aria-hidden="true"
            />
          </a>
        </DropActionTooltip>
        <Button size="sm" variant="secondary" onClick={onBack}>
          {t(locale, "emma.review.returnToPhotos")}
        </Button>
      </div>
    </>
  );
}

function PhotoTile({
  photo,
  locale,
  previewId,
  isSaving,
  onPreview,
  onReplace,
  onRemove,
}: Readonly<{
  photo: GalleryPhoto;
  locale: SupportedLocale;
  previewId: string;
  isSaving: boolean;
  onPreview: () => void;
  onReplace: () => void;
  onRemove: () => void;
}>) {
  const name = photo.name;
  const filenameCharacters = Array.from(name);
  const isNew = typeof photo.source !== "string";
  const newLabelId = previewId + "-new";
  return (
    <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1.5">
      <div className="tw-relative">
        <button
          id={previewId}
          type="button"
          disabled={isSaving}
          onClick={onPreview}
          aria-label={t(locale, "emma.review.previewPhoto", { name })}
          aria-describedby={isNew ? newLabelId : undefined}
          className="tw-relative tw-block tw-aspect-[4/3] tw-w-full tw-cursor-zoom-in tw-overflow-hidden tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-900 tw-p-0 focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 [@media(pointer:coarse)]:tw-min-h-36"
        >
          <Image
            src={photo.link}
            alt=""
            fill
            unoptimized
            sizes="(max-width: 399px) 100vw, (max-width: 639px) 50vw, 12rem"
            className="tw-object-contain"
          />
        </button>
        {isNew && (
          <span
            id={newLabelId}
            className="tw-pointer-events-none tw-absolute tw-start-2 tw-top-2 tw-rounded-full tw-bg-primary-600 tw-px-2 tw-py-0.5 tw-text-[11px] tw-font-semibold tw-leading-4 tw-text-white"
          >
            {t(locale, "emma.review.newPhoto")}
          </span>
        )}
        <div className="tw-absolute tw-bottom-2 tw-start-2 tw-grid tw-gap-1">
          <DropActionTooltip
            content={t(locale, "emma.review.replacePhoto")}
            disabled={isSaving}
          >
            <Button
              size={null}
              variant="tertiaryStrong"
              className={photoTileActionClasses}
              disabled={isSaving}
              aria-label={t(locale, "emma.review.replaceNamedPhoto", { name })}
              onClick={onReplace}
            >
              <ArrowPathIcon className="tw-size-4" aria-hidden="true" />
            </Button>
          </DropActionTooltip>
          <DropActionTooltip
            content={t(locale, "emma.review.removePhoto")}
            disabled={isSaving}
          >
            <Button
              size={null}
              variant="tertiaryStrong"
              className={photoTileActionClasses}
              disabled={isSaving}
              aria-label={t(locale, "emma.review.removeNamedPhoto", { name })}
              onClick={onRemove}
            >
              <TrashIcon className="tw-size-4" aria-hidden="true" />
            </Button>
          </DropActionTooltip>
        </div>
      </div>
      <p
        aria-hidden="true"
        className="tw-m-0 tw-flex tw-overflow-hidden tw-whitespace-nowrap tw-text-xs tw-text-iron-400"
      >
        <span className="tw-truncate">
          {filenameCharacters.slice(0, -12).join("")}
        </span>
        <span className="tw-shrink-0">
          {filenameCharacters.slice(-12).join("")}
        </span>
      </p>
    </div>
  );
}
