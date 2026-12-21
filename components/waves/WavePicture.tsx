"use client";
import "@/i18n/namespaces/wave-stream-controls";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";

import { useMemo } from "react";
import { FallbackImage } from "@/components/common/FallbackImage";
import { useAuth } from "@/components/auth/Auth";
import FontAwesomeSvgIcon from "@/components/common/icons/FontAwesomeSvgIcon";
import { faWater } from "@fortawesome/free-solid-svg-icons";
import {
  buildDirectMessageIdentityCandidates,
  normalizeDirectMessageIdentity,
} from "@/helpers/waves/direct-message-profile.helpers";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";

// Wave avatars are square-cropped at up to 64 CSS px. The 200x200 derivative is
// the same center crop and stays sharp at 3x; the original remains the fallback.
const getWaveAvatarSrc = (src: string) =>
  getScaledImageUri(src, ImageScale.W_200_H_200);

interface WavePictureProps {
  readonly name: string;
  readonly picture: string | null;
  readonly contributors: ReadonlyArray<{
    readonly pfp: string;
    readonly identity?: string | null;
  }>;
  readonly roundedClassName?: string | undefined;
}

const polygonsByCount: Record<number, string[]> = {
  // 1 entire area
  1: ["polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)"],

  // 2 halves: left, right
  2: [
    "polygon(0% 0%, 50% 0%, 50% 100%, 0% 100%)", // left
    "polygon(50% 0%, 100% 0%, 100% 100%, 50% 100%)", // right
  ],

  // 3 horizontal strips: top, middle, bottom
  3: [
    "polygon(0% 0%, 100% 0%, 100% 33.33%, 0% 33.33%)", // top
    "polygon(0% 33.33%, 100% 33.33%, 100% 66.66%, 0% 66.66%)", // middle
    "polygon(0% 66.66%, 100% 66.66%, 100% 100%, 0% 100%)", // bottom
  ],

  // 4 quadrants
  4: [
    "polygon(0% 0%, 50% 0%, 50% 50%, 0% 50%)", // top-left
    "polygon(50% 0%, 100% 0%, 100% 50%, 50% 50%)", // top-right
    "polygon(0% 50%, 50% 50%, 50% 100%, 0% 100%)", // bottom-left
    "polygon(50% 50%, 100% 50%, 100% 100%, 50% 100%)", // bottom-right
  ],

  // 5 horizontal strips (each 20% height)
  5: [
    "polygon(0% 0%, 100% 0%, 100% 20%, 0% 20%)",
    "polygon(0% 20%, 100% 20%, 100% 40%, 0% 40%)",
    "polygon(0% 40%, 100% 40%, 100% 60%, 0% 60%)",
    "polygon(0% 60%, 100% 60%, 100% 80%, 0% 80%)",
    "polygon(0% 80%, 100% 80%, 100% 100%, 0% 100%)",
  ],

  // 6 => 2 rows × 3 columns each
  6: [
    // top-left
    "polygon(0% 0%, 33.33% 0%, 33.33% 50%, 0% 50%)",
    // top-middle
    "polygon(33.33% 0%, 66.66% 0%, 66.66% 50%, 33.33% 50%)",
    // top-right
    "polygon(66.66% 0%, 100% 0%, 100% 50%, 66.66% 50%)",
    // bottom-left
    "polygon(0% 50%, 33.33% 50%, 33.33% 100%, 0% 100%)",
    // bottom-middle
    "polygon(33.33% 50%, 66.66% 50%, 66.66% 100%, 33.33% 100%)",
    // bottom-right
    "polygon(66.66% 50%, 100% 50%, 100% 100%, 66.66% 100%)",
  ],
};

export default function WavePicture({
  name,
  picture,
  contributors,
  roundedClassName = "tw-rounded-full",
}: WavePictureProps) {
  const locale = useBrowserLocale();

  const { connectedProfile, activeProfileProxy } = useAuth();

  const authenticatedIdentityCandidates = useMemo(() => {
    return buildDirectMessageIdentityCandidates(
      connectedProfile,
      activeProfileProxy?.created_by
    );
  }, [activeProfileProxy, connectedProfile]);

  if (picture) {
    return (
      <div
        className={`tw-relative tw-h-full tw-w-full tw-overflow-hidden ${roundedClassName}`}
      >
        <FallbackImage
          primarySrc={getWaveAvatarSrc(picture)}
          fallbackSrc={picture}
          alt={name}
          fill
          sizes="64px"
          className="tw-object-cover"
        />
      </div>
    );
  }

  const pfps = contributors
    .filter((contributor) => {
      if (!contributor.pfp) {
        return false;
      }

      const normalizedContributorIdentity = normalizeDirectMessageIdentity(
        contributor.identity
      );
      if (!normalizedContributorIdentity) {
        return true;
      }

      return !authenticatedIdentityCandidates.has(
        normalizedContributorIdentity
      );
    })
    .map((contributor) => contributor.pfp);

  // 3) If no PFPS, show the default wave icon fallback
  if (pfps.length === 0) {
    return (
      <div
        className={`tw-flex tw-h-full tw-w-full tw-items-center tw-justify-center tw-overflow-hidden tw-bg-white/10 ${roundedClassName}`}
      >
        <FontAwesomeSvgIcon
          icon={faWater}
          className="tw-size-[54%] tw-text-white/60"
          aria-hidden="true"
          focusable={false}
          data-testid="wave-fallback-icon"
        />
      </div>
    );
  }

  // 4) Use up to N slices
  const maxSlices = 6;
  const sliceCount = Math.min(pfps.length, maxSlices);

  // 5) Grab the polygons for that sliceCount
  const polygons = polygonsByCount[sliceCount];

  return (
    <div
      className={`tw-relative tw-h-full tw-w-full tw-overflow-hidden ${roundedClassName}`}
    >
      {pfps.slice(0, sliceCount).map((pfp, i) => {
        const clip = polygons?.[i];
        return (
          <div
            key={pfp + i}
            className="tw-absolute tw-inset-0"
            style={{ clipPath: clip }}
          >
            <FallbackImage
              primarySrc={getWaveAvatarSrc(pfp)}
              fallbackSrc={pfp}
              alt={t(locale, "waveStreamControls.contributorValueLabel", {
                value: `${i}`,
              })}
              fill
              sizes="64px"
              className="tw-block tw-object-cover"
            />
          </div>
        );
      })}
    </div>
  );
}
