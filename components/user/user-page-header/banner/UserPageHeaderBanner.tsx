"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { FallbackImage } from "@/components/common/FallbackImage";
import { useState } from "react";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import PencilIcon from "@/components/utils/icons/PencilIcon";
import { ImageScale } from "@/helpers/image.helpers";
import {
  getAnimatedImagePreviewUri,
  getLegacyGifPreviewUri,
} from "@/helpers/gif-preview.helpers";
import {
  getBannerColorValue,
  getBannerImageUrl,
} from "@/helpers/profile-banner.helpers";
import UserPageHeaderEditBanner from "./UserPageHeaderEditBanner";
import { getUserProfileHeaderMessage } from "../user-page-header.messages";
import type { BannerContent } from "@/components/user/identity-page/useIdentityContent";

const BANNER_IMAGE_CLASS = "tw-object-cover tw-object-center md:tw-opacity-80";

function BannerBackground({
  content,
  profile,
  banner1Color,
  banner2Color,
}: {
  readonly content: BannerContent | null;
  readonly profile: ApiIdentity;
  readonly banner1Color: string;
  readonly banner2Color: string;
}) {
  const image = content?.image ?? null;
  if (image?.kind === "shown") {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- the checked bytes of the document's banner, from a blob URL.
      <img
        src={image.src}
        alt=""
        className={`tw-absolute tw-inset-0 tw-h-full tw-w-full ${BANNER_IMAGE_CLASS}`}
      />
    );
  }
  // The document's banner, blocked or in colours, replaces 6529.io's image.
  const bannerImageUrl =
    image === null && !content?.colors
      ? getBannerImageUrl(profile.banner1)
      : null;
  if (bannerImageUrl) {
    const scaledBannerUrl = getAnimatedImagePreviewUri(
      bannerImageUrl,
      ImageScale.AUTOx800
    );
    return (
      <FallbackImage
        primarySrc={scaledBannerUrl}
        fallbackSrc={getLegacyGifPreviewUri(scaledBannerUrl)}
        alt=""
        fill
        sizes="100vw"
        optimize={false}
        className={BANNER_IMAGE_CLASS}
      />
    );
  }
  return (
    <div
      className="tw-absolute tw-inset-0"
      style={{
        background: `linear-gradient(45deg, ${banner1Color} 0%, ${banner2Color} 100%)`,
      }}
    />
  );
}

export default function UserPageHeaderBanner({
  profile,
  defaultBanner1,
  defaultBanner2,
  canEdit,
  profileLabel,
  content = null,
}: {
  readonly profile: ApiIdentity;
  readonly defaultBanner1: string;
  readonly defaultBanner2: string;
  readonly canEdit: boolean;
  readonly profileLabel: string;
  /** The profile document's banner; 6529.io's own banner where it is null. */
  readonly content?: BannerContent | null;
}) {
  const locale = useBrowserLocale();
  const [isEditOpen, setIsEditOpen] = useState<boolean>(false);
  const banner1Color =
    content?.colors?.[0] ??
    getBannerColorValue(profile.banner1) ??
    defaultBanner1;
  const banner2Color =
    content?.colors?.[1] ??
    getBannerColorValue(profile.banner2) ??
    defaultBanner2;

  return (
    <div
      data-profile-banner
      className="tw-group tw-relative tw-z-10 tw-h-28 tw-w-full tw-overflow-hidden after:tw-pointer-events-none after:tw-absolute after:tw-inset-x-0 after:tw-bottom-0 after:tw-z-20 after:tw-h-px after:tw-bg-white/[0.08] after:tw-content-[''] sm:tw-h-40 md:tw-h-52 lg:tw-h-[124px]"
    >
      <BannerBackground
        content={content}
        profile={profile}
        banner1Color={banner1Color}
        banner2Color={banner2Color}
      />
      {content?.image?.kind === "blocked" ? (
        <p className="tw-absolute tw-bottom-3 tw-right-4 tw-z-10 tw-m-0 tw-rounded-md tw-bg-black/60 tw-px-2 tw-py-1 tw-text-xs tw-font-medium tw-text-iron-200 sm:tw-right-6 md:tw-right-8">
          {getUserProfileHeaderMessage(
            locale,
            "user.profileHeader.banner.notShown"
          )}
        </p>
      ) : null}
      <div className="tw-pointer-events-none tw-absolute tw-inset-0 tw-ring-1 tw-ring-inset tw-ring-white/5 md:tw-hidden" />
      <div className="tw-pointer-events-none tw-absolute tw-inset-x-0 tw-top-0 tw-hidden tw-h-20 tw-bg-gradient-to-b tw-from-black/20 tw-to-transparent md:tw-block" />

      {canEdit && (
        <button
          type="button"
          onClick={() => setIsEditOpen(true)}
          className="tw-absolute tw-inset-0 tw-z-10 tw-hidden tw-h-full tw-w-full tw-border-none tw-bg-transparent tw-p-0 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-[-2px] focus-visible:tw-outline-primary-400 sm:tw-block"
          aria-label={getUserProfileHeaderMessage(
            locale,
            "user.profileHeader.banner.edit",
            { name: profileLabel }
          )}
        >
          <div className="tw-absolute tw-inset-0 tw-bg-black/30 tw-opacity-0 tw-transition-opacity tw-duration-300 tw-ease-out group-focus-within:tw-opacity-100 desktop-hover:group-hover:tw-opacity-100 touch-only:tw-bg-transparent touch-only:tw-opacity-100 motion-reduce:tw-transition-none">
            <div
              aria-hidden="true"
              className="tw-absolute tw-right-4 tw-top-4 touch-only:tw-flex touch-only:tw-size-9 touch-only:tw-items-center touch-only:tw-justify-center touch-only:tw-rounded-full touch-only:tw-border touch-only:tw-border-solid touch-only:tw-border-iron-800/60 touch-only:tw-bg-iron-950 touch-only:tw-shadow-md"
            >
              <PencilIcon />
            </div>
          </div>
        </button>
      )}
      {isEditOpen && (
        <UserPageHeaderEditBanner
          profile={profile}
          defaultBanner1={defaultBanner1}
          defaultBanner2={defaultBanner2}
          onClose={() => setIsEditOpen(false)}
        />
      )}
    </div>
  );
}
