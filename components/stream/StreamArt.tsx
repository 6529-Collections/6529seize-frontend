"use client";

import { useState } from "react";

/**
 * A Stream work's picture from the site's art route (the chain's bytes, cached
 * on the server). Without art, or if the image fails, a plain tile keeps the
 * space; the title is printed beside it.
 */
export function StreamArt({
  src,
  title,
  size = "card",
}: {
  readonly src: string | null;
  readonly title: string;
  readonly size?: "card" | "large";
}) {
  const [broken, setBroken] = useState<string | null>(null);
  const large = size === "large";
  if (!src || broken === src) {
    return (
      <div
        aria-hidden="true"
        className={`tw-w-full tw-rounded-lg tw-bg-iron-950 ${large ? "tw-aspect-[4/3]" : "tw-aspect-square"}`}
      />
    );
  }
  return (
    <div
      className={
        large
          ? "tw-flex tw-justify-center"
          : "tw-flex tw-aspect-square tw-w-full tw-items-center tw-justify-center tw-overflow-hidden tw-rounded-lg tw-bg-iron-950"
      }
    >
      {/* On-chain art in its own format (often SVG), served by the site's art route. */}
      {/* eslint-disable-next-line @next/next/no-img-element -- on-chain bytes from our art route; next/image cannot optimize SVG data. */}
      <img
        src={src}
        alt={title}
        loading={large ? "eager" : "lazy"}
        onError={() => setBroken(src)}
        className={
          large
            ? "tw-block tw-h-auto tw-max-h-[60vh] tw-w-auto tw-max-w-full tw-rounded-lg tw-object-contain sm:tw-max-h-[80vh]"
            : "tw-h-full tw-w-full tw-object-contain"
        }
      />
    </div>
  );
}
