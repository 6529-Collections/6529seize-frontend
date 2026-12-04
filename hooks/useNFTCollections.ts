import { apiUrl } from "@/services/api/api-endpoints";
import type { NFTLite } from "@/entities/INFT";
import type { NextGenCollection } from "@/entities/INextgen";
import type { ApiGradient } from "@/generated/models/ApiGradient";
import type { ApiMemesLitePage } from "@/generated/models/ApiMemesLitePage";
import type { ApiNextgenCollectionsPage } from "@/generated/models/ApiNextgenCollectionsPage";
import { fetchAllPages, fetchUrl } from "@/services/6529api";
import { commonApiFetch } from "@/services/api/common-api";
import type { GradientJson } from "@/services/api/gradients";
import { toMemeLabNftLite } from "@/services/api/meme-lab-card";
import { fetchAllMemeLabs } from "@/services/api/meme-labs";
import { useEffect, useState } from "react";

export type CollectionNft = Pick<
  NFTLite | ApiGradient,
  "id" | "contract" | "name" | "thumbnail"
>;

interface UseNFTCollectionsReturn {
  // Data
  nfts: CollectionNft[]; // Memes + MemeLab + Gradients
  nextgenCollections: NextGenCollection[];

  // Loading state
  loading: boolean;
}

export function useNFTCollections(initialCollections?: {
  nfts: NFTLite[];
  nextgenCollections: NextGenCollection[];
}): UseNFTCollectionsReturn {
  const initialNfts = initialCollections?.nfts;
  const initialNextgenCollections = initialCollections?.nextgenCollections;
  const [nfts, setNfts] = useState<CollectionNft[]>(initialNfts ?? []);
  const [nextgenCollections, setNextgenCollections] = useState<
    NextGenCollection[]
  >(initialNextgenCollections || []);
  const [loading, setLoading] = useState(!initialCollections);

  // Fetch Memes, MemeLab, and Gradients collections
  useEffect(() => {
    // Skip fetch if we have initial data
    if (initialNfts && initialNfts.length > 0) {
      return;
    }

    let cancelled = false;
    setLoading(true);

    const fetchCollection = async (
      collectionName: string,
      request: () => Promise<CollectionNft[]>
    ): Promise<CollectionNft[]> => {
      try {
        return await request();
      } catch (error) {
        console.error(`Failed to fetch ${collectionName} collection`, error);
        return [];
      }
    };

    const fetchCollections = async () => {
      const [memes, memeLab, gradients] = await Promise.all([
        fetchCollection("The Memes", async () => {
          const response = await fetchUrl<ApiMemesLitePage>(
            apiUrl("/api/memes_lite")
          );
          return response.data;
        }),
        fetchCollection("MemeLab", async () =>
          (await fetchAllMemeLabs({ sort_direction: "asc" })).map(
            toMemeLabNftLite
          )
        ),
        fetchCollection("6529 Gradient", () =>
          fetchAllPages<GradientJson>(
            apiUrl("/api/nfts/gradients?&page_size=101")
          )
        ),
      ]);

      if (!cancelled) {
        setNfts([...memes, ...memeLab, ...gradients]);
        setLoading(false);
      }
    };

    fetchCollections();

    return () => {
      cancelled = true;
    };
  }, [initialNfts]);

  // Fetch NextGen collections
  useEffect(() => {
    // Skip fetch if we have initial data
    if (initialNextgenCollections && initialNextgenCollections.length > 0) {
      return;
    }

    commonApiFetch<ApiNextgenCollectionsPage>({
      endpoint: `nextgen/collections`,
    })
      .then((response) => {
        setNextgenCollections(response.data);
      })
      .catch((error) => {
        console.error("Failed to fetch NextGen collections list", error);
        setNextgenCollections([]);
      });
  }, [initialNextgenCollections]);

  return {
    nfts,
    nextgenCollections,
    loading,
  };
}
