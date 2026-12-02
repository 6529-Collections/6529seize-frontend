import type { LabExtendedData, LabNFT, NFTLite } from "@/entities/INFT";
import type { ApiMemeLab } from "@/generated/models/ApiMemeLab";

// The shared NFT renderers use a flat media model across collections.
export function toMemeLabNftLite(card: ApiMemeLab) {
  return {
    id: card.id,
    contract: card.contract,
    name: card.name ?? `Meme Lab #${card.id}`,
    icon: card.media.icon ?? "",
    thumbnail: card.media.thumbnail ?? "",
    scaled: card.media.scaled ?? "",
    image: card.media.image ?? "",
    animation: card.media.animation ?? "",
  } satisfies NFTLite;
}

function readMintDate(value: number | null): Date | undefined {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    return undefined;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export function toMemeLabNft(card: ApiMemeLab): LabNFT {
  const market = card.market_data;
  return {
    ...toMemeLabNftLite(card),
    created_at: new Date(card.created_at),
    mint_date: readMintDate(card.mint_date),
    mint_price: card.mint_price,
    supply: card.supply,
    collection: card.collection,
    token_type: card.token_type,
    description: card.description,
    artist: card.artist,
    artist_seize_handle: card.artist_seize_handle,
    uri: card.uri ?? "",
    compressed_animation: card.media.compressed_animation ?? undefined,
    metadata: card.metadata ?? undefined,
    market_cap: market?.market_cap ?? 0,
    floor_price: market?.floor_price ?? 0,
    total_volume_last_24_hours: market?.total_volume_last_24_hours ?? 0,
    total_volume_last_7_days: market?.total_volume_last_7_days ?? 0,
    total_volume_last_1_month: market?.total_volume_last_1_month ?? 0,
    total_volume: market?.total_volume ?? 0,
    has_distribution: market?.has_distribution,
    highest_offer: market?.highest_offer ?? 0,
    meme_references: card.meme_references,
  };
}

export function toMemeLabExtendedData(
  card: ApiMemeLab
): LabExtendedData | undefined {
  return card.stats
    ? {
        ...card.stats,
        id: card.id,
        name: card.name ?? `Meme Lab #${card.id}`,
        created_at: new Date(card.stats.computed_at),
        meme_references: card.meme_references,
        website: card.stats.website ?? "",
      }
    : undefined;
}
