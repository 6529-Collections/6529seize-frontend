"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo } from "react";
import { MEMES_MANIFOLD_PROXY_ABI } from "@/abis/abis";
import NftPurchasingGate from "@/components/common/NftPurchasingGate";
import { useDropForgeMintingConfig } from "@/components/drop-forge/drop-forge-config";
import type {
  ArweaveMetadata,
  ManifoldMintMetadata,
} from "@/components/manifold-minting/manifold-mint-metadata";
import { useTitle } from "@/contexts/TitleContext";
import { MemesMintingRootsProvider } from "@/contexts/MemesMintingRootsContext";
import { Time } from "@/helpers/time";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/art-browse";
import type { LatestMeme } from "@/services/api/memes-latest";

const ManifoldMinting = dynamic(
  () => import("../manifold-minting/ManifoldMinting"),
  {
    ssr: false,
  }
);

interface TheMemesMintProps {
  readonly nft: Pick<
    LatestMeme,
    "id" | "name" | "metadata" | "animation" | "mint_date"
  > &
    Partial<Pick<LatestMeme, "image" | "scaled">>;
  readonly standalone?: boolean;
}

export default function TheMemesMint(props: TheMemesMintProps) {
  return (
    <NftPurchasingGate redirectTo="/the-memes">
      <MemesMintingRootsProvider>
        <TheMemesMintContent {...props} />
      </MemesMintingRootsProvider>
    </NftPurchasingGate>
  );
}

function TheMemesMintContent({ nft, standalone = false }: TheMemesMintProps) {
  const locale = useBrowserLocale();
  const { setTitle } = useTitle();

  useEffect(() => {
    const name = typeof nft.name === "string" ? nft.name.trim() : null;
    let title: string;
    if (standalone) {
      // The standalone page is the backup mint page; keep that in the tab title.
      title =
        name === null
          ? t(locale, "standaloneMint.meta.title")
          : t(locale, "standaloneMint.meta.mintTitle", {
              id: String(nft.id),
              name,
            });
    } else {
      title =
        name === null
          ? t(locale, "artBrowse.mint.pageTitle", { collection: "The Memes" })
          : t(locale, "artBrowse.mint.cardPageTitle", {
              tokenId: nft.id,
              name,
              collection: "The Memes",
            });
    }
    setTitle(title);
  }, [locale, nft.id, nft.name, setTitle, standalone]);

  const { contract, chain } = useDropForgeMintingConfig();
  const mintMetadata = useMemo<ManifoldMintMetadata>(
    () => ({
      tokenId: nft.id,
      metadata:
        typeof nft.metadata === "object" && nft.metadata !== null
          ? (nft.metadata as ArweaveMetadata)
          : {},
    }),
    [nft.id, nft.metadata]
  );

  return (
    <ManifoldMinting
      title={`The Memes #${nft.id}`}
      contract={contract}
      chain={chain}
      abi={MEMES_MANIFOLD_PROXY_ABI}
      mint_date={Time.fromString(nft.mint_date ?? "")}
      mintMetadata={mintMetadata}
      imageSrc={nft.image}
      scaledSrc={nft.scaled}
      animationSrc={nft.animation}
      standalone={standalone}
    />
  );
}
