"use client";

import "@/i18n/namespaces/wave-results-panel";
import MediaTypeBadge from "@/components/drops/media/MediaTypeBadge";
import { DropImagePreview } from "@/components/drops/view/item/content/media/DropImagePreview";
import { isUploadedDropGif } from "@/helpers/gif-preview.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import {
  ExtendedDrop,
  getDropPreviewImageUrl,
} from "@/helpers/waves/drop.helpers";
import type { DropContentPresentation } from "@/components/waves/drops/dropContentPresentation";
import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { Tooltip } from "react-tooltip";
import Image from "next/image";
import WaveDropPartContentMedias from "../drops/WaveDropPartContentMedias";
import WaveDropPartContentMarkdown from "../drops/WaveDropPartContentMarkdown";
import { ImageScale, getScaledImageUri } from "@/helpers/image.helpers";
import ProposalCardContent from "@/components/waves/drops/proposal/ProposalCardContent";
import { ProposalCardContextLabelVisibilityProvider } from "@/components/waves/drops/proposal/ProposalCardContextLabel";

interface WaveSmallLeaderboardItemContentProps {
  readonly drop: ExtendedDrop;
  readonly onDropClick: () => void;
  readonly contentPresentation?: DropContentPresentation | undefined;
}

export const WaveSmallLeaderboardItemContent: React.FC<
  WaveSmallLeaderboardItemContentProps
> = ({ drop, onDropClick, contentPresentation = "default" }) => {
  const locale = useBrowserLocale();
  const contentRef = useRef<HTMLDivElement>(null);
  const [showGradient, setShowGradient] = useState(false);

  useEffect(() => {
    if (contentRef.current) {
      setShowGradient(contentRef.current.scrollHeight > 208);
    }
  }, [drop]);

  const previewImageUrl = useMemo(
    () => getDropPreviewImageUrl(drop.metadata),
    [drop.metadata]
  );
  const previewAlt = t(locale, "drop.additionalInfo.previewImageAlt");

  const isStorm = drop.parts.length > 1;
  const haveMetadata = !!drop.metadata.length;
  const haveMedia = !!drop.parts.filter((part) => !!part.media.length).length;

  const openProposalCard = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onDropClick();
  };

  if (contentPresentation === "proposalCard") {
    return (
      <button
        type="button"
        onClick={openProposalCard}
        className="tw-w-full tw-cursor-pointer tw-rounded-xl tw-border-0 tw-bg-transparent tw-p-0 tw-text-left before:tw-absolute before:tw-inset-0 before:-tw-z-[1] before:tw-content-[''] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300"
      >
        <ProposalCardContent drop={drop} density="compact" />
      </button>
    );
  }

  return (
    <div>
      <div
        ref={contentRef}
        className="tw-relative tw-max-h-52 tw-space-y-3 tw-overflow-hidden"
      >
        {previewImageUrl ? (
          <div className="tw-flex tw-w-full tw-justify-center">
            <div className="tw-relative tw-aspect-[4/3] tw-max-h-48 tw-w-full tw-max-w-[264px] tw-overflow-hidden tw-rounded-lg">
              {isUploadedDropGif(previewImageUrl) ? (
                <DropImagePreview
                  originalSrc={previewImageUrl}
                  imageScale={ImageScale.AUTOx450}
                  alt={previewAlt}
                  fill
                  sizes="264px"
                  className="tw-object-contain"
                />
              ) : (
                <Image
                  src={getScaledImageUri(previewImageUrl, ImageScale.AUTOx450)}
                  alt={previewAlt}
                  fill
                  sizes="264px"
                  className="tw-object-contain"
                />
              )}
            </div>
          </div>
        ) : (
          !!drop.parts[0]?.media.length && (
            <WaveDropPartContentMedias
              activePart={drop.parts[0]}
              disableMediaInteraction={true}
              imageScale={ImageScale.AUTOx450}
            />
          )
        )}
        <ProposalCardContextLabelVisibilityProvider visible={false}>
          <WaveDropPartContentMarkdown
            mentionedUsers={drop.mentioned_users}
            mentionedGroups={drop.mentioned_groups}
            mentionedWaves={drop.mentioned_waves}
            referencedNfts={drop.referenced_nfts}
            part={drop.parts[0]!}
            wave={drop.wave}
            drop={drop}
            onQuoteClick={() => {}}
            contentPresentation={contentPresentation}
          />
        </ProposalCardContextLabelVisibilityProvider>
        {showGradient && (
          <div className="tw-absolute tw-inset-x-0 tw-bottom-0 tw-z-[1] tw-h-12 tw-bg-gradient-to-t tw-from-iron-900 tw-via-iron-900 tw-to-transparent" />
        )}
      </div>
      <div className="tw-mt-3 tw-flex tw-items-center tw-gap-x-2">
        {haveMedia && (
          <MediaTypeBadge
            mimeType={drop.parts[0]?.media[0]?.mime_type}
            dropId={drop.id}
            size="sm"
          />
        )}
        {isStorm && (
          <>
            <svg
              className="tw-size-3.5 tw-flex-shrink-0 tw-text-iron-400"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              data-tooltip-id={`wave-storm-${drop.id}`}
            >
              <path
                d="M3.75 13.5L14.25 2.25L12 10.5H20.25L9.75 21.75L12 13.5H3.75Z"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <Tooltip
              id={`wave-storm-${drop.id}`}
              place="top"
              style={{
                backgroundColor: "#1F2937",
                color: "white",
                padding: "4px 8px",
                zIndex: 10,
              }}
            >
              <span className="tw-text-xs">
                {t(locale, "waves.composer.actions.storm")}
              </span>
            </Tooltip>
          </>
        )}
        {!!haveMetadata && (
          <>
            <svg
              className="tw-size-3.5 tw-flex-shrink-0 tw-text-iron-400"
              viewBox="0 0 24 24"
              aria-hidden="true"
              fill="none"
              data-tooltip-id={`wave-metadata-${drop.id}`}
            >
              <path
                d="M17.25 6.75 22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3-4.5 16.5"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <Tooltip
              id={`wave-metadata-${drop.id}`}
              place="top"
              style={{
                backgroundColor: "#1F2937",
                color: "white",
                padding: "4px 8px",
                zIndex: 10,
              }}
            >
              <span className="tw-text-xs">
                {t(locale, "waves.metadata.title")}
              </span>
            </Tooltip>
          </>
        )}
        {!!haveMedia && (
          <>
            <svg
              className="tw-size-3.5 tw-flex-shrink-0 tw-text-iron-400"
              viewBox="0 0 24 24"
              aria-hidden="true"
              fill="none"
              data-tooltip-id={`wave-media-${drop.id}`}
            >
              <path
                d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V8.25Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <Tooltip
              id={`wave-media-${drop.id}`}
              place="top"
              style={{
                backgroundColor: "#1F2937",
                color: "white",
                padding: "4px 8px",
                zIndex: 10,
              }}
            >
              <span className="tw-text-xs">
                {t(locale, "waves.resultsPanel.summary.media")}
              </span>
            </Tooltip>
          </>
        )}
      </div>
    </div>
  );
};
