"use client";

import { getScaledResolvedImageUri, ImageScale } from "@/helpers/image.helpers";
import { useResolvedIpfsUrl } from "@/hooks/useResolvedIpfsUrl";
import Image from "next/image";

function getLevelBgColor(level: number) {
  if (level >= 80) return "tw-bg-[#55B075] tw-text-black";
  if (level >= 60) return "tw-bg-[#AABE68] tw-text-black";
  return "tw-bg-[#DA8C60] tw-text-black";
}

export default function HeaderSearchModalPfp({
  src,
  alt,
  level,
  size = 40,
}: {
  readonly src?: string | null | undefined;
  readonly alt?: string | undefined;
  readonly level: number;
  readonly size?: number | undefined;
}) {
  const { data: resolved } = useResolvedIpfsUrl(src);

  const levelColor = getLevelBgColor(level);

  if (!resolved) {
    return (
      <div
        aria-hidden="true"
        style={{ width: size, height: size }}
        className={`tw-flex tw-items-center tw-justify-center tw-rounded-full tw-text-sm tw-font-semibold ${levelColor}`}
      >
        {level}
      </div>
    );
  }

  return (
    <div className="tw-relative tw-inline-block">
      <Image
        src={getScaledResolvedImageUri(resolved, ImageScale.W_200_H_200)}
        alt={alt ?? ""}
        width={size}
        height={size}
        className="tw-rounded-full tw-object-cover"
      />
      <div
        aria-hidden="true"
        className={`tw-absolute tw-right-[-5px] tw-top-[-5px] tw-flex tw-h-[18px] tw-w-[18px] tw-items-center tw-justify-center tw-rounded-full tw-text-[8px] tw-font-semibold ${levelColor}`}
      >
        {level}
      </div>
    </div>
  );
}
