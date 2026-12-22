"use client";

import React from "react";
import ProfileNameWithAiMarker from "@/components/common/profile/ProfileNameWithAiMarker";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import Link from "next/link";
import Image from "next/image";
import UserCICAndLevel, {
  UserCICAndLevelSize,
} from "@/components/user/utils/UserCICAndLevel";
import UserProfileTooltipWrapper from "@/components/utils/tooltip/UserProfileTooltipWrapper";
import { DropAuthorBadges } from "@/components/waves/drops/DropAuthorBadges";
import AnonymousDropAuthor from "@/components/waves/drops/AnonymousDropAuthor";
import { isAnonymousAuthor } from "@/helpers/anonymous-author.helpers";

interface SingleWaveDropAuthorProps {
  readonly drop: ApiDrop;
  readonly pinAvatarLeft?: boolean;
}

export const SingleWaveDropAuthor: React.FC<SingleWaveDropAuthorProps> = ({
  drop,
  pinAvatarLeft = false,
}) => {
  if (isAnonymousAuthor(drop.author)) return <AnonymousDropAuthor />;
  const authorIdentity = drop.author.handle ?? drop.author.primary_address;
  const avatarPosition = pinAvatarLeft
    ? "tw-absolute tw-left-0 tw-top-0"
    : "tw-relative";
  const resolvedPfp = drop.author.pfp
    ? getScaledImageUri(drop.author.pfp, ImageScale.W_AUTO_H_50)
    : null;
  const avatarAlt = drop.author.handle
    ? `${drop.author.handle}'s profile picture`
    : "Profile picture";

  return (
    <div className="tw-flex tw-items-center tw-gap-x-2">
      <Link
        href={`/${drop.author.handle ?? drop.author.primary_address}`}
        className="tw-flex tw-items-center tw-gap-x-2.5 tw-no-underline"
      >
        <div
          className={`${avatarPosition} tw-h-10 tw-w-10 tw-rounded-lg tw-border tw-border-solid tw-border-white/10 ${resolvedPfp ? "tw-overflow-hidden tw-bg-iron-950" : "tw-bg-iron-900"}`}
        >
          {resolvedPfp && (
            <Image
              src={resolvedPfp}
              alt={avatarAlt}
              fill
              sizes="40px"
              className="tw-size-full tw-object-contain tw-opacity-90"
            />
          )}
        </div>
        <div className="tw-inline-flex tw-items-center tw-gap-x-2">
          <UserProfileTooltipWrapper user={authorIdentity}>
            <span
              data-wave-typography="preserve"
              className="tw-text-md tw-font-semibold tw-text-white desktop-hover:hover:tw-text-opacity-80"
            >
              <ProfileNameWithAiMarker
                classification={drop.author.classification}
              >
                {authorIdentity}
              </ProfileNameWithAiMarker>
            </span>
          </UserProfileTooltipWrapper>
          <UserCICAndLevel
            level={drop.author.level}
            size={UserCICAndLevelSize.SMALL}
          />
        </div>
      </Link>
      <DropAuthorBadges
        profile={drop.author}
        wave={drop.wave}
        tooltipIdPrefix={`single-drop-author-badges-${drop.id}`}
        className="tw-inline-flex tw-items-center tw-gap-x-2"
      />
    </div>
  );
};
