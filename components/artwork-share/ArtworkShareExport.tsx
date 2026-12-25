import { Capacitor } from "@capacitor/core";
import { ArrowDownTrayIcon, ShareIcon } from "@heroicons/react/24/outline";
import Image from "next/image";
import { useState, type ReactNode } from "react";
import { canUseSystemShare } from "@/components/header/share/header-share/shareUtils";
import type { NftSocialCardFormat } from "@/components/providers/metadata";
import Button from "@/components/utils/button/Button";
import { getButtonClasses } from "@/components/utils/button/buttonStyles";
import {
  saveFetchedBlobToDeviceInNativeApp,
  shareFetchedBlobInNativeApp,
} from "@/helpers/capacitorBlobDownload.helpers";
import { canSaveToDeviceInNativeApp } from "@/helpers/native-media-save.helpers";
import {
  getSaveToDeviceMessage,
  type SaveToDeviceOutcome,
} from "@/hooks/useNativeSaveToDevice";
import type { MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { isShareCancelError } from "@/utils/error";
import {
  getArtworkExportFilename,
  getArtworkExportUrl,
  getArtworkCaption,
  type ArtworkShareDetails,
} from "./artworkShare";
import { useArtworkExport } from "./useArtworkExport";
import ArtworkShareCopy from "./ArtworkShareCopy";

const ICON_ACTION_CLASS =
  "tw-inline-flex tw-size-11 tw-shrink-0 tw-items-center tw-justify-center tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-text-iron-400 tw-no-underline hover:tw-bg-white/5 hover:tw-text-white focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-300";

const DIMENSIONS = {
  landscape: [1200, 630],
  square: [1080, 1080],
  portrait: [1080, 1350],
  story: [1080, 1920],
} as const;

function isArtworkFileShareable(file: File | null, isNative: boolean): boolean {
  if (file === null) return false;
  if (isNative) return true;
  return (
    typeof navigator.canShare === "function" &&
    canUseSystemShare({ files: [file] })
  );
}

export default function ArtworkShareExport({
  artwork,
  format,
  locale,
  controls,
  children,
  onRetryFocus,
}: {
  readonly artwork: ArtworkShareDetails;
  readonly format: NftSocialCardFormat;
  readonly locale: MessageLocale;
  readonly controls?: ReactNode;
  readonly children?: ReactNode;
  readonly onRetryFocus?: () => void;
}) {
  const filename = getArtworkExportFilename(artwork, format);
  const { state, retry } = useArtworkExport(
    getArtworkExportUrl(artwork, format),
    filename
  );
  const [isSharing, setIsSharing] = useState(false);
  const [failedFile, setFailedFile] = useState<File>();
  const isNative = Capacitor.isNativePlatform();
  // This phone app saves the image to the device and shares it separately.
  const canSaveToDevice = isNative && canSaveToDeviceInNativeApp();
  const [isSaving, setIsSaving] = useState(false);
  const [save, setSave] = useState<{
    readonly file: File;
    readonly outcome: SaveToDeviceOutcome;
  }>();
  const [width, height] = DIMENSIONS[format];
  const file = state.status === "ready" ? state.file : null;
  const shareError = file !== null && failedFile === file;
  const saveOutcome =
    file !== null && save?.file === file ? save.outcome : null;
  const canShareFile = isArtworkFileShareable(file, isNative);

  const shareImage = async () => {
    if (!file || isSharing) return;
    setIsSharing(true);
    setFailedFile(undefined);
    try {
      if (isNative) {
        await shareFetchedBlobInNativeApp(file, filename, {
          dialogTitle: t(
            locale,
            canSaveToDevice
              ? "artworkShare.shareImage"
              : "artworkShare.saveOrShare"
          ),
        });
      } else {
        // The PNG is already prepared: this call retains the click's user activation.
        await navigator.share({ files: [file] });
      }
    } catch (error) {
      if (!isShareCancelError(error)) setFailedFile(file);
    } finally {
      setIsSharing(false);
    }
  };

  // The dialog is modal, so the result shows here rather than in a toast.
  const saveImage = async () => {
    if (!file || isSaving) return;
    setIsSaving(true);
    setSave(undefined);
    try {
      const result = await saveFetchedBlobToDeviceInNativeApp(file, filename);
      setSave({ file, outcome: { result } });
    } catch (error) {
      setSave({ file, outcome: { error } });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="tw-grid tw-min-w-0 tw-gap-4 [overflow-wrap:anywhere] md:tw-grid-cols-[minmax(0,1fr)_minmax(0,18rem)] md:tw-gap-8">
      <figure className="tw-m-0 tw-flex tw-min-w-0 tw-flex-col tw-justify-center tw-gap-2 tw-rounded-lg tw-bg-black/20 tw-p-2 md:tw-gap-3 md:tw-p-5">
        <div className="tw-relative tw-flex tw-min-h-[clamp(9rem,28dvh,14rem)] tw-items-center tw-justify-center md:tw-min-h-[clamp(9rem,56dvh,30rem)]">
          {state.status === "ready" && (
            <Image
              src={state.previewUrl}
              alt={t(locale, "artworkShare.previewAlt", {
                title: artwork.title,
              })}
              width={width}
              height={height}
              unoptimized
              className="tw-absolute tw-inset-0 tw-h-full tw-w-full tw-object-contain"
            />
          )}
          <output
            className={
              state.status === "loading"
                ? "tw-m-0 tw-max-w-full tw-break-words tw-p-3 tw-text-center tw-text-sm tw-text-iron-300"
                : "tw-sr-only"
            }
          >
            {state.status === "loading" && t(locale, "artworkShare.preparing")}
            {state.status === "ready" && t(locale, "artworkShare.ready")}
          </output>
          {state.status === "error" && (
            <div className="tw-flex tw-max-w-full tw-flex-col tw-items-center tw-gap-3 tw-p-3">
              <p
                role="alert"
                className="tw-m-0 tw-max-w-full tw-break-words tw-text-center tw-text-sm tw-text-iron-400"
              >
                {t(locale, "artworkShare.exportError")}
              </p>
              <Button
                variant="secondary"
                size="lg"
                className="tw-max-w-full !tw-whitespace-normal tw-break-words"
                onClick={(event) => {
                  if (event.currentTarget === document.activeElement) {
                    onRetryFocus?.();
                  }
                  retry();
                }}
              >
                {t(locale, "artworkShare.retry")}
              </Button>
            </div>
          )}
        </div>
        <figcaption className="tw-text-center tw-text-[11px] tw-leading-4 tw-text-iron-400">
          {t(locale, "artworkShare.imageDetails", { width, height })}
        </figcaption>
      </figure>
      <div className="tw-flex tw-min-w-0 tw-flex-col tw-justify-center tw-gap-3 md:tw-gap-4">
        {controls}
        <div className="tw-flex tw-min-h-11 tw-items-stretch tw-gap-2">
          {state.status === "loading" && (
            <Button
              variant="primary"
              size="lg"
              fullWidth
              disabled
              loading
              className="!tw-whitespace-normal tw-break-words"
            >
              {t(locale, "artworkShare.preparing")}
            </Button>
          )}
          {canShareFile && (
            <Button
              variant="primary"
              size="lg"
              fullWidth
              loading={isSharing}
              data-testid="artwork-image-primary"
              className="tw-min-w-0 tw-flex-1 !tw-whitespace-normal tw-break-words"
              onClick={() => void shareImage()}
            >
              <ShareIcon className="tw-size-4 tw-shrink-0" aria-hidden="true" />
              {t(
                locale,
                isNative && !canSaveToDevice
                  ? "artworkShare.saveOrShare"
                  : "artworkShare.shareImage"
              )}
            </Button>
          )}
          {!isNative && state.status === "ready" && (
            <a
              href={state.previewUrl}
              download={filename}
              aria-label={t(locale, "artworkShare.download")}
              title={t(locale, "artworkShare.download")}
              data-testid={canShareFile ? undefined : "artwork-image-primary"}
              className={
                canShareFile
                  ? ICON_ACTION_CLASS
                  : getButtonClasses({
                      variant: "primary",
                      size: "lg",
                      fullWidth: true,
                      className:
                        "!tw-whitespace-normal tw-break-words tw-no-underline",
                    })
              }
            >
              <ArrowDownTrayIcon
                className="tw-size-4 tw-shrink-0"
                aria-hidden="true"
              />
              <span className={canShareFile ? "tw-sr-only" : undefined}>
                {t(locale, "artworkShare.download")}
              </span>
            </a>
          )}
          {canSaveToDevice && state.status === "ready" && (
            <button
              type="button"
              aria-label={t(locale, "artworkShare.download")}
              title={t(locale, "artworkShare.download")}
              aria-busy={isSaving}
              disabled={isSaving}
              className={`${ICON_ACTION_CLASS} tw-bg-transparent disabled:tw-opacity-60`}
              onClick={() => void saveImage()}
            >
              <ArrowDownTrayIcon
                className="tw-size-4 tw-shrink-0"
                aria-hidden="true"
              />
            </button>
          )}
        </div>
        {canSaveToDevice && (
          <output
            className={`tw-m-0 tw-block tw-break-words tw-text-sm empty:tw-sr-only ${
              saveOutcome && "error" in saveOutcome
                ? "tw-text-error"
                : "tw-text-iron-400"
            }`}
          >
            {saveOutcome && getSaveToDeviceMessage(locale, saveOutcome)}
          </output>
        )}
        {shareError && (
          <p
            role="alert"
            className="tw-m-0 tw-break-words tw-text-sm tw-text-error"
          >
            {t(
              locale,
              isNative
                ? "artworkShare.nativeShareError"
                : "artworkShare.shareError"
            )}
          </p>
        )}
        <div>
          <ArtworkShareCopy
            value={getArtworkCaption(artwork, locale)}
            locale={locale}
            caption
          />
          <p className="tw-mb-0 tw-mt-1 tw-text-xs tw-leading-5 tw-text-iron-400">
            {t(locale, "artworkShare.instagramHelp")}
          </p>
        </div>
        {children}
      </div>
    </div>
  );
}
