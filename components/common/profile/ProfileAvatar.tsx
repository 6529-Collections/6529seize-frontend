"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import type { ReactNode } from "react";

import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";

export enum ProfileBadgeSize {
  COMPACT = "COMPACT",
  SMALL = "SMALL",
  MEDIUM = "MEDIUM",
  LARGE = "LARGE",
}

export type ProfileAvatarSize = ProfileBadgeSize | "extra-small" | "extra-large";

interface ProfileAvatarProps {
  readonly pfpUrl: string | null | undefined;
  readonly size?: ProfileAvatarSize | undefined;
  readonly shape?: "rounded" | "circle" | undefined;
  readonly alt?: string | undefined;
  readonly fallbackContent?: ReactNode | undefined;
  /** Nullish values keep the existing default image. */
  readonly imageContent?: ReactNode | undefined;
}

const AVATAR_SIZE_CLASSES: Record<ProfileAvatarSize, string> = {
  [ProfileBadgeSize.COMPACT]: "tw-h-8 tw-w-8",
  [ProfileBadgeSize.SMALL]: "tw-h-7 tw-w-7",
  [ProfileBadgeSize.MEDIUM]: "tw-h-10 tw-w-10",
  [ProfileBadgeSize.LARGE]: "tw-h-12 tw-w-12",
  "extra-small": "tw-size-[18px]",
  "extra-large": "tw-size-16",
};

export default function ProfileAvatar({
  pfpUrl,
  size = ProfileBadgeSize.MEDIUM,
  shape = "rounded",
  alt,
  fallbackContent = null,
  imageContent,
}: ProfileAvatarProps) {
  const locale = useBrowserLocale();
  let roundedRadius = "tw-rounded-lg";
  if (size === "extra-small") roundedRadius = "tw-rounded";
  if (size === "extra-large") roundedRadius = "tw-rounded-xl";
  const radiusClass = shape === "circle" ? "tw-rounded-full" : roundedRadius;
  return (
    <div
      className={`${AVATAR_SIZE_CLASSES[size]} ${radiusClass} tw-relative tw-flex-shrink-0 tw-bg-iron-900`}
    >
      <div className={`${radiusClass} tw-h-full tw-w-full`}>
        <div
          className={`${radiusClass} tw-h-full tw-w-full tw-max-w-full tw-overflow-hidden tw-bg-iron-900 tw-ring-1 tw-ring-white/10`}
        >
          <div
            className={`${radiusClass} tw-flex tw-h-full tw-items-center tw-justify-center tw-overflow-hidden tw-text-center`}
          >
            {pfpUrl
              ? (imageContent ?? (
                  // Preserve arbitrary remote sources for callers without the Coming up opt-in.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={getScaledImageUri(pfpUrl, ImageScale.W_AUTO_H_50)}
                    alt={alt ?? t(locale, "interface.profilePicture")}
                    className="tw-h-full tw-w-full tw-bg-transparent tw-object-cover"
                  />
                ))
              : fallbackContent}
          </div>
        </div>
      </div>
    </div>
  );
}
