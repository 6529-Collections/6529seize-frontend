"use client";

import Button from "@/components/utils/button/Button";
import { MEMES_CONTRACT } from "@/constants/constants";
import type { DistributionPhoto } from "@/generated/models/DistributionPhoto";
import { formatAddress } from "@/helpers/Helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/emma";
import { ArrowTopRightOnSquareIcon } from "@heroicons/react/24/outline";
import Image from "next/image";
import { type ChangeEvent, useEffect, useId, useRef, useState } from "react";
import { formatAssetCount } from "./ReviewDistributionPlanTableSubscription.utils";
import {
  ReviewDistributionPlanTableSubscriptionFooterAlertRow,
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
const maxPhotoBytes = 500 * 1024 * 1024;

type GalleryPhoto = {
  key: string;
  link: string;
  name: string;
  source: string | File;
};
type PhotoSelection =
  | { kind: "add" | "replaceAll" }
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

export function DistributionPhotosViewerModal({
  confirmedTokenId,
  initialUpload,
  photos,
  isLoading,
  error,
  isSaving,
  onSave,
  handleClose,
}: Readonly<{
  confirmedTokenId: string;
  initialUpload: boolean;
  photos: readonly DistributionPhoto[];
  isLoading: boolean;
  error: string | null;
  isSaving: boolean;
  onSave: (sources: readonly (string | File)[]) => Promise<string | null>;
  handleClose: () => void;
}>) {
  const locale = useBrowserLocale();
  const inputRef = useRef<HTMLInputElement>(null);
  const objectUrls = useRef(new Set<string>());
  const selection = useRef<PhotoSelection>({ kind: "add" });
  const pickerId = useId();
  const lastPhotoNoteId = useId();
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
  const dirty =
    gallery.length !== photos.length ||
    gallery.some(({ source }, index) => source !== photos[index]?.link);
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
    if (gallery.length <= 1 || isSaving) return;
    releasePreview(photo);
    setFileError(null);
    setEdits(gallery.filter(({ key }) => key !== photo.key));
  };

  const closePreview = () => {
    const target = expanded ? pickerId + expanded.key : null;
    setExpanded(null);
    if (target)
      requestAnimationFrame(() => document.getElementById(target)?.focus());
  };

  const save = async () => {
    if (!dirty || isSaving || !gallery.length) return;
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
      title={expanded?.name ?? title}
      description={expanded ? undefined : description}
      onClose={expanded ? closePreview : handleClose}
      isDismissable={!isSaving}
      size={expanded ? "xl" : "lg"}
      bodyTestId="distribution-photos-viewer-modal"
      footer={
        expanded ? (
          <Button size="sm" variant="secondary" onClick={closePreview}>
            {t(locale, "emma.review.returnToPhotos")}
          </Button>
        ) : (
          ready && (
            <>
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
                disabled={!dirty || !gallery.length}
                onClick={save}
              >
                {t(locale, isSaving ? "emma.review.savingPhotos" : saveAction)}
              </Button>
            </>
          )
        )
      }
    >
      {expanded ? (
        <div className="tw-flex tw-flex-col tw-items-end tw-gap-2">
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
          {typeof expanded.source === "string" && (
            <PhotoSourceLink
              link={expanded.link}
              label={t(locale, "emma.review.openPhoto", {
                name: expanded.name,
              })}
            />
          )}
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
                    size="sm"
                    variant="secondary"
                    disabled={isSaving}
                    onClick={() => openPicker({ kind: "add" })}
                  >
                    {t(locale, "emma.review.addPhotos")}
                  </Button>
                  {gallery.length > 0 && (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={isSaving}
                      onClick={() => openPicker({ kind: "replaceAll" })}
                    >
                      {t(locale, "emma.review.replaceAllPhotos")}
                    </Button>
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
                      lastPhotoNoteId={
                        gallery.length === 1 ? lastPhotoNoteId : undefined
                      }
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

function PhotoTile({
  photo,
  locale,
  previewId,
  lastPhotoNoteId,
  isSaving,
  onPreview,
  onReplace,
  onRemove,
}: Readonly<{
  photo: GalleryPhoto;
  locale: SupportedLocale;
  previewId: string;
  lastPhotoNoteId: string | undefined;
  isSaving: boolean;
  onPreview: () => void;
  onReplace: () => void;
  onRemove: () => void;
}>) {
  const name = photo.name;
  return (
    <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1.5">
      <div className="tw-relative">
        <button
          id={previewId}
          type="button"
          disabled={isSaving}
          onClick={onPreview}
          aria-label={t(locale, "emma.review.previewPhoto", { name })}
          className="tw-relative tw-block tw-aspect-[4/3] tw-w-full tw-cursor-zoom-in tw-overflow-hidden tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-900 tw-p-0 focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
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
        {typeof photo.source === "string" && (
          <PhotoSourceLink
            link={photo.link}
            label={t(locale, "emma.review.openPhoto", { name })}
            className="tw-absolute tw-right-2 tw-top-2"
          />
        )}
      </div>
      <p className="tw-m-0 tw-break-all tw-text-xs tw-text-iron-400">{name}</p>
      <div className="tw-flex tw-flex-wrap tw-gap-1.5">
        <Button
          size="sm"
          variant="secondary"
          disabled={isSaving}
          aria-label={t(locale, "emma.review.replaceNamedPhoto", { name })}
          onClick={onReplace}
        >
          {t(locale, "emma.review.replacePhoto")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={isSaving || lastPhotoNoteId !== undefined}
          aria-label={t(locale, "emma.review.removeNamedPhoto", { name })}
          aria-describedby={lastPhotoNoteId}
          onClick={onRemove}
        >
          {t(locale, "emma.review.removePhoto")}
        </Button>
      </div>
      {lastPhotoNoteId !== undefined && (
        <p id={lastPhotoNoteId} className="tw-m-0 tw-text-xs tw-text-iron-400">
          {t(locale, "emma.review.keepOnePhoto")}
        </p>
      )}
    </div>
  );
}

function PhotoSourceLink({
  link,
  label,
  className = "",
}: Readonly<{
  link: string;
  label: string;
  className?: string;
}>) {
  return (
    <a
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      className={
        "tw-inline-flex tw-size-8 tw-items-center tw-justify-center tw-rounded-md tw-bg-iron-900/90 tw-text-iron-100 tw-no-underline hover:tw-bg-iron-800 focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 " +
        className
      }
    >
      <ArrowTopRightOnSquareIcon className="tw-size-4" aria-hidden="true" />
    </a>
  );
}
