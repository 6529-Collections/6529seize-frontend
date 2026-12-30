"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import Image from "next/image";
import { useState } from "react";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import { parseDecentralizedMediaRef } from "@/lib/media/decentralized-media";
import { isGifImageUrl } from "@/helpers/gif-preview.helpers";
import { getUserProfileHeaderMessage } from "../user-page-header.messages";
import type { ContentImageView } from "@/components/user/identity-page/useIdentityContent";

const PICTURE_CLASS =
  "tw-h-[89px] tw-w-auto tw-max-w-[89px] tw-rounded-xl tw-bg-iron-800 tw-object-contain sm:tw-h-28 sm:tw-max-w-28";

export default function UserPageHeaderPfp({
  profile,
  profileLabel,
  defaultBanner1,
  defaultBanner2,
  content = null,
  compact = false,
}: {
  readonly compact?: boolean;
  readonly profile: ApiIdentity;
  readonly profileLabel: string;
  readonly defaultBanner1: string;
  readonly defaultBanner2: string;
  /**
   * The profile document's picture, or "none" where the holder's document
   * names none; 6529.io's own picture where it is null.
   */
  readonly content?: ContentImageView;
}) {
  const locale = useBrowserLocale();
  const avatarSrc =
    profile.pfp && content?.kind !== "none"
      ? getScaledImageUri(profile.pfp, ImageScale.W_200_H_200)
      : null;
  const [failedAvatarSrc, setFailedAvatarSrc] = useState<string | null>(null);
  const glassWrapperClass = `tw-relative tw-z-10 tw-inline-flex tw-flex-shrink-0 tw-rounded-xl ${compact ? "" : "lg:tw-bg-white/10 lg:tw-p-0.5 lg:tw-shadow-2xl lg:tw-ring-1 lg:tw-ring-white/20 lg:tw-backdrop-blur-md"}`;
  const alt = getUserProfileHeaderMessage(
    locale,
    "user.profileHeader.pfp.alt",
    {
      name: profileLabel,
    }
  );

  if (content?.kind === "shown") {
    return (
      <div className={glassWrapperClass}>
        {/* eslint-disable-next-line @next/next/no-img-element -- the checked bytes of the document's picture, from a blob URL. */}
        <img
          src={content.src}
          alt={alt}
          width="144"
          height="144"
          className={PICTURE_CLASS}
        />
      </div>
    );
  }

  if (content?.kind === "blocked") {
    return (
      <div className={glassWrapperClass}>
        <div
          className="tw-flex tw-size-[89px] tw-items-center tw-justify-center tw-rounded-xl tw-p-1.5 tw-text-center sm:tw-h-28 sm:tw-w-28"
          style={{
            background: `linear-gradient(45deg, ${defaultBanner1} 0%, ${defaultBanner2} 100%)`,
          }}
        >
          <p className="tw-m-0 tw-rounded tw-bg-black/60 tw-px-1 tw-text-xs tw-font-medium tw-leading-4 tw-text-iron-100">
            {getUserProfileHeaderMessage(
              locale,
              "user.profileHeader.pfp.notShown"
            )}
          </p>
        </div>
      </div>
    );
  }

  if (avatarSrc) {
    const unoptimized =
      !parseDecentralizedMediaRef(profile.pfp) ||
      new URL(avatarSrc).port !== "" ||
      isGifImageUrl(avatarSrc) ||
      failedAvatarSrc === avatarSrc;
    return (
      <div className={glassWrapperClass}>
        <Image
          // Replace the responsive image on fallback so Safari cannot request
          // its old srcset at full viewport width while attributes are removed.
          key={`${avatarSrc}:${unoptimized}`}
          unoptimized={unoptimized}
          src={avatarSrc}
          sizes="(min-width: 640px) 112px, 89px"
          onError={() => setFailedAvatarSrc(avatarSrc)}
          alt={alt}
          width="144"
          height="144"
          className={PICTURE_CLASS}
        />
      </div>
    );
  }

  return (
    <div className={glassWrapperClass}>
      <div
        aria-hidden="true"
        className="tw-size-[89px] tw-rounded-xl sm:tw-h-28 sm:tw-w-28"
        style={{
          background: `linear-gradient(45deg, ${defaultBanner1} 0%, ${defaultBanner2} 100%)`,
        }}
      />
    </div>
  );
}
