"use client";

import MediaTypeBadge from "@/components/drops/media/MediaTypeBadge";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";

interface Props {
  readonly tokenId: number | string;
  readonly mediaMimeType?: string | null | undefined;
  readonly mediaBadgeId?: string | undefined;
}

export default function CollectionCardMetadataBadge({
  tokenId,
  mediaMimeType,
  mediaBadgeId,
}: Props) {
  const locale = useBrowserLocale();
  return (
    <div
      role="group"
      aria-label={t(locale, "nftActivity.token", { tokenId: String(tokenId) })}
      className="tw-inline-flex tw-max-w-full tw-flex-wrap tw-items-center tw-justify-center tw-gap-1.5 tw-text-xs tw-font-medium tw-leading-5 tw-text-iron-500"
    >
      <span className="tw-min-w-0 tw-max-w-full tw-break-words tw-text-iron-400">
        #{tokenId}
      </span>
      {mediaMimeType && (
        <MediaTypeBadge
          mimeType={mediaMimeType}
          {...(mediaBadgeId ? { dropId: mediaBadgeId } : {})}
          size="sm"
          tone="muted"
          className="tw-shrink-0"
          iconClassName="tw-size-5"
        />
      )}
    </div>
  );
}
