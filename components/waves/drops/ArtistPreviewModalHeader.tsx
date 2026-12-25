import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { formatWaveCount } from "@/i18n/wave-counts";
import "@/i18n/namespaces/wave-drop-controls";
import React from "react";
import type { ApiProfileMin } from "@/generated/models/ApiProfileMin";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import MobileWrapperDialogCloseButton from "@/components/mobile-wrapper-dialog/MobileWrapperDialogCloseButton";

interface ArtistPreviewModalHeaderProps {
  readonly user: ApiProfileMin;
  readonly onClose: () => void;
  readonly isApp?: boolean | undefined;
  readonly currentContentType: "active" | "winners";
  readonly submissionCount: number;
  readonly trophyCount: number;
}

export const ArtistPreviewModalHeader: React.FC<
  ArtistPreviewModalHeaderProps
> = ({
  user,
  onClose,
  isApp = false,
  currentContentType,
  submissionCount,
  trophyCount,
}) => {
  const locale = useBrowserLocale();
  const winners = currentContentType === "winners";
  const handle = user.handle ?? "";
  const artist =
    handle || t(locale, "waves.dropControls.artistProfile.unknownArtist");
  const title = t(
    locale,
    winners
      ? "waves.dropControls.artistProfile.mintedTitle"
      : "waves.dropControls.artistProfile.submissionsTitle",
    { artist }
  );
  const count = formatWaveCount(
    locale,
    "waves.dropControls.artistProfile.artworks",
    winners ? trophyCount : submissionCount
  );

  const HeaderInner = (
    <div
      className={`tw-relative tw-z-[100] tw-flex tw-flex-col ${
        isApp ? "tw-px-6 tw-py-4" : "tw-px-6 tw-py-5"
      } tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800/60`}
    >
      <div className="tw-flex tw-items-center tw-justify-between tw-gap-x-3">
        <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-3">
          <div className="tw-h-11 tw-w-11 tw-flex-shrink-0 tw-overflow-hidden tw-rounded-lg tw-bg-iron-900 tw-ring-1 tw-ring-white/10">
            {user.pfp && (
              <img
                src={getScaledImageUri(user.pfp, ImageScale.W_AUTO_H_50)}
                alt={t(
                  locale,
                  "waves.dropControls.artistProfile.profileImageAlt"
                )}
                className="tw-h-full tw-w-full tw-bg-transparent tw-object-contain"
              />
            )}
          </div>

          <div className="tw-relative tw-min-w-0 tw-text-left">
            <div
              className={`tw-mb-1 tw-break-words tw-text-lg tw-font-semibold tw-leading-6 tw-tracking-tight sm:tw-text-xl ${
                winners
                  ? "tw-bg-gradient-to-r tw-from-amber-100 tw-via-yellow-50 tw-to-amber-100 tw-bg-clip-text tw-text-transparent"
                  : "tw-text-iron-100"
              }`}
            >
              {title}
            </div>

            <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-2 tw-gap-y-1 tw-text-xs tw-font-normal tw-leading-5 tw-text-iron-500 sm:tw-text-sm">
              <span>{count}</span>
              <span className="tw-h-1 tw-w-1 tw-rounded-full tw-bg-white/40" />
              <span>
                {t(
                  locale,
                  "waves.dropControls.artistProfile.memesCollectionHeading"
                )}
              </span>
            </div>
          </div>
        </div>

        {!isApp && (
          <MobileWrapperDialogCloseButton
            onClick={onClose}
            label={t(
              locale,
              "waves.dropControls.artistProfile.closeGalleryLabel"
            )}
            variant="minimal"
            size="compact"
          />
        )}
      </div>
    </div>
  );

  return HeaderInner;
};
