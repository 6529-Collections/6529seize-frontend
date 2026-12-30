"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { Address } from "viem";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";

/** A work whose art the page reads from IPFS (`artOnIpfs` on the wire). */
interface IpfsArtWork {
  readonly token: string;
  readonly tokenId: string;
  readonly artOnIpfs?: boolean | undefined;
}

/**
 * Linked original art for a detail page or a card missing its preview. Read through
 * 6529's gateways and shown only once its bytes match the hash the chain
 * holds for the work. The reading code loads only for such a work. A card
 * reads it only when it has no smaller picture to show.
 */
function useIpfsArt(work: IpfsArtWork | undefined, wanted: boolean): string | null {
  const art = useQuery({
    queryKey: [QueryKey.STREAM_SEPOLIA, "ipfsArt", work?.token.toLowerCase(), work?.tokenId],
    queryFn: async () => {
      // Lists use the server's default instance, even when the developer tools point elsewhere.
      const { DEFAULT_STREAM_INSTANCE, getStreamInstance } = await import("@/lib/stream/instances");
      if (getStreamInstance().name !== DEFAULT_STREAM_INSTANCE) return null;
      const { MAX_SHOWN_IPFS_ART_BYTES, readIpfsWorkArt } = await import("@/lib/stream/ipfsArtRead");
      return readIpfsWorkArt(work!.token as Address, BigInt(work!.tokenId), MAX_SHOWN_IPFS_ART_BYTES);
    },
    enabled: wanted && work?.artOnIpfs === true,
    staleTime: Infinity,
  });
  return art.data ?? null;
}

/**
 * A Stream work's picture from the site's art route (the chain's bytes, cached
 * on the server), or, for art kept on IPFS, read from there and checked.
 * Without art, or if the image fails, a plain tile keeps the space; the title
 * is printed beside it.
 */
export function StreamArt({
  src: served,
  title,
  size = "card",
  work,
}: {
  readonly src: string | null;
  readonly title: string;
  readonly size?: "card" | "large";
  /** The work, when its art may be kept on IPFS. */
  readonly work?: IpfsArtWork | undefined;
}) {
  const [broken, setBroken] = useState<string | null>(null);
  const large = size === "large";
  const src = useIpfsArt(work, large || !served) ?? served;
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
      {/* Art in its own format (often SVG), from the site's art route or as a data URL of checked bytes. */}
      {/* eslint-disable-next-line @next/next/no-img-element -- checked bytes, from our art route or a data URL; next/image cannot optimize SVG data. */}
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
