"use client";

import Image from "next/image";
import Link from "next/link";
import { type ReactNode, useMemo } from "react";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import { useCompactMode } from "@/contexts/CompactModeContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/waves-right-panel";
import { t } from "@/i18n/messages";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { ApiDropModerationStatus } from "@/generated/models/ApiDropModerationStatus";
import ContentDisplay from "./ContentDisplay";
import DropLoading from "./DropLoading";
import DropNotFound from "./DropNotFound";
import { parseStandaloneMediaUrl } from "./media-utils";
import { useDropContent } from "./useDropContent";
import ContentModerationDropGate from "@/components/content-moderation/ContentModerationDropGate";
import { AnonymousAuthorName } from "./AnonymousDropAuthor";

interface WaveDropReplyProps {
  readonly dropId: string;
  readonly dropPartId: number;
  readonly maybeDrop: ApiDrop | null;
  readonly onReplyClick: (serialNo: number) => void;
}

/**
 * Component to display a reply in a wave drop
 */
export default function WaveDropReply({
  dropId,
  dropPartId: _dropPartId,
  maybeDrop,
  onReplyClick,
}: WaveDropReplyProps) {
  const compact = useCompactMode();
  const locale = useBrowserLocale();
  const fixedReplyHeightClasses = "tw-h-[24px] tw-min-h-[24px] tw-max-h-[24px]";
  const replyContentOffsetClass = compact ? "tw-ml-10" : "tw-ml-12";
  const { drop, content, isLoading } = useDropContent(dropId, 1, maybeDrop);
  const replyPreviewContent = useMemo(() => {
    if (content.apiMedia.length > 0 || content.segments.length !== 1) {
      return content;
    }

    const [segment] = content.segments;
    if (segment?.type !== "text") {
      return content;
    }

    const standaloneMedia = parseStandaloneMediaUrl(segment.content);
    if (!standaloneMedia) {
      return content;
    }

    return {
      segments: [],
      apiMedia: [standaloneMedia],
    };
  }, [content]);

  const renderFixedReplyContent = (children: ReactNode) => (
    <div
      data-testid="wave-drop-reply-fixed-container"
      className={`${fixedReplyHeightClasses} tw-flex tw-w-full tw-items-center tw-overflow-hidden`}
    >
      {children}
    </div>
  );

  const renderDropContent = () => {
    if (isLoading) {
      return renderFixedReplyContent(<DropLoading />);
    }

    if (!drop) {
      return renderFixedReplyContent(<DropNotFound />);
    }

    const hasModeratedPresentation =
      drop.moderation?.status !== undefined &&
      drop.moderation.status !== ApiDropModerationStatus.Visible;
    const authorHandle = drop.author.handle ?? "";
    const hasVisibleAuthor =
      authorHandle.length > 0 || drop.author.is_anonymous === true;

    if (!hasVisibleAuthor && !hasModeratedPresentation) {
      return renderFixedReplyContent(<DropNotFound />);
    }

    const openParent =
      drop.serial_no > 0 ? () => onReplyClick(drop.serial_no) : undefined;
    return (
      <ContentModerationDropGate
        drop={drop}
        compact
        onGlobalTombstoneClick={openParent}
      >
        {hasVisibleAuthor
          ? renderFixedReplyContent(
              <div className="tw-flex tw-w-full tw-min-w-0 tw-items-center tw-gap-x-1.5">
                <div className="tw-relative tw-z-10 tw-h-6 tw-w-6 tw-flex-shrink-0 tw-overflow-hidden tw-rounded-md tw-bg-iron-800">
                  {drop.author.pfp && !drop.author.is_anonymous ? (
                    <Image
                      src={getScaledImageUri(
                        drop.author.pfp,
                        ImageScale.W_AUTO_H_50
                      )}
                      alt={t(locale, "common.avatarPossessive", {
                        name: authorHandle,
                      })}
                      fill
                      sizes="24px"
                      className="tw-rounded-md tw-bg-transparent tw-object-contain"
                    />
                  ) : (
                    <div className="tw-h-full tw-w-full tw-rounded-md tw-bg-iron-900 tw-ring-1 tw-ring-inset tw-ring-white/10" />
                  )}
                </div>
                <div className="tw-min-w-0 tw-flex-1">
                  <p className="tw-mb-0 tw-mt-0 tw-flex tw-min-w-0 tw-items-center xl:tw-pr-24">
                    {drop.author.is_anonymous ? (
                      <span className="tw-mr-1 tw-flex-shrink-0 tw-text-sm tw-font-medium">
                        <AnonymousAuthorName />
                      </span>
                    ) : (
                      <Link
                        href={`/${authorHandle}`}
                        className="tw-mr-1 tw-flex-shrink-0 tw-rounded tw-text-sm tw-font-medium tw-text-iron-200 tw-no-underline tw-transition tw-duration-300 tw-ease-out hover:tw-text-iron-400 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-300"
                      >
                        {authorHandle}
                      </Link>
                    )}
                    <ContentDisplay
                      content={replyPreviewContent}
                      actionLabel={t(
                        locale,
                        "waves.sidebar.rightPanel.activity.openDropAriaLabel"
                      )}
                      onClick={openParent}
                      className="tw-min-w-0 tw-flex-1 tw-overflow-hidden"
                      textClassName="tw-min-w-0 tw-overflow-hidden"
                      linkify={false}
                    />
                  </p>
                </div>
              </div>
            )
          : null}
      </ContentModerationDropGate>
    );
  };

  return (
    <div className="tw-relative tw-mb-3" data-text-selection-exclude="true">
      <div
        className="tw-absolute tw-left-5 tw-top-2.5 tw-w-6 tw-cursor-pointer tw-rounded-tl-[12px] tw-border-0 tw-border-l-[1.5px] tw-border-t-[1.5px] tw-border-solid tw-border-iron-700"
        style={{ height: "calc(100% - 3px)" }}
      ></div>
      <div
        className={`${replyContentOffsetClass} tw-flex tw-items-center tw-gap-x-1.5`}
      >
        {renderDropContent()}
      </div>
    </div>
  );
}
