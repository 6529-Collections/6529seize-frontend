import React from "react";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";

import Link from "next/link";
import Image from "next/image";
import UserCICAndLevel, {
  UserCICAndLevelSize,
} from "@/components/user/utils/UserCICAndLevel";
import WinnerDropBadge from "@/components/waves/drops/winner/WinnerDropBadge";
import WaveDropTime from "@/components/waves/drops/time/WaveDropTime";
import { WithDropAuthorSignedMarker } from "@/components/waves/drops/signature/DropAuthorSignedMarker";
import UserProfileTooltipWrapper from "@/components/utils/tooltip/UserProfileTooltipWrapper";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import ApprovalStatusBadge from "@/components/waves/approval/ApprovalStatusBadge";
import { isOfficiallyApprovedDrop } from "@/helpers/waves/approve-wave.helpers";
import { DropAuthorBadges } from "@/components/waves/drops/DropAuthorBadges";
import { isAnonymousAuthor } from "@/helpers/anonymous-author.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { getMessageLocale, t } from "@/i18n/messages";
import {
  AnonymousAuthorAvatar,
  AnonymousAuthorName,
} from "@/components/waves/drops/AnonymousDropAuthor";

interface WaveLeaderboardDropAuthorProps {
  readonly drop: ExtendedDrop;
  readonly showAvatar?: boolean | undefined;
  readonly winningThreshold?: number | null | undefined;
}

interface WaveLeaderboardDropAuthorAvatarProps {
  readonly drop: ExtendedDrop;
}

export const WaveLeaderboardDropAuthorAvatar: React.FC<
  WaveLeaderboardDropAuthorAvatarProps
> = ({ drop }) => {
  const locale = useBrowserLocale();
  if (isAnonymousAuthor(drop.author)) return <AnonymousAuthorAvatar />;
  const authorLabel = drop.author.handle ?? drop.author.primary_address;

  return (
    <Link
      href={`/${authorLabel}`}
      lang={getMessageLocale(locale, "waves.leaderboard.grid.authorProfile")}
      aria-label={t(locale, "waves.leaderboard.grid.authorProfile", {
        author: authorLabel,
      })}
      onClick={(e) => e.stopPropagation()}
      className="group tw-flex tw-items-center tw-gap-x-2 tw-rounded-lg tw-no-underline focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300"
    >
      <div className="tw-relative tw-h-10 tw-w-10 tw-flex-shrink-0 tw-rounded-lg tw-bg-iron-900">
        {drop.author.pfp ? (
          <div className="tw-h-full tw-w-full tw-rounded-lg">
            <div className="tw-h-full tw-w-full tw-max-w-full tw-overflow-hidden tw-rounded-lg tw-bg-iron-900 tw-ring-1 tw-ring-white/10">
              <div className="tw-flex tw-h-full tw-items-center tw-justify-center tw-overflow-hidden tw-rounded-lg tw-text-center">
                <Image
                  src={getScaledImageUri(
                    drop.author.pfp,
                    ImageScale.W_AUTO_H_50
                  )}
                  alt=""
                  width={40}
                  height={40}
                  className="tw-rounded-lg tw-object-contain"
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="tw-h-full tw-w-full tw-rounded-lg tw-bg-iron-900 tw-ring-1 tw-ring-inset tw-ring-white/10"></div>
        )}
      </div>
    </Link>
  );
};

export const WaveLeaderboardDropAuthor: React.FC<
  WaveLeaderboardDropAuthorProps
> = ({ drop, showAvatar = true, winningThreshold }) => {
  if (isAnonymousAuthor(drop.author))
    return (
      <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-3">
        {showAvatar && <AnonymousAuthorAvatar />}
        <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-font-semibold">
          <AnonymousAuthorName />
          <WaveDropTime timestamp={drop.created_at} />
        </div>
      </div>
    );
  const authorLabel = drop.author.handle ?? drop.author.primary_address;
  const isApproveDrop =
    typeof winningThreshold === "number" && winningThreshold > 0;
  const isApprovedDrop = isApproveDrop && isOfficiallyApprovedDrop(drop);
  let authorStatusBadge: React.ReactNode = null;

  if (isApprovedDrop) {
    authorStatusBadge = (
      <ApprovalStatusBadge
        approvedAt={drop.winning_context?.decision_time ?? null}
      />
    );
  } else if (!isApproveDrop) {
    authorStatusBadge = (
      <WinnerDropBadge
        rank={drop.rank}
        decisionTime={drop.winning_context?.decision_time ?? null}
      />
    );
  }

  return (
    <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-x-3">
      {showAvatar && <WaveLeaderboardDropAuthorAvatar drop={drop} />}
      <div className="tw-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-x-2 tw-gap-y-1">
        <UserProfileTooltipWrapper user={authorLabel}>
          <Link
            href={`/${authorLabel}`}
            onClick={(e) => e.stopPropagation()}
            className="tw-no-underline"
          >
            <span
              data-wave-typography="preserve"
              className="tw-mb-0 tw-text-md tw-font-semibold tw-leading-none"
            >
              {authorLabel}
            </span>
          </Link>
        </UserProfileTooltipWrapper>
        <UserCICAndLevel
          level={drop.author.level}
          size={UserCICAndLevelSize.SMALL}
        />
        <DropAuthorBadges
          profile={drop.author}
          wave={drop.wave}
          tooltipIdPrefix={`leaderboard-author-badges-${drop.id}`}
        />
        {authorStatusBadge}
        <div className="tw-size-[3px] tw-flex-shrink-0 tw-rounded-full tw-bg-iron-700"></div>
        <WithDropAuthorSignedMarker drop={drop}>
          <WaveDropTime timestamp={drop.created_at} />
        </WithDropAuthorSignedMarker>
      </div>
    </div>
  );
};
