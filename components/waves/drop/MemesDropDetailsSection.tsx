import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-drop-controls";
import { ChainEntryEditSlot } from "@/components/chain-waves/ChainEntryEditSlot";
import Download from "@/components/download/Download";
import WaveDropDeleteButton from "@/components/utils/button/WaveDropDeleteButton";
import { MemesArtResubmitAction } from "@/components/waves/memes/submission/MemesArtResubmitAction";
import { MemesArtEditActionSlot } from "@/components/waves/memes/submission/edit/MemesArtEditActionSlot";
import { useEntryEditWindowState } from "@/components/waves/memes/submission/edit/useEntryEditWindow";
import { ApiDropType } from "@/generated/models/ApiDropType";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { MemesDropSourceAddress } from "./MemesDropSourceAddress";
import { SingleWaveDropInfoDetails } from "./SingleWaveDropInfoDetails";
import { SingleWaveDropTraits } from "./SingleWaveDropTraits";
import { WaveDropAdditionalInfo } from "./WaveDropAdditionalInfo";
import type {
  MemesDropDownloadData,
  MemesDropFileInfo,
  MemesDropMedia,
} from "./memesDropPanelTypes";
import type { DropVoteSummaryState } from "./useDropVoteSummary";
import type { DropMetadataState } from "./useDropDetailMetadata";

interface MemesDropDetailsSectionProps {
  readonly drop: ExtendedDrop;
  readonly voteSummary: DropVoteSummaryState;
  readonly metadataState?: DropMetadataState | undefined;
  readonly wave: ApiWave | null;
  readonly artworkMedia?: MemesDropMedia | null | undefined;
  readonly fileInfo: MemesDropFileInfo | null;
  readonly previewImageData: MemesDropDownloadData | null;
  readonly promoVideoData: MemesDropDownloadData | null;
  readonly fileName: string;
  readonly canDelete: boolean;
  readonly onClose?: (() => void) | undefined;
}

/** Render submission details with explicit metadata loading and recovery states. */
export function MemesDropDetailsSection({
  drop,
  voteSummary,
  metadataState,
  wave,
  artworkMedia,
  fileInfo,
  previewImageData,
  promoVideoData,
  fileName,
  canDelete,
  onClose,
}: MemesDropDetailsSectionProps) {
  const locale = useBrowserLocale();
  // While Edit is offered it is the main action; Resubmit steps back.
  const editOpen = useEntryEditWindowState(drop).minutesLeft > 0;
  const hasArtworkDownload = artworkMedia !== null && fileInfo !== null;
  const hasDownloads =
    hasArtworkDownload || previewImageData !== null || promoVideoData !== null;

  return (
    <div className="tw-px-4 tw-pb-8 sm:tw-px-6 md:tw-pb-10 xl:tw-px-20">
      <div className="tw-mx-auto tw-max-w-3xl tw-space-y-8">
        <SingleWaveDropTraits drop={drop} />
        <SingleWaveDropInfoDetails
          drop={drop}
          voteSummary={voteSummary}
          emphasizeControls
        />
        <WaveDropAdditionalInfo drop={drop} metadataState={metadataState} />
        <MemesDropSourceAddress media={artworkMedia} />

        {hasDownloads ? (
          <div className="tw-mt-8 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-8">
            <div className="tw-inline-grid tw-grid-cols-[auto_auto] tw-items-center tw-gap-x-3 tw-gap-y-2">
              {artworkMedia && fileInfo && (
                <>
                  <span className="tw-inline-flex tw-items-baseline tw-gap-x-1.5">
                    <span className="tw-text-xs tw-font-normal tw-text-iron-500">
                      {t(
                        locale,
                        "waves.dropControls.mediaSummary.mediaTypeLabel"
                      )}
                    </span>
                    <span className="tw-text-xs tw-font-medium tw-text-iron-400">
                      {fileInfo.extension.toUpperCase()}
                    </span>
                  </span>
                  <Download
                    href={artworkMedia.url}
                    name={fileName}
                    extension={fileInfo.extension}
                    variant="submission"
                    alwaysShowText
                  />
                </>
              )}
              {previewImageData && (
                <>
                  <span className="tw-inline-flex tw-items-baseline tw-gap-x-1.5">
                    <span className="tw-text-xs tw-font-medium tw-text-iron-400">
                      {t(
                        locale,
                        "waves.dropControls.mediaSummary.previewLabel"
                      )}
                    </span>
                    <span className="tw-text-xs tw-font-medium tw-text-iron-400">
                      {previewImageData.fileInfo.extension.toUpperCase()}
                    </span>
                  </span>
                  <Download
                    href={previewImageData.url}
                    name={`${fileName}-preview`}
                    extension={previewImageData.fileInfo.extension}
                    variant="submission"
                    alwaysShowText
                  />
                </>
              )}
              {promoVideoData && (
                <>
                  <span className="tw-inline-flex tw-items-baseline tw-gap-x-1.5">
                    <span className="tw-text-xs tw-font-medium tw-text-iron-400">
                      {t(
                        locale,
                        "waves.dropControls.mediaSummary.promoVideoLabel"
                      )}
                    </span>
                    <span className="tw-text-xs tw-font-medium tw-text-iron-400">
                      {promoVideoData.fileInfo.extension.toUpperCase()}
                    </span>
                  </span>
                  <Download
                    href={promoVideoData.url}
                    name={`${fileName}-promo-video`}
                    extension={promoVideoData.fileInfo.extension}
                    variant="submission"
                    alwaysShowText
                  />
                </>
              )}
            </div>
          </div>
        ) : null}

        <ChainEntryEditSlot drop={drop} />

        <div className="tw-flex tw-flex-col tw-gap-3 sm:tw-flex-row">
          {wave && (
            <MemesArtEditActionSlot drop={drop} wave={wave} variant="button" />
          )}
          {wave && (
            <MemesArtResubmitAction
              drop={drop}
              wave={wave}
              variant="button"
              onSourceDropDeleted={onClose}
              emphasis={editOpen ? "secondary" : "primary"}
            />
          )}
          {canDelete && drop.drop_type !== ApiDropType.Winner && (
            <WaveDropDeleteButton drop={drop} />
          )}
        </div>
      </div>
    </div>
  );
}
