import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import Link from "next/link";
import type { ReactNode } from "react";
import type { BaseNFT } from "@/entities/INFT";

export default function ArtistProfileHandle(
  props: Readonly<{
    nft: BaseNFT;
  }>
) {
  const locale = useBrowserLocale();
  if (props.nft.artist_seize_handle) {
    const handles = props.nft.artist_seize_handle.split(",");
    const handleElements = handles.reduce<ReactNode[]>((acc, handle, index) => {
      const trimmedHandle = handle.trim();
      acc.push(
        <Link
          href={`/${trimmedHandle}`}
          key={trimmedHandle}
          className="tw-no-underline"
        >
          {trimmedHandle}
        </Link>
      );
      if (index < handles.length - 1) {
        acc.push(", ");
      }
      return acc;
    }, []);

    return <>{handleElements}</>;
  }

  return (
    <span className="tw-text-[#9a9a9a]">
      {t(locale, "theMemes.detail.live.artwork.notAvailable")}
    </span>
  );
}
